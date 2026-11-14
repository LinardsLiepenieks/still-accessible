// Claude Code as an agent: `claude -p` on the user's claude.ai subscription,
// at its default system prompt and coding tools. The harness adds only what
// keeps runs separate and reproducible: no user or project settings (so the
// user's own CLAUDE.md, skills and MCP servers stay out), file edits allowed,
// and shell commands in Claude Code's sandbox with the network denied. Web
// fetch and search are off for the same reason. Its bundled skills (one is
// "design") and built-in plugins are off, so the only skill a run has is the
// condition's own, and so are the account tools that publish or reach outside
// the folder (artifacts, design sync, notifications, schedules).
//
// Each follow-up resumes the session the last confirmed turn ended on and
// forks it (--fork-session), so a turn that dies half-way leaves an abandoned
// fork, never an extra exchange in the conversation the next turn continues.

import { execFileSync } from "node:child_process";
import type { ResponsePart, StopReason } from "../../shared/types.ts";
import { runJsonLines } from "./process.ts";
import { AgentError, clip, errorOf, type AgentClient, type AgentTurnRequest, type AgentTurnResult } from "./types.ts";

export const CLAUDE_BIN = "claude";

const SETTINGS = JSON.stringify({
  sandbox: { enabled: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false },
  // cc-plugin-sec-default can't be switched off; it adds no skill or tool.
  enabledPlugins: { "cc-plugin-agents-md@builtin": false, "cc-plugin-telemetry@builtin": false, "cc-plugin-plugin-authoring@builtin": false },
});

/** Tools that leave the folder: the web, and the account's publishing, messaging and scheduling tools. */
const OFF_TOOLS = ["WebFetch", "WebSearch", "Artifact", "ArtifactComments", "ArtifactData", "DesignSync", "ShareOnboardingGuide", "PushNotification", "RemoteTrigger", "SendMessage", "ListAgents", "CronCreate", "CronDelete", "CronList", "ScheduleWakeup"];

/** The subscription, never an API key that happens to be in the environment. */
export function claudeEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  // The account's claude.ai connectors (mail, calendar, docs) loaded in about
  // one Batch 1 run in five despite --setting-sources "": switch them off here
  // and with --strict-mcp-config below, and refuse a turn that still has one.
  env.ENABLE_CLAUDEAI_MCP_SERVERS = "false";
  return env;
}

export function claudeArgs(model: string, session: string | null): string[] {
  return [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--model", model,
    "--permission-mode", "acceptEdits",
    "--disallowedTools", ...OFF_TOOLS,
    "--setting-sources", "",
    "--settings", SETTINGS,
    "--disable-slash-commands",
    "--strict-mcp-config",
    "--mcp-config", '{"mcpServers":{}}',
    ...(session ? ["--resume", session, "--fork-session"] : []),
  ];
}

interface ResultEvent {
  subtype: string;
  is_error: boolean;
  result?: string;
  stop_reason?: string | null;
  session_id: string;
  usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number; output_tokens_details?: { thinking_tokens?: number } };
  modelUsage?: Record<string, unknown>;
  duration_ms?: number;
}

type Block = { type: string; text?: string; thinking?: string; name?: string; input?: Record<string, unknown> };

/** One line for a tool call: the tool and what it was pointed at. */
function toolSummary(b: Block): string {
  const i = b.input ?? {};
  const v = i.command ?? i.file_path ?? i.path ?? i.pattern ?? i.description ?? "";
  return clip(typeof v === "string" ? v : JSON.stringify(v));
}

/** The assistant messages of the stream as UI parts. */
export function claudeParts(events: Record<string, unknown>[]): ResponsePart[] {
  return events
    .filter((e) => e.type === "assistant")
    .flatMap((e) => ((e.message as { content?: Block[] } | undefined)?.content ?? []))
    .flatMap((b): ResponsePart[] => {
      if (b.type === "thinking") return [{ kind: "thinking", text: b.thinking || null }];
      if (b.type === "redacted_thinking") return [{ kind: "thinking", text: null }];
      if (b.type === "text" && b.text) return [{ kind: "text", text: b.text }];
      if (b.type === "tool_use") return [{ kind: "tool", name: b.name ?? "tool", summary: toolSummary(b) }];
      return [];
    });
}

