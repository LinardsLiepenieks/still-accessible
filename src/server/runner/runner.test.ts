import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DraftInput, RunRecord } from "../../shared/types.ts";
import type { ModelService, ServiceTurn, TurnInput } from "../models/service.ts";
import { ModelError } from "../models/types.ts";
import { createStore } from "../storage.ts";
import { expandRuns } from "./expand.ts";
import { createLanes } from "./lanes.ts";
import { createRunner } from "./runner.ts";

const PAGE = "<!doctype html><html><body>hi</body></html>";

function draft(over: Partial<DraftInput["setup"]> = {}): DraftInput {
  return {
    title: "Runner test",
    setup: {
      models: ["claude-opus-5-5", "gpt-6-luna"],
      reasoning: "lowest",
      brief: { text: "A bakery page.", sourceName: null },
      skills: [{ name: "minimal", text: "Use few colours." }],
      followups: ["Add hours.", "Add a map."],
      audit: { engines: ["axe"], withAndWithoutTools: false },
      repeats: 2,
      parallel: 3,
      ...over,
    },
  };
}

/** A model service that answers every turn with a page and records what it was asked. */
function fakeModels(answer: (input: TurnInput, call: number) => Promise<Partial<ServiceTurn>> | Partial<ServiceTurn> = () => ({})) {
  const calls: TurnInput[] = [];
  const service = {
    async checkKey() {
      throw new Error("not used");
    },
    async generateTurn(input: TurnInput): Promise<ServiceTurn> {
      calls.push(input);
      const over = await answer(input, calls.length);
      const text = over.text ?? PAGE;
      return {
        history: [...input.history, { role: "user", content: input.prompt }, { role: "assistant", content: [{ type: "text", text: PAGE }] }],
        text,
        parts: [{ kind: "thinking", text: null }, { kind: "text", text }],
        stop: "end",
        stopRaw: "end_turn",
        usage: { inputTokens: 1, outputTokens: 2, reasoningTokens: null },
        usageRaw: {},
        request: { model: input.model },
        servedBy: input.model,
        provider: input.model.startsWith("gpt") ? "openai" : "anthropic",
        reasoning: input.reasoning,
        effort: "low",
        attempts: 1,
        ...over,
      };
    },
  };
  return { service: service as unknown as ModelService, calls };
}

function queued(over: Partial<DraftInput["setup"]> = {}) {
  const root = mkdtempSync(join(tmpdir(), "sa-runner-"));
  const store = createStore(root);
  const id = store.create(draft(over)).id;
  store.queue(id);
  return { store, id, root };
}

const quiet = () => {};

