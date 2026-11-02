import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createClaudeCodeClient } from "./claude-code.ts";
import { ModelError } from "./types.ts";

const FAKE = join(import.meta.dirname, "fake-claude.mjs");

function setup(mode = "ok") {
  const log = join(mkdtempSync(join(tmpdir(), "sa-cc-")), "calls.jsonl");
  writeFileSync(log, "");
  process.env.FAKE_CLAUDE_LOG = log;
  process.env.FAKE_CLAUDE_MODE = mode;
  const calls = () => readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as { args: string[]; stdin: string; apiKey: boolean; cwd: string });
  return { client: createClaudeCodeClient({ catalog: ["claude-code-haiku-5-5"], bin: FAKE }), calls };
}

const req = (history: unknown[], prompt: string) => ({ model: "claude-haiku-5-5", system: "FORMAT RULES", history, prompt, effort: "low", maxOutputTokens: 128_000 });

test("turn 1 starts a session; turn 2 resumes the session turn 1 ended on, as a fork", async () => {
  const { client, calls } = setup();
  process.env.ANTHROPIC_API_KEY = "sk-ant-should-not-leak";
  const t1 = await client.generateTurn(req([], "A bakery page."));
  const t2 = await client.generateTurn(req(t1.history, "Add hours."));
  delete process.env.ANTHROPIC_API_KEY;

  const [c1, c2] = calls();
  assert.ok(!c1.args.includes("--resume"));
  const s1 = (t1.history.at(-1) as { kind: string; id: string }).id;
  assert.deepEqual(c2.args.slice(c2.args.indexOf("--resume"), c2.args.indexOf("--resume") + 3), ["--resume", s1, "--fork-session"]);
  for (const c of [c1, c2]) {
    assert.equal(c.args[c.args.indexOf("--system-prompt") + 1], "FORMAT RULES");
    assert.equal(c.args[c.args.indexOf("--tools") + 1], "", "every tool off");
    assert.equal(c.args[c.args.indexOf("--setting-sources") + 1], "");
    assert.ok(c.args.includes("--strict-mcp-config") && c.args.includes("--disable-slash-commands"));
    assert.equal(c.args[c.args.indexOf("--effort") + 1], "low");
    assert.equal(c.apiKey, false, "the subscription, never an API key from the environment");
    assert.ok(!c.cwd.includes("still-accessible/"), "runs outside the project, away from its CLAUDE.md");
  }
  assert.deepEqual([c1.stdin, c2.stdin], ["A bakery page.", "Add hours."]);

  assert.deepEqual(t2.parts, [{ kind: "thinking", text: null }, { kind: "text", text: "<html><body>Add hours.</body></html>" }]);
  assert.equal(t2.servedBy, "claude-haiku-5-5");
  assert.equal(t2.stop, "end");
  assert.equal((t2.request as { claudeCodeVersion: string }).claudeCodeVersion, "9.9.9");
  assert.ok(!JSON.stringify(t2.request).includes("FORMAT RULES"), "the system prompt is recorded once, in run.json, not in every request");
  // History: user, two assistant messages, session; twice.
  assert.deepEqual(t2.history.map((i) => (i as { kind: string }).kind), ["user", "assistant", "assistant", "session", "user", "assistant", "assistant", "session"]);
});

test("a retried turn resumes from the same confirmed session, so a half-finished attempt leaves nothing behind", async () => {
  const { client, calls } = setup();
  const t1 = await client.generateTurn(req([], "A bakery page."));
  process.env.FAKE_CLAUDE_MODE = "crash";
  await assert.rejects(client.generateTurn(req(t1.history, "Add hours.")));
  process.env.FAKE_CLAUDE_MODE = "ok";
  await client.generateTurn(req(t1.history, "Add hours."));
  const [, crashed, retried] = calls();
  const s1 = (t1.history.at(-1) as { id: string }).id;
  assert.equal(crashed.args[crashed.args.indexOf("--resume") + 1], s1);
  assert.equal(retried.args[retried.args.indexOf("--resume") + 1], s1);
});

test("a usage limit is a rate limit; a missing CLI is not_found", async () => {
  const { client } = setup("limit");
  await assert.rejects(client.generateTurn(req([], "x")), (e: ModelError) => e.kind === "rate_limit" && e.retryable);
  const missing = createClaudeCodeClient({ catalog: [], bin: "/nonexistent/claude" });
  await assert.rejects(missing.generateTurn(req([], "x")), (e: ModelError) => e.kind === "not_found");
});

test("a resumed turn's cost is the rise in Claude Code's session total", async () => {
  const { turnCost } = await import("./claude-code.ts");
  assert.equal(turnCost(0.06, null, undefined), 0.06);
  assert.ok(Math.abs(turnCost(0.157, "s1", 0.062)! - 0.095) < 1e-9);
  assert.equal(turnCost(0.157, "s1", undefined), null, "no earlier total to subtract from");
  assert.equal(turnCost(null, "s1", 0.06), null);
});
