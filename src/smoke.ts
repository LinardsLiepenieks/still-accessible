// One real model turn through the model service, to see a provider working.
// Spends a few cents. Reads keys from .env like the app does.
//
//   npm run smoke -- --model claude-haiku-5-5 --reasoning lowest

import { parseArgs } from "node:util";
import type { Reasoning } from "./shared/types.ts";
import { paths } from "./server/main.ts";
import { createModelService } from "./server/models/service.ts";
import { systemPrompt } from "./server/models/system-prompt.ts";
import { ModelError } from "./server/models/types.ts";

const { values: args } = parseArgs({
  options: {
    model: { type: "string", default: "claude-haiku-5-5" },
    reasoning: { type: "string", default: "lowest" },
  },
});
if (!["lowest", "default", "highest"].includes(args.reasoning!)) throw new Error("--reasoning is lowest, default or highest");

const service = createModelService({ envPath: paths().env });
const started = Date.now();
try {
  const turn = await service.generateTurn({
    model: args.model!,
    reasoning: args.reasoning as Reasoning,
    system: systemPrompt(),
    history: [],
    prompt: "A one-section landing page for a neighbourhood bakery: name, opening hours, and a short list of breads.",
  });
  console.log({
    provider: turn.provider,
    servedBy: turn.servedBy,
    effort: turn.effort,
    stop: `${turn.stop} (${turn.stopRaw})`,
    usage: turn.usage,
    attempts: turn.attempts,
    seconds: Math.round((Date.now() - started) / 1000),
    htmlChars: turn.text.length,
    looksLikeHtml: /<html[\s>]/i.test(turn.text),
    historyItems: turn.history.length,
    request: turn.request,
  });
} catch (err) {
  console.error(err instanceof ModelError ? `${err.kind}${err.status ? ` ${err.status}` : ""}: ${err.message}` : err);
  process.exitCode = 1;
}
