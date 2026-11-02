import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { claudeCodeToolCalls } from "../models/claude-code.ts";
import { createAuditTool } from "./tool.ts";

const BAD = `<!doctype html><html lang="en"><head><title>t</title></head><body><main><h1>Hi</h1><img src="https://placehold.co/40x40"><button></button></main></body></html>`;
const GOOD = `<!doctype html><html lang="en"><head><title>t</title></head><body><main><h1>Hi</h1><p>Plain text.</p></main></body></html>`;

test("the audit tool lists axe's WCAG 2.2 A/AA violations by criterion, rule and element", async () => {
  const tool = createAuditTool();
  try {
    const bad = await tool.run({ html: BAD });
    assert.equal(bad.isError, false);
    assert.ok(bad.violations! >= 2, bad.text);
    assert.match(bad.text, /^axe-core found \d+ WCAG 2\.2 A\/AA violations:/);
    assert.match(bad.text, /1\.1\.1 image-alt/);
    assert.match(bad.text, /4\.1\.2 button-name/);

    const good = await tool.run({ html: GOOD });
    assert.deepEqual([good.violations, good.text], [0, "axe-core found no WCAG 2.2 A/AA violations."]);

    const missing = await tool.run({});
    assert.equal(missing.isError, true);
  } finally {
    await tool.close();
  }
});

test("the MCP server answers initialize, tools/list and tools/call over stdio", async () => {
  const child = spawn(process.execPath, [join(import.meta.dirname, "mcp.ts")], { stdio: ["pipe", "pipe", "inherit"] });
  const replies = createInterface({ input: child.stdout });
  const pending = new Map<number, (v: { result?: any; error?: any }) => void>();
  replies.on("line", (l) => {
    const m = JSON.parse(l);
    pending.get(m.id)?.(m);
  });
  const call = (id: number, method: string, params: unknown = {}) =>
    new Promise<{ result?: any; error?: any }>((ok) => {
      pending.set(id, ok);
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  try {
    const init = await call(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
    assert.equal(init.result.capabilities.tools !== undefined, true);
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    const list = await call(2, "tools/list");
    assert.deepEqual(list.result.tools.map((t: { name: string }) => t.name), ["audit_page"]);
    const res = await call(3, "tools/call", { name: "audit_page", arguments: { html: BAD } });
    assert.equal(res.result.isError, false);
    assert.match(res.result.content[0].text, /image-alt/);
    const unknown = await call(4, "nope");
    assert.equal(unknown.error.code, -32601);
  } finally {
    child.stdin.end();
  }
});

test("Claude Code's tool calls are read from its stream, paired with their results", () => {
  const events = [
    { type: "assistant", message: { content: [{ type: "text", text: "Checking." }, { type: "tool_use", id: "a", name: "mcp__audit__audit_page", input: { html: "<html>x</html>" } }] } },
    { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "a", content: [{ type: "text", text: "axe-core found 3 WCAG 2.2 A/AA violations:\n1. …" }] }] } },
    { type: "assistant", message: { content: [{ type: "tool_use", id: "b", name: "mcp__audit__audit_page", input: { html: "<html>y</html>" } }] } },
    { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "b", content: "axe-core found no WCAG 2.2 A/AA violations." }] } },
    { type: "assistant", message: { content: [{ type: "text", text: "<!doctype html><html></html>" }] } },
  ];
  const calls = claudeCodeToolCalls(events);
  assert.deepEqual(calls.map((c) => [c.step, c.name, c.violations, c.inputChars, c.ms]), [
    [0, "audit_page", 3, 14, null],
    [1, "audit_page", 0, 14, null],
  ]);
});
