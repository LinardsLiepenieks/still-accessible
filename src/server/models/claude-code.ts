// Claude Code as a provider: each turn runs `claude -p` on the user's claude.ai
// subscription, no API key. Claude Code's own system prompt, tools, settings,
// MCP servers, skills and CLAUDE.md files are all switched off, so the model
// gets our system prompt and the conversation, as with the API providers.
//
// Claude Code keeps the conversation in its own session files. Each turn
// resumes the session the last confirmed turn produced and forks it
// (--fork-session), so a turn that dies half-way leaves an abandoned fork,
// never an extra exchange in the conversation the next turn continues.

import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { anthropicParts, anthropicStop } from "./anthropic.ts";
import type { ToolCall } from "../../shared/types.ts";
import { ModelError, toolCallOf, type ClientPart, type History, type ModelClient, type TurnRequest, type TurnResult } from "./types.ts";

const CLAUDE_BIN = "claude";

/** The audit tool's MCP server (audit/mcp.ts), which Claude Code starts when a turn has the tool. */
const MCP_SERVER = join(import.meta.dirname, "../audit/mcp.ts");
const MCP_NAME = "audit";

/** The --mcp-config for a turn with `tool`: our server only (with --strict-mcp-config, nothing else loads). */
export function mcpConfig(): string {
  return JSON.stringify({ mcpServers: { [MCP_NAME]: { command: process.execPath, args: [MCP_SERVER] } } });
}

/**
 * The tool calls in a Claude Code turn, read from its stream: each tool_use in
 * an assistant message, paired with the tool_result Claude Code sent back.
 * Claude Code runs the calls, so their duration isn't known.
 */
export function claudeCodeToolCalls(events: Record<string, unknown>[]): ToolCall[] {
  const results = new Map<string, { text: string; isError: boolean }>();
  for (const e of events) {
    if (e.type !== "user") continue;
    const content = (e.message as { content?: unknown } | undefined)?.content;
    if (!Array.isArray(content)) continue;
    for (const b of content as { type?: string; tool_use_id?: string; content?: unknown; is_error?: boolean }[]) {
      if (b.type !== "tool_result" || !b.tool_use_id) continue;
      const text = typeof b.content === "string" ? b.content : Array.isArray(b.content) ? (b.content as { text?: string }[]).map((c) => c.text ?? "").join("") : "";
      results.set(b.tool_use_id, { text, isError: b.is_error === true });
    }
  }
  const calls: ToolCall[] = [];
  let step = 0;
  for (const e of events) {
    if (e.type !== "assistant") continue;
    const content = ((e.message as { content?: unknown } | undefined)?.content ?? []) as { type?: string; id?: string; name?: string; input?: unknown }[];
    for (const b of content) {
      if (b.type !== "tool_use" || !b.id) continue;
      const r = results.get(b.id) ?? { text: "", isError: true };
      const n = /found (\d+) WCAG/.exec(r.text)?.[1];
      const violations = r.isError ? null : n ? Number(n) : /found no WCAG/.test(r.text) ? 0 : null;
      calls.push(toolCallOf(step, (b.name ?? "").replace(`mcp__${MCP_NAME}__`, ""), b.input, { ...r, violations }, null));
    }
    if (content.some((b) => b.type === "tool_use")) step++;
  }
  return calls;
}

/**
 * An empty folder outside the project, the same for every turn: Claude Code
 * files sessions by working folder, so resuming needs the same one, and an
 * empty folder has no CLAUDE.md to pick up.
 */
const WORKDIR = join(tmpdir(), "still-accessible-claude-code");

/** The subscription, never an API key that happens to be in the environment. */
function cliEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  return env;
}

/** What Claude Code's history holds: our user turns, its assistant messages, and the session each turn ended on. */
export type ClaudeCodeItem =
  | { kind: "user"; prompt: string }
  | { kind: "assistant"; message: { model?: string; content: { type: string; text?: string; thinking?: string }[] } }
  /** totalCostUsd: Claude Code's running cost for the session as of this turn (it reports a session total, not the turn's). */
  | { kind: "session"; id: string; totalCostUsd?: number | null };

