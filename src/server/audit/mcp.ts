// The audit tool as a stdio MCP server, for the Claude Code provider: Claude
// Code runs the tool calls itself, so it reaches the tool through MCP, as
// Silt's agent reaches its own tools. Newline-delimited JSON-RPC 2.0: just
// initialize, tools/list and tools/call, which is all Claude Code uses.
//
//   node src/server/audit/mcp.ts

import { createInterface } from "node:readline";
import { createAuditTool } from "./tool.ts";

const tool = createAuditTool();
const send = (msg: unknown) => process.stdout.write(JSON.stringify(msg) + "\n");

type Request = { jsonrpc: "2.0"; id?: number | string; method: string; params?: Record<string, unknown> };

async function handle(req: Request): Promise<unknown> {
  if (req.method === "initialize")
    return { protocolVersion: (req.params?.protocolVersion as string) ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "still-accessible-audit", version: "1" } };
  if (req.method === "tools/list") return { tools: [{ name: tool.name, description: tool.description, inputSchema: tool.inputSchema }] };
  if (req.method === "tools/call") {
    if (req.params?.name !== tool.name) throw Object.assign(new Error(`Unknown tool ${String(req.params?.name)}.`), { code: -32602 });
    const r = await tool.run(req.params?.arguments);
    return { content: [{ type: "text", text: r.text }], isError: r.isError };
  }
  if (req.method === "ping") return {};
  throw Object.assign(new Error(`Method not found: ${req.method}`), { code: -32601 });
}

createInterface({ input: process.stdin }).on("line", async (line) => {
  let req: Request;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }
  if (req.id === undefined) return; // a notification
  try {
    send({ jsonrpc: "2.0", id: req.id, result: await handle(req) });
  } catch (err) {
    send({ jsonrpc: "2.0", id: req.id, error: { code: (err as { code?: number }).code ?? -32603, message: err instanceof Error ? err.message : String(err) } });
  }
});

process.stdin.on("end", () => void tool.close().then(() => process.exit(0)));