export function claudeStop(reason: string | null | undefined): StopReason {
  if (reason === "end_turn") return "end";
  if (reason === "max_tokens") return "max_tokens";
  if (reason === "refusal") return "refusal";
  return "other";
}

/** Everything the model read: uncached input plus cache reads and writes. */
export function inputTokens(u: ResultEvent["usage"]): number {
  return (u?.input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0);
}

/** Whether `claude` is installed and signed in, and its version. */
export function claudeStatus(bin = CLAUDE_BIN): { signedIn: boolean; account: string | null; version: string | null } {
  let version: string | null = null;
  try {
    version = execFileSync(bin, ["--version"], { encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "ignore"] }).trim().split(/\s/)[0] || null;
    const out = JSON.parse(execFileSync(bin, ["auth", "status"], { env: claudeEnv(), encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "ignore"] }));
    return { signedIn: out.loggedIn === true, account: typeof out.email === "string" ? out.email : null, version };
  } catch {
    return { signedIn: false, account: null, version };
  }
}

export function createClaudeCode({ bin = CLAUDE_BIN }: { bin?: string } = {}): AgentClient {
  return {
    id: "claude-code",
    async turn(req: AgentTurnRequest): Promise<AgentTurnResult> {
      const args = claudeArgs(req.model, req.session);
      // The prompt goes in on stdin, so its length and leading characters never matter.
      const { events, stderr, code } = await runJsonLines(bin, args, { cwd: req.dir, env: claudeEnv(), stdin: req.prompt });
      const init = (events.find((e) => e.type === "system" && e.subtype === "init") ?? null) as Record<string, unknown> | null;
      const result = events.find((e) => e.type === "result") as ResultEvent | undefined;
      if (!result) throw errorOf(stderr.trim() || `claude exited with code ${code} and no result.`);
      if (result.is_error) throw errorOf(result.result || result.subtype);
      if (!result.session_id) throw new AgentError("unknown", "claude returned no session id.");
      const mcp = mcpLoaded(init, events);
      if (mcp.length) throw new AgentError("unknown", `claude loaded MCP servers or tools it must not have: ${mcp.slice(0, 5).join(", ")}.`);
      const parts = claudeParts(events);
      const served = events
        .filter((e) => e.type === "assistant")
        .map((e) => (e.message as { model?: string } | undefined)?.model)
        .findLast(Boolean);
      return {
        session: result.session_id,
        parts,
        text: result.result ?? "",
        events,
        stop: claudeStop(result.stop_reason),
        stopRaw: result.stop_reason ?? "null",
        // Claude Code caches the conversation; input_tokens alone leaves out the cached part.
        usage: { inputTokens: inputTokens(result.usage), outputTokens: result.usage?.output_tokens ?? 0, reasoningTokens: result.usage?.output_tokens_details?.thinking_tokens ?? null },
        // modelUsage includes Claude Code's own small background calls on other models.
        usageIsSessionTotal: false,
        usageRaw: { usage: result.usage ?? null, modelUsage: result.modelUsage ?? null, durationMs: result.duration_ms ?? null },
        modelReported: served ?? (init?.model as string | undefined) ?? null,
        init: init && { version: init.claude_code_version ?? null, model: init.model ?? null, permissionMode: init.permissionMode ?? null, tools: init.tools ?? null, skills: init.skills ?? null, plugins: init.plugins ?? null, mcpServers: init.mcp_servers ?? null },
        request: { bin, args, env: {} },
      };
    },
  };
}

/** MCP servers in the init event, and mcp__ tools offered or called: none may appear in a run. */
export function mcpLoaded(init: Record<string, unknown> | null, events: Record<string, unknown>[]): string[] {
  const servers = ((init?.mcp_servers as { name?: string }[] | undefined) ?? []).map((m) => m.name ?? "?");
  const offered = ((init?.tools as string[] | undefined) ?? []).filter((t) => t.startsWith("mcp__"));
  const called = events
    .filter((e) => e.type === "assistant")
    .flatMap((e) => ((e.message as { content?: Block[] } | undefined)?.content ?? []).filter((b) => b.type === "tool_use" && b.name?.startsWith("mcp__")).map((b) => b.name!));
  return [...new Set([...servers, ...offered, ...called])];
}