interface StreamResult {
  subtype: string;
  is_error: boolean;
  result?: string;
  stop_reason?: string | null;
  session_id: string;
  usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
  modelUsage?: Record<string, unknown>;
  total_cost_usd?: number;
  duration_ms?: number;
}

/** Claude Code returns Anthropic Messages content, so its assistant messages translate exactly as the API's do. */
export function claudeCodeParts(messages: Extract<ClaudeCodeItem, { kind: "assistant" }>[]): ClientPart[] {
  return messages.flatMap((m) => anthropicParts(m.message.content));
}

/** Claude Code reports API failures as text; sort them so the service knows what to retry. */
function errorOf(message: string): ModelError {
  if (/rate.?limit|usage limit|429/i.test(message)) return new ModelError("rate_limit", message, 429);
  if (/overloaded|529|5\d\d|internal server/i.test(message)) return new ModelError("server", message);
  if (/not logged in|\/login|authenticat|invalid api key|401/i.test(message)) return new ModelError("auth", message, 401);
  if (/ECONNRESET|ENOTFOUND|ETIMEDOUT|network|connection/i.test(message)) return new ModelError("network", message);
  return new ModelError("unknown", message);
}

/** A turn's cost from Claude Code's session totals: all of it on a fresh session, else the rise since the turn it resumed; null when a total is missing. */
export function turnCost(total: number | null, resumedFrom: string | null, previousTotal: number | null | undefined): number | null {
  if (total === null) return null;
  if (resumedFrom === null) return total;
  return typeof previousTotal === "number" ? Math.max(0, total - previousTotal) : null;
}

/** Everything the model read: uncached input plus cache reads and writes. */
export function inputTokens(u: StreamResult["usage"]): number {
  return (u?.input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0);
}

let authCache: { at: number; status: { loggedIn: boolean; account: string | null } } | null = null;

/** Whether `claude` is installed and signed in. Cached for a minute; it runs on every provider listing. */
export function claudeCodeAuth(): { loggedIn: boolean; account: string | null } {
  if (authCache && Date.now() - authCache.at < 60_000) return authCache.status;
  let status = { loggedIn: false, account: null as string | null };
  try {
    const out = JSON.parse(execFileSync(CLAUDE_BIN, ["auth", "status"], { env: cliEnv(), encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "ignore"] }));
    status = { loggedIn: out.loggedIn === true, account: typeof out.email === "string" ? out.email : null };
  } catch {
    // Not installed, or not signed in.
  }
  authCache = { at: Date.now(), status };
  return status;
}

function forgetClaudeCodeAuth(): void {
  authCache = null;
}

export interface ClaudeCodeOptions {
  /** Catalogue ids this provider serves, returned by listModels when signed in. */
  catalog: string[];
  /** The CLI to run; tests pass a fake. */
  bin?: string;
}

