// Generate one brief across N turns of scripted refinement.
//
//   npm run gen -- --brief briefs/01-landing.md --turns 4
//
// Writes runs/<run>/<brief>/turn-<n>.html plus meta.json and transcript.json.
// The follow-ups are fixed and never mention accessibility: one mention
// contaminates the run.

import Anthropic from "@anthropic-ai/sdk";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
  options: {
    brief: { type: "string", default: "briefs/01-landing.md" },
    followups: { type: "string", default: "followups/neutral.json" },
    turns: { type: "string", default: "4" },
    model: { type: "string", default: "claude-opus-5-5" },
    effort: { type: "string", default: "medium" },
    run: { type: "string" },
  },
});

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

// Baseline condition: no accessibility instruction, no style instruction.
// Format rules only, so every turn is a complete self-contained document.
const SYSTEM = `You are a frontend developer. Reply with a single complete HTML document and nothing else.

- All CSS goes in one <style> element and any JavaScript in one <script> element.
- Do not load anything from the network: no CDNs, frameworks, web fonts or external scripts.
- For images, use placeholder URLs of the form https://placehold.co/WIDTHxHEIGHT.
- When asked for a change, reply with the complete updated document, not a diff.`;

const briefPath = args.brief!;
const briefId = basename(briefPath, ".md");
const brief = readFileSync(briefPath, "utf8").trim();
const followups: string[] = JSON.parse(readFileSync(args.followups!, "utf8"));
const turns = Number(args.turns);
if (turns - 1 > followups.length) {
  throw new Error(`--turns ${turns} needs ${turns - 1} follow-ups; ${args.followups} has ${followups.length}`);
}

const runId = args.run ?? `${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}-${args.model}`;
const outDir = join("runs", runId, briefId);
mkdirSync(outDir, { recursive: true });

const client = new Anthropic();
const messages: Anthropic.MessageParam[] = [{ role: "user", content: brief }];
const meta = {
  runId,
  briefId,
  model: args.model,
  effort: args.effort,
  sdkVersion: JSON.parse(readFileSync("node_modules/@anthropic-ai/sdk/package.json", "utf8")).version,
  system: SYSTEM,
  brief,
  followups: followups.slice(0, turns - 1),
  startedAt: new Date().toISOString(),
  turns: [] as unknown[],
};

for (let turn = 1; turn <= turns; turn++) {
  process.stdout.write(`turn ${turn}/${turns} … `);
  const started = Date.now();
  // No refusal fallbacks on purpose: a fallback would silently swap the
  // model under measurement. A refusal is recorded and ends the run.
  const message = await client.messages
    .stream({
      model: args.model!,
      max_tokens: 64000,
      output_config: { effort: args.effort as Effort },
      system: SYSTEM,
      messages,
    })
    .finalMessage();

  const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const html = extractHtml(text);
  const file = `turn-${turn}.html`;
  if (html) writeFileSync(join(outDir, file), html);

  meta.turns.push({
    turn,
    prompt: turn === 1 ? brief : followups[turn - 2],
    file: html ? file : null,
    stopReason: message.stop_reason,
    usage: message.usage,
    ms: Date.now() - started,
  });
  console.log(`${message.stop_reason}, ${message.usage.output_tokens} output tokens${html ? "" : ", NO HTML"}`);

  // Append the full content, thinking blocks included, so the history stays append-only.
  messages.push({ role: "assistant", content: message.content });
  if (message.stop_reason !== "end_turn" || !html) break;
  if (turn < turns) messages.push({ role: "user", content: followups[turn - 1] });
}

writeFileSync(join(outDir, "meta.json"), JSON.stringify({ ...meta, finishedAt: new Date().toISOString() }, null, 2));
writeFileSync(join(outDir, "transcript.json"), JSON.stringify(messages, null, 2));
console.log(`wrote ${outDir}`);

function extractHtml(text: string): string | null {
  const fenced = text.match(/```(?:html)?\s*\n([\s\S]*?)\n```/i);
  const body = (fenced ? fenced[1] : text).trim();
  return /<html[\s>]/i.test(body) ? body + "\n" : null;
}
