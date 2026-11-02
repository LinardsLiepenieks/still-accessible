// One real agent turn and one follow-up, to see an agent working. Runs on
// the agent's subscription in a throwaway workspace.
//
//   npm run smoke -- --model codex-gpt-6-luna

import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { createAgentService } from "./server/agents/service.ts";
import { AgentError } from "./server/agents/types.ts";
import { WORK_ROOT, firstMessage } from "./server/runner/runner.ts";

const { values: args } = parseArgs({ options: { model: { type: "string", default: "claude-code-sonnet-5-5" } } });

const service = createAgentService();
mkdirSync(join(WORK_ROOT, ".."), { recursive: true });
const dir = mkdtempSync(join(WORK_ROOT, "..", "smoke-"));
const page = () => (existsSync(join(dir, "index.html")) ? readFileSync(join(dir, "index.html"), "utf8") : null);
try {
  let session: string | null = null;
  for (const prompt of [firstMessage("A one-section landing page for a neighbourhood bakery: name, opening hours, and a short list of breads.", null), "Make the heading bigger."]) {
    const started = Date.now();
    const turn = await service.turn({ model: args.model!, dir, session, prompt });
    session = turn.session;
    console.log({
      agent: turn.agent,
      model: turn.modelReported,
      session: turn.session,
      stop: `${turn.stop} (${turn.stopRaw})`,
      usage: turn.usage,
      sessionCostUsd: turn.sessionCostUsd,
      attempts: turn.attempts,
      seconds: Math.round((Date.now() - started) / 1000),
      pageChars: page()?.length ?? null,
      tools: turn.parts.filter((p) => p.kind === "tool").map((p) => (p.kind === "tool" ? `${p.name}: ${p.summary.slice(0, 60)}` : "")),
    });
  }
  console.log(`workspace: ${dir}`);
} catch (err) {
  console.error(err instanceof AgentError ? `${err.kind}${err.status ? ` ${err.status}` : ""}: ${err.message}` : err);
  process.exitCode = 1;
}