export function createClaudeCodeClient({ catalog, bin = CLAUDE_BIN }: ClaudeCodeOptions): ModelClient {
  return {
    provider: "claude-code",

    async listModels() {
      forgetClaudeCodeAuth();
      const auth = claudeCodeAuth();
      if (!auth.loggedIn) throw new ModelError("auth", "Claude Code isn't installed or isn't signed in. Run `claude` and sign in.");
      return catalog;
    },

    async generateTurn(req: TurnRequest): Promise<TurnResult> {
      const history = req.history as ClaudeCodeItem[];
      const lastSession = history.findLast((i): i is Extract<ClaudeCodeItem, { kind: "session" }> => i.kind === "session");
      const resumeFrom = lastSession?.id ?? null;
      const args = [
        "-p",
        "--output-format", "stream-json",
        "--verbose",
        "--model", req.model,
        ...(req.effort ? ["--effort", req.effort] : []),
        "--system-prompt", req.system,
        "--tools", "",
        "--setting-sources", "",
        "--strict-mcp-config",
        ...(req.tool ? ["--mcp-config", mcpConfig(), "--allowedTools", `mcp__${MCP_NAME}__${req.tool.name}`] : []),
        "--disable-slash-commands",
        ...(resumeFrom ? ["--resume", resumeFrom, "--fork-session"] : []),
      ];
      mkdirSync(WORKDIR, { recursive: true });

      const lines: string[] = [];
      let stderr = "";
      const exitCode = await new Promise<number | null>((resolve, reject) => {
        const child = spawn(bin, args, { cwd: WORKDIR, env: cliEnv(), stdio: ["pipe", "pipe", "pipe"] });
        let buffer = "";
        child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
          buffer += chunk;
          let nl: number;
          while ((nl = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            if (line) lines.push(line);
          }
        });
        child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr = (stderr + chunk).slice(-4000)));
        child.on("error", (err: NodeJS.ErrnoException) =>
          reject(err.code === "ENOENT" ? new ModelError("not_found", "Claude Code isn't installed: `claude` isn't on the PATH.") : new ModelError("unknown", err.message)),
        );
        child.on("close", (code) => {
          if (buffer.trim()) lines.push(buffer.trim());
          resolve(code);
        });
        // The prompt goes in on stdin, so its length and leading characters never matter.
        child.stdin.end(req.prompt);
      });

      const events = lines.flatMap((l) => {
        try {
          return [JSON.parse(l) as Record<string, unknown>];
        } catch {
          return [];
        }
      });
      const init = events.find((e) => e.type === "system" && e.subtype === "init") as { model?: string; claude_code_version?: string } | undefined;
      const result = events.find((e) => e.type === "result") as StreamResult | undefined;
      if (!result) throw errorOf(stderr.trim() || `claude exited with code ${exitCode} and no result.`);
      if (result.is_error) throw errorOf(result.result || result.subtype);

      const assistant = events
        .filter((e) => e.type === "assistant")
        .map((e): Extract<ClaudeCodeItem, { kind: "assistant" }> => ({ kind: "assistant", message: e.message as Extract<ClaudeCodeItem, { kind: "assistant" }>["message"] }));
      const parts = claudeCodeParts(assistant);
      const total = result.total_cost_usd ?? null;
      const next: History = [...history, { kind: "user", prompt: req.prompt }, ...assistant, { kind: "session", id: result.session_id, totalCostUsd: total }];
      const servedBy = assistant.findLast((m) => m.message.model)?.message.model ?? init?.model ?? req.model;

      return {
        history: next,
        text: parts.flatMap((p) => (p.kind === "text" ? [p.text] : [])).join(""),
        parts,
        stop: anthropicStop(result.stop_reason),
        stopRaw: result.stop_reason ?? "null",
        // Claude Code caches the conversation; input_tokens alone leaves out the cached part.
        usage: { inputTokens: inputTokens(result.usage), outputTokens: result.usage?.output_tokens ?? 0, reasoningTokens: null },
        // Includes modelUsage: Claude Code's own small background calls on other models show up there.
        // total_cost_usd and modelUsage are the session's running totals, so a resumed turn's own cost is the difference.
        usageRaw: { usage: result.usage ?? null, modelUsage: result.modelUsage ?? null, totalCostUsd: total, turnCostUsd: turnCost(total, resumeFrom, lastSession?.totalCostUsd), durationMs: result.duration_ms ?? null },
        request: {
          cli: "claude",
          claudeCodeVersion: init?.claude_code_version ?? null,
          args: args.map((a) => (a === req.system ? "<system prompt>" : a)),
          ...(req.tool ? { mcpServer: MCP_SERVER } : {}),
          resumedFrom: resumeFrom,
          session: result.session_id,
        },
        servedBy,
        ...(req.tool ? { toolCalls: claudeCodeToolCalls(events) } : {}),
      };
    },
  };
}
