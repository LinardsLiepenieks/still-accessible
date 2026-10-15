#!/usr/bin/env node
// A stand-in for the `claude` CLI in tests. Logs each call (args, stdin,
// whether an API key leaked into its environment) to $FAKE_CLAUDE_LOG and
// answers in Claude Code's stream-json shape. $FAKE_CLAUDE_MODE picks errors.
import { appendFileSync } from "node:fs";

const args = process.argv.slice(2);
if (args[0] === "auth") {
  console.log(JSON.stringify({ loggedIn: true, authMethod: "claude.ai", email: "test@example.com" }));
  process.exit(0);
}
let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (stdin += c));
process.stdin.on("end", () => {
  const n = (process.env.FAKE_CLAUDE_N = String(Date.now()));
  appendFileSync(process.env.FAKE_CLAUDE_LOG, JSON.stringify({ args, stdin, apiKey: "ANTHROPIC_API_KEY" in process.env, cwd: process.cwd() }) + "\n");
  const mode = process.env.FAKE_CLAUDE_MODE ?? "ok";
  const model = args[args.indexOf("--model") + 1];
  const session = `s-${Math.random().toString(36).slice(2, 8)}`;
  const out = (o) => process.stdout.write(JSON.stringify(o) + "\n");
  out({ type: "system", subtype: "init", model, claude_code_version: "9.9.9", session_id: session });
  if (mode === "crash") process.exit(1);
  if (mode === "limit") {
    out({ type: "result", subtype: "success", is_error: true, result: "Claude AI usage limit reached", session_id: session });
    process.exit(1);
  }
  out({ type: "assistant", message: { model, content: [{ type: "thinking", thinking: "" }] }, session_id: session });
  out({ type: "assistant", message: { model, content: [{ type: "text", text: `<html><body>${stdin}</body></html>` }] }, session_id: session });
  out({ type: "result", subtype: "success", is_error: false, result: "ok", stop_reason: "end_turn", session_id: session, usage: { input_tokens: 10, output_tokens: 20 }, modelUsage: { [model]: {} }, total_cost_usd: 0.01, duration_ms: 5, n });
});