test("runs expand to models × (baseline + skills) × repeats, repeat by repeat", () => {
  const { store, id } = queued();
  const runs = expandRuns(store.get(id).setup, 3);
  assert.deepEqual(
    runs.map((r) => r.id),
    [
      "claude-opus-5-5__baseline__r1",
      "gpt-6-luna__baseline__r1",
      "claude-opus-5-5__minimal__r1",
      "gpt-6-luna__minimal__r1",
      "claude-opus-5-5__baseline__r2",
      "gpt-6-luna__baseline__r2",
      "claude-opus-5-5__minimal__r2",
      "gpt-6-luna__minimal__r2",
    ],
  );
  assert.deepEqual(runs.map((r) => r.order), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test("an experiment runs every turn of every run and writes its files", async () => {
  const { store, id } = queued();
  const { service, calls } = fakeModels();
  await createRunner({ store, models: service, log: quiet }).kick();

  const exp = store.get(id);
  assert.equal(exp.status, "done");
  assert.ok(exp.startedAt && exp.finishedAt);
  assert.equal(exp.runs.length, 8);
  assert.ok(exp.runs.every((r) => r.status === "done" && r.ended === "complete" && r.turnsDone === 3));
  assert.equal(calls.length, 8 * 3);

  const dir = store.runDir(id, "gpt-6-luna__minimal__r2");
  for (const f of ["run.json", "transcript.json", "turn-1.html", "turn-2.html", "turn-3.html"]) assert.ok(existsSync(join(dir, f)), f);
  const record = JSON.parse(readFileSync(join(dir, "run.json"), "utf8")) as RunRecord;
  assert.deepEqual(record.turns.map((t) => t.prompt), ["A bakery page.", "Add hours.", "Add a map."]);
  assert.equal(record.skill?.name, "minimal");
  assert.match(record.system.text, /Use few colours\.$/);
  assert.equal(record.provider, "openai");
  assert.ok(record.harness.node && "openai" in record.harness.sdk);

  // The baseline gets the format rules only; each turn gets the previous turn's history exactly.
  const base = calls.filter((c) => c.model === "claude-opus-5-5" && !c.system.includes("Use few colours"));
  assert.equal(base.length, 6);
  const run = calls.filter((c) => c.model === "gpt-6-luna" && c.system.includes("Use few colours")).slice(0, 3);
  assert.equal(run[0].history.length, 0);
  assert.equal(run[1].history.length, 2);
  assert.equal(run[2].history.length, 4);
});

test("lanes cap requests per provider, and the experiment's parallel setting caps runs", async () => {
  const { store } = queued({ repeats: 3, parallel: 10 });
  let now = { anthropic: 0, openai: 0 };
  let peak = { anthropic: 0, openai: 0 };
  const { service } = fakeModels(async (input) => {
    const p = input.model.startsWith("gpt") ? "openai" : "anthropic";
    now[p]++;
    peak[p] = Math.max(peak[p], now[p]);
    await new Promise((ok) => setTimeout(ok, 5));
    now[p]--;
    return {};
  });
  await createRunner({ store, models: service, lanes: createLanes({ anthropic: 2, openai: 1, "claude-code": 1 }), log: quiet }).kick();
  assert.equal(peak.anthropic, 2);
  assert.equal(peak.openai, 1);
});

test("a failing run is recorded as failed; the others finish", async () => {
  const { store, id } = queued({ models: ["claude-opus-5-5"], skills: [], repeats: 3, parallel: 1 });
  const { service } = fakeModels((_, call) => {
    if (call === 2) throw new ModelError("rate_limit", "still limited after retries", 429);
    return {};
  });
  await createRunner({ store, models: service, log: quiet }).kick();
  const runs = store.get(id).runs;
  assert.deepEqual(runs.map((r) => r.status), ["failed", "done", "done"]);
  assert.equal(runs[0].ended, "error");
  assert.equal(runs[0].turnsDone, 1);
  const record = JSON.parse(readFileSync(join(store.runDir(id, runs[0].id), "run.json"), "utf8")) as RunRecord;
  assert.deepEqual(record.error, { kind: "rate_limit", status: 429, message: "still limited after retries", turn: 2 });
  assert.equal(store.list()[0].failedCount, 1);
});

test("a reply without a page, a refusal or the output limit ends the run early, as a result", async () => {
  const { store, id } = queued({ models: ["claude-opus-5-5"], skills: [], repeats: 3, parallel: 1 });
  const { service } = fakeModels((_, call) =>
    call === 1 ? { text: "Sure! What colours?" } : call === 2 ? { stop: "refusal", stopRaw: "refusal" } : call === 4 ? { stop: "max_tokens" } : {},
  );
  await createRunner({ store, models: service, log: quiet }).kick();
  const runs = store.get(id).runs;
  assert.deepEqual(runs.map((r) => [r.status, r.ended, r.turnsDone]), [["done", "no_html", 1], ["done", "refusal", 1], ["done", "max_tokens", 2]]);
  const record = JSON.parse(readFileSync(join(store.runDir(id, runs[0].id), "run.json"), "utf8")) as RunRecord;
  assert.equal(record.turns[0].file, null, "no page is saved, and the turn is still recorded");
});

test("after a crash, a new runner resumes each run at its next turn with the history as saved", async () => {
  const { store, id } = queued({ models: ["claude-opus-5-5"], skills: [], repeats: 1, parallel: 1 });

  // First process: turn 1 completes, turn 2 never returns (the process dies there).
  const first = fakeModels((_, call) => (call === 2 ? new Promise<never>(() => {}) : {}));
  void createRunner({ store, models: first.service, log: quiet }).kick();
  const runId = "claude-opus-5-5__baseline__r1";
  const dir = store.runDir(id, runId);
  while (store.get(id).runs[0]?.turnsDone !== 1) await new Promise((ok) => setTimeout(ok, 2));
  const savedHistory = JSON.parse(readFileSync(join(dir, "transcript.json"), "utf8"));

  // It died after writing the transcript but before run.json: an unconfirmed extra entry.
  writeFileSync(join(dir, "transcript.json"), JSON.stringify([...savedHistory, { role: "user", content: "half-written" }]));

  // Second process.
  const second = fakeModels();
  await createRunner({ store, models: second.service, log: quiet }).kick();
  assert.deepEqual(second.calls.map((c) => c.prompt), ["Add hours.", "Add a map."]);
  assert.deepEqual(second.calls[0].history, savedHistory);
  const exp = store.get(id);
  assert.equal(exp.status, "done");
  assert.deepEqual([exp.runs[0].status, exp.runs[0].turnsDone], ["done", 3]);
  const record = JSON.parse(readFileSync(join(dir, "run.json"), "utf8")) as RunRecord;
  assert.deepEqual(record.turns.map((t) => t.turn), [1, 2, 3]);
});

test("experiments run one at a time, in the order they were queued", async () => {
  const root = mkdtempSync(join(tmpdir(), "sa-runner-"));
  const store = createStore(root);
  const one = { ...draft({ models: ["claude-opus-5-5"], skills: [], repeats: 1 }), title: "First" };
  const a = store.create(one).id;
  const b = store.create({ ...one, title: "Second" }).id;
  store.queue(a);
  await new Promise((ok) => setTimeout(ok, 5));
  store.queue(b);
  const seen: string[] = [];
  const { service } = fakeModels((input) => {
    const running = store.list().filter((e) => e.status === "running").map((e) => e.title);
    assert.equal(running.length, 1, "never two at once");
    if (input.prompt === "A bakery page.") seen.push(running[0]);
    return {};
  });
  await createRunner({ store, models: service, log: quiet }).kick();
  assert.deepEqual(seen, ["First", "Second"]);
});
