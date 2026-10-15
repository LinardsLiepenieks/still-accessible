import { test } from "node:test";
import assert from "node:assert/strict";
import type Anthropic from "@anthropic-ai/sdk";
import type OpenAI from "openai";
import { anthropicParts } from "./anthropic.ts";
import { claudeCodeParts, inputTokens } from "./claude-code.ts";
import { openaiParts } from "./openai.ts";

test("Anthropic: thinking (hidden or summarised), redacted thinking and text, in order", () => {
  const content = [
    { type: "thinking", thinking: "", signature: "s" },
    { type: "text", text: "Here:", citations: null },
    { type: "redacted_thinking", data: "x" },
    { type: "thinking", thinking: "Plan the table.", signature: "s" },
    { type: "text", text: "<html></html>", citations: null },
  ] as Anthropic.ContentBlock[];
  assert.deepEqual(anthropicParts(content), [
    { kind: "thinking", text: null },
    { kind: "text", text: "Here:" },
    { kind: "thinking", text: null },
    { kind: "thinking", text: "Plan the table." },
    { kind: "text", text: "<html></html>" },
  ]);
});

test("OpenAI: reasoning summaries, output text and refusals", () => {
  const output = [
    { type: "reasoning", id: "r1", summary: [] },
    { type: "reasoning", id: "r2", summary: [{ type: "summary_text", text: "A" }, { type: "summary_text", text: "B" }] },
    { type: "message", id: "m", role: "assistant", status: "completed", content: [{ type: "output_text", text: "<html></html>", annotations: [] }, { type: "refusal", refusal: "No." }] },
  ] as unknown as OpenAI.Responses.ResponseOutputItem[];
  assert.deepEqual(openaiParts(output), [
    { kind: "thinking", text: null },
    { kind: "thinking", text: "A\n\nB" },
    { kind: "text", text: "<html></html>" },
    { kind: "text", text: "No." },
  ]);
});

test("Claude Code: assistant messages' blocks, in order", () => {
  assert.deepEqual(
    claudeCodeParts([
      { kind: "assistant", message: { content: [{ type: "thinking", thinking: "" }] } },
      { kind: "assistant", message: { content: [{ type: "text", text: "<html></html>" }] } },
    ]),
    [{ kind: "thinking", text: null }, { kind: "text", text: "<html></html>" }],
  );
});

test("Claude Code input counts cached tokens too", () => {
  assert.equal(inputTokens({ input_tokens: 4, cache_read_input_tokens: 5200, cache_creation_input_tokens: 3100, output_tokens: 7001 }), 8304);
  assert.equal(inputTokens(undefined), 0);
});
