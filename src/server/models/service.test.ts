import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProviderId } from "../../shared/types.ts";
import { createModelService, type TurnInput } from "./service.ts";
import { systemPrompt, FORMAT_RULES } from "./system-prompt.ts";
import { ModelError, type ClientFactory, type ModelClient, type TurnRequest, type TurnResult } from "./types.ts";

const KEY = "sk-ant-api03-secretsecretsecret";

function envWith(text: string): string {
  const file = join(mkdtempSync(join(tmpdir(), "sa-models-")), ".env");
  writeFileSync(file, text);
  return file;
}

/** A client that records each request and answers from a script of results or errors. */
function fake(script: (TurnResult | ModelError)[] = [], models: string[] | ModelError = []) {
  const requests: TurnRequest[] = [];
  const keys: string[] = [];
  const factory: ClientFactory = (provider: ProviderId, apiKey: string): ModelClient => {
    keys.push(apiKey);
    return {
      provider,
      async listModels() {
        if (models instanceof ModelError) throw models;
        return models;
      },
      async generateTurn(req) {
        requests.push(req);
        const next = script.shift();
        if (!next) throw new Error("fake ran out of answers");
        if (next instanceof ModelError) throw next;
        return next;
      },
    };
  };
  return { factory, requests, keys };
}

function result(over: Partial<TurnResult> = {}): TurnResult {
  return {
    history: [{ role: "user", content: "x" }, { role: "assistant", content: [{ type: "thinking", thinking: "", signature: "sig" }, { type: "text", text: "<html></html>" }] }],
    text: "<html></html>",
    parts: [{ kind: "thinking", text: null }, { kind: "text", text: "<html></html>" }],
    stop: "end",
    stopRaw: "end_turn",
    usage: { inputTokens: 10, outputTokens: 20, reasoningTokens: null },
    usageRaw: {},
    request: {},
    servedBy: "claude-opus-5-5",
    ...over,
  };
}

const turn = (over: Partial<TurnInput> = {}): TurnInput => ({ model: "claude-opus-5-5", reasoning: "lowest", system: "s", history: [], prompt: "p", ...over });
const noSleep = async () => {};

test("reasoning maps to each model's own scale; Default sends no effort", async () => {
  const env = envWith(`ANTHROPIC_API_KEY=${KEY}\nOPENAI_API_KEY=sk-proj-abc\n`);
  const f = fake([result(), result(), result(), result()]);
  const s = createModelService({ envPath: env, clients: f.factory, sleep: noSleep });
  assert.equal((await s.generateTurn(turn({ reasoning: "lowest" }))).effort, "low");
  assert.equal((await s.generateTurn(turn({ reasoning: "highest" }))).effort, "max");
  assert.equal((await s.generateTurn(turn({ reasoning: "default" }))).effort, null);
  assert.equal((await s.generateTurn(turn({ model: "gpt-6-luna", reasoning: "lowest" }))).effort, "none");
  assert.deepEqual(f.requests.map((r) => r.effort), ["low", "max", null, "none"]);
  assert.equal(f.requests[0].maxOutputTokens, 128_000);
});

test("the model's output comes back untouched and the caller's history isn't changed", async () => {
  const env = envWith(`ANTHROPIC_API_KEY=${KEY}\n`);
  const answer = result();
  const before = [{ role: "user", content: "brief" }];
  const snapshot = JSON.stringify(before);
  const s = createModelService({ envPath: env, clients: fake([answer]).factory, sleep: noSleep });
  const out = await s.generateTurn(turn({ history: before }));
  assert.equal(JSON.stringify(out.history), JSON.stringify(answer.history));
  assert.equal(JSON.stringify(before), snapshot);
});

test("no key: refused before any client exists, so no other credentials can be picked up", async () => {
  const f = fake([result()]);
  const s = createModelService({ envPath: envWith(""), clients: f.factory, sleep: noSleep });
  await assert.rejects(s.generateTurn(turn()), (e: ModelError) => e.kind === "auth");
  assert.equal(f.keys.length, 0);
});

test("unknown model is refused", async () => {
  const s = createModelService({ envPath: envWith(`ANTHROPIC_API_KEY=${KEY}\n`), clients: fake().factory, sleep: noSleep });
  await assert.rejects(s.generateTurn(turn({ model: "claude-nope" })), (e: ModelError) => e.kind === "not_found");
});

test("rate limits and server errors are retried with the identical request, and counted", async () => {
  const waits: number[] = [];
  const f = fake([new ModelError("rate_limit", "slow down", 429), new ModelError("server", "oops", 529), result()]);
  const s = createModelService({ envPath: envWith(`ANTHROPIC_API_KEY=${KEY}\n`), clients: f.factory, sleep: async (ms) => void waits.push(ms) });
  const out = await s.generateTurn(turn());
  assert.equal(out.attempts, 3);
  assert.deepEqual(waits, [2000, 4000]);
  assert.equal(new Set(f.requests.map((r) => JSON.stringify(r))).size, 1, "every attempt sends the same request");
  assert.ok(f.requests.every((r) => r.model === "claude-opus-5-5"), "never another model");
});

test("bad requests aren't retried; retries stop at the limit", async () => {
  const bad = fake([new ModelError("bad_request", "no", 400), result()]);
  const s1 = createModelService({ envPath: envWith(`ANTHROPIC_API_KEY=${KEY}\n`), clients: bad.factory, sleep: noSleep });
  await assert.rejects(s1.generateTurn(turn()), (e: ModelError) => e.kind === "bad_request");
  assert.equal(bad.requests.length, 1);

  const down = fake(Array.from({ length: 5 }, () => new ModelError("network", "offline")));
  const s2 = createModelService({ envPath: envWith(`ANTHROPIC_API_KEY=${KEY}\n`), clients: down.factory, sleep: noSleep, maxAttempts: 3 });
  await assert.rejects(s2.generateTurn(turn()), (e: ModelError) => e.kind === "network");
  assert.equal(down.requests.length, 3);
});

test("key check: connected with per-model availability, invalid, unreachable, no key", async () => {
  const env = envWith(`ANTHROPIC_API_KEY=${KEY}\n`);
  const ok = await createModelService({ envPath: env, clients: fake([], ["claude-opus-5-5", "claude-haiku-5-5"]).factory }).checkKey("anthropic");
  assert.equal(ok.status, "ok");
  assert.deepEqual(ok.models, [
    { id: "claude-opus-5-5", available: true },
    { id: "claude-sonnet-5-5", available: false },
    { id: "claude-haiku-5-5", available: true },
  ]);

  const invalid = await createModelService({ envPath: env, clients: fake([], new ModelError("auth", "invalid x-api-key", 401)).factory }).checkKey("anthropic");
  assert.equal(invalid.status, "invalid");
  const down = await createModelService({ envPath: env, clients: fake([], new ModelError("network", "ECONNREFUSED")).factory }).checkKey("anthropic");
  assert.equal(down.status, "unreachable");
  const none = await createModelService({ envPath: env, clients: fake().factory }).checkKey("openai");
  assert.equal(none.status, "no-key");

  for (const r of [ok, invalid, down, none]) assert.ok(!JSON.stringify(r).includes("secret"), "the key never appears in a result");
});

test("the system prompt is the format rules, then each skill in order", () => {
  assert.equal(systemPrompt(), FORMAT_RULES);
  assert.equal(systemPrompt(["Use few colours.\n", "Dense grid."]), `${FORMAT_RULES}\n\nUse few colours.\n\nDense grid.`);
  assert.doesNotMatch(FORMAT_RULES, /accessib|a11y|wcag|aria|contrast/i);
});
