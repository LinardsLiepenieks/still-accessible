import { test } from "node:test";
import assert from "node:assert/strict";
import { claudeArgs, claudeEnv, claudeParts, mcpLoaded } from "./claude-code.ts";
import { codexArgs, codexParts } from "./codex.ts";
import { createAgentService } from "./service.ts";
import { AgentError, errorOf, type AgentClient, type AgentTurnResult } from "./types.ts";

test("Claude Code runs at its defaults, isolated: no user settings, edits allowed, sandboxed shell, no web tools, no bundled skills; follow-ups fork the session", () => {
  const first = claudeArgs("claude-opus-5-5", null);
  assert.deepEqual(first.slice(first.indexOf("--setting-sources"), first.indexOf("--setting-sources") + 2), ["--setting-sources", ""]);
  assert.ok(first.includes("acceptEdits") && first.includes("WebFetch") && first.includes("WebSearch"));
  assert.match(first[first.indexOf("--settings") + 1], /"sandbox":\{"enabled":true/);
  assert.ok(first.includes("--disable-slash-commands") && first.includes("Artifact") && first.includes("DesignSync"));
  for (const off of ["--system-prompt", "--tools", "--effort"]) assert.ok(!first.includes(off), off);
  const next = claudeArgs("claude-opus-5-5", "abc");
  assert.deepEqual(next.slice(-3), ["--resume", "abc", "--fork-session"]);
});

test("Claude Code gets no MCP servers: none configured, the account's connectors off, and a turn that has one is refused", () => {
  const args = claudeArgs("claude-opus-5-5", null);
  assert.ok(args.includes("--strict-mcp-config"));
  assert.equal(args[args.indexOf("--mcp-config") + 1], '{"mcpServers":{}}');
  assert.equal(claudeEnv().ENABLE_CLAUDEAI_MCP_SERVERS, "false");
  assert.deepEqual(mcpLoaded({ mcp_servers: [], tools: ["Bash", "Edit"] }, []), []);
  assert.deepEqual(
    mcpLoaded({ mcp_servers: [{ name: "claude.ai Gmail" }], tools: ["Bash", "mcp__claude_ai_Gmail__send_message"] }, [
      { type: "assistant", message: { content: [{ type: "tool_use", name: "mcp__claude_ai_Notion__notion-search" }] } },
    ]),
    ["claude.ai Gmail", "mcp__claude_ai_Gmail__send_message", "mcp__claude_ai_Notion__notion-search"],
  );
});

test("Codex runs in its workspace-write sandbox without plugins, skills or web search, and resumes the thread; the prompt goes on stdin", () => {
  const first = codexArgs("gpt-6-luna", null);
  assert.deepEqual(first.slice(0, 7), ["exec", "--json", "--skip-git-repo-check", "-m", "gpt-6-luna", "-s", "workspace-write"]);
  assert.equal(first.at(-1), "-");
  for (const c of ['web_search="disabled"', "skills.bundled.enabled=false", "plugins", "browser_use", "computer_use"]) assert.ok(first.includes(c), c);
  assert.deepEqual(codexArgs("gpt-6-luna", "t1").slice(0, 3), ["exec", "resume", "t1"]);
  assert.ok(codexArgs("gpt-6-luna", "t1").includes('sandbox_mode="workspace-write"'));
});

test("both agents' streams become thinking, text and tool parts, in order", () => {
  const cc = claudeParts([
    { type: "system", subtype: "init" },
    { type: "assistant", message: { content: [{ type: "thinking", thinking: "hm" }, { type: "tool_use", name: "Write", input: { file_path: "/w/index.html", content: "<html>" } }] } },
    { type: "user", message: { content: [{ type: "tool_result" }] } },
    { type: "assistant", message: { content: [{ type: "text", text: "Done." }] } },
  ]);
  assert.deepEqual(cc, [{ kind: "thinking", text: "hm" }, { kind: "tool", name: "Write", summary: "/w/index.html" }, { kind: "text", text: "Done." }]);
  const cx = codexParts([
    { type: "thread.started", thread_id: "t" },
    { type: "item.completed", item: { type: "reasoning", text: "plan" } },
    { type: "item.completed", item: { type: "command_execution", command: "ls", exit_code: 0 } },
    { type: "item.completed", item: { type: "file_change", changes: [{ path: "index.html", kind: "add" }] } },
    { type: "item.completed", item: { type: "agent_message", text: "Built it." } },
  ]);
  assert.deepEqual(cx, [{ kind: "thinking", text: "plan" }, { kind: "tool", name: "shell", summary: "ls" }, { kind: "tool", name: "edit", summary: "add index.html" }, { kind: "text", text: "Built it." }]);
});

test("CLI errors are sorted into what to wait out and what to retry", () => {
  assert.equal(errorOf("You've hit your usage limit. Upgrade or try again at 5pm.").kind, "rate_limit");
  assert.equal(errorOf("Claude AI usage limit reached|1793620000").kind, "rate_limit");
  assert.equal(errorOf("You've hit your session limit · resets 1pm (Europe/Helsinki)").kind, "rate_limit");
  assert.equal(errorOf("Not logged in · Please run /login").kind, "auth");
  assert.equal(errorOf("stream disconnected before completion").kind, "network");
  assert.equal(errorOf("API Error: 529 overloaded").kind, "server");
});

const ok = (session: string): AgentTurnResult => ({
  session, parts: [], text: "", events: [], stop: "end", stopRaw: "end", usage: { inputTokens: 0, outputTokens: 0, reasoningTokens: null }, usageIsSessionTotal: false,
  usageRaw: null, modelReported: null, init: null, request: { bin: "x", args: [], env: {} },
});

test("the service waits out rate limits, retries other errors a few times, and resets the workspace before every attempt", async () => {
  const errors = [new AgentError("rate_limit", "limit"), new AgentError("rate_limit", "limit"), new AgentError("network", "drop")];
  const seen: string[] = [];
  const client: AgentClient = { id: "codex", turn: async (r) => (seen.push(r.model), errors.length ? Promise.reject(errors.shift()) : ok("t")) };
  const slept: number[] = [];
  let resets = 0;
  const service = createAgentService({ clients: { codex: client }, sleep: async (ms) => void slept.push(ms), rateLimitWaitMs: 100, log: () => {} });
  const r = await service.turn({ model: "codex-gpt-6-luna", dir: "/w", session: null, prompt: "p", reset: () => resets++ });
  assert.equal(r.attempts, 4);
  assert.deepEqual(r.retries.map((x) => x.kind), ["rate_limit", "rate_limit", "network"]);
  assert.equal(resets, 4);
  assert.deepEqual(seen, ["gpt-6-luna", "gpt-6-luna", "gpt-6-luna", "gpt-6-luna"], "the CLI gets the vendor's model name");
  assert.deepEqual(slept, [100, 100, 5000]);

  const failing: AgentClient = { id: "codex", turn: async () => Promise.reject(new AgentError("unknown", "boom")) };
  const s2 = createAgentService({ clients: { codex: failing }, sleep: async () => {}, log: () => {} });
  await assert.rejects(s2.turn({ model: "codex-gpt-6-luna", dir: "/w", session: null, prompt: "p" }), /boom/);
  const auth: AgentClient = { id: "codex", turn: async () => Promise.reject(new AgentError("auth", "sign in")) };
  let tries = 0;
  const s3 = createAgentService({ clients: { codex: { ...auth, turn: (r) => (tries++, auth.turn(r)) } }, sleep: async () => {}, log: () => {} });
  await assert.rejects(s3.turn({ model: "codex-gpt-6-luna", dir: "/w", session: null, prompt: "p" }), /sign in/);
  assert.equal(tries, 1, "a sign-in problem isn't retried");
});
