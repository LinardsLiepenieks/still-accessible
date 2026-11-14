import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DraftInput, RunRecord } from "../../shared/types.ts";
import type { AgentService, ServiceTurn, TurnInput } from "../agents/service.ts";
import { AgentError } from "../agents/types.ts";
import { createStore } from "../storage.ts";
import { expandRuns } from "./expand.ts";
import { createLanes } from "./lanes.ts";
import { createRunner, firstMessage } from "./runner.ts";
import { OUTPUT_RULE } from "./output-rule.ts";

const PAGE = "<!doctype html><html><body>hi</body></html>";
const OPUS = "claude-code-opus-5-5";
const LUNA = "codex-gpt-6-luna";

function draft(over: Partial<DraftInput["setup"]> = {}): DraftInput {
  return {
    title: "Runner test",
    setup: {
      models: [OPUS, LUNA],
      brief: { text: "A bakery page.", sourceName: null },
      skills: [{ name: "minimal", text: "Use few colours." }],
      followups: ["Add hours.", "Add a map."],
      audit: { engines: ["axe"] },
      feedback: "none",
      repeats: 2,
      parallel: 3,
      ...over,
    },
  };
}

type Answer = Partial<ServiceTurn> & { page?: string | null };

/** An agent service that writes a page into the workspace on every turn and records what it was asked. */
function fakeAgents(answer: (input: TurnInput, call: number) => Promise<Answer> | Answer = () => ({})) {
  const calls: (TurnInput & { pageBefore: string | null })[] = [];
  let sessions = 0;
  const service = {
    async turn(input: TurnInput): Promise<ServiceTurn> {
      input.reset?.();
      const pagePath = join(input.dir, "index.html");
      calls.push({ ...input, pageBefore: existsSync(pagePath) ? readFileSync(pagePath, "utf8") : null });
      const over = await answer(input, calls.length);
      const page = over.page === undefined ? `${PAGE}<!-- ${calls.length} -->` : over.page;
      if (page !== null) writeFileSync(pagePath, page);
      return {
        session: input.session ?? `s${++sessions}`,
        parts: [{ kind: "thinking", text: null }, { kind: "tool", name: "Write", summary: "index.html" }, { kind: "text", text: "Done." }],
        text: "Done.",
        events: [{ type: "fake", prompt: input.prompt }],
        stop: "end",
        stopRaw: "end_turn",
        usage: { inputTokens: 1, outputTokens: 2, reasoningTokens: null },
        usageIsSessionTotal: false,
        usageRaw: {},
        modelReported: input.model === OPUS ? "claude-opus-5-5" : null,
        init: { version: "test" },
        request: { bin: "fake", args: [], env: {} },
        agent: input.model === OPUS ? "claude-code" : "codex",
        attempts: 1,
        retries: [],
        ...over,
      };
    },
  };
  return { service: service as unknown as AgentService, calls };
}

function queued(over: Partial<DraftInput["setup"]> = {}) {
  const root = mkdtempSync(join(tmpdir(), "sa-runner-"));
  const store = createStore(join(root, "data"));
  const id = store.create(draft(over)).id;
  store.queue(id);
  return { store, id, root, workRoot: join(root, "work") };
}

const quiet = () => {};

test("runs expand to models × (baseline + skills) × repeats, repeat by repeat", () => {
  const { store, id } = queued();
  const runs = expandRuns(store.get(id).setup, 3);
  assert.deepEqual(
    runs.map((r) => r.id),
    [
      "claude-code-opus-5-5__baseline__r1",
      "codex-gpt-6-luna__baseline__r1",
      "claude-code-opus-5-5__minimal__r1",
      "codex-gpt-6-luna__minimal__r1",
      "claude-code-opus-5-5__baseline__r2",
      "codex-gpt-6-luna__baseline__r2",
      "claude-code-opus-5-5__minimal__r2",
      "codex-gpt-6-luna__minimal__r2",
    ],
  );
  assert.deepEqual(runs.map((r) => r.order), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test("with the baseline switched off, only the skills' conditions run", () => {
  const { store, id } = queued({ baseline: false, repeats: 1 });
  assert.deepEqual(expandRuns(store.get(id).setup, 3).map((r) => r.condition), ["minimal", "minimal"]);
  assert.equal(store.list()[0].plan.conditions, 1);
});

test("an experiment runs every turn of every run and writes its files", async () => {
  const { store, id, workRoot } = queued();
  const { service, calls } = fakeAgents();
  await createRunner({ store, agents: service, workRoot, log: quiet }).kick();

  const exp = store.get(id);
  assert.equal(exp.status, "done");
  assert.ok(exp.startedAt && exp.finishedAt);
  assert.equal(exp.runs.length, 8);
  assert.ok(exp.runs.every((r) => r.status === "done" && r.ended === "complete" && r.turnsDone === 3));
  assert.equal(calls.length, 8 * 3);

  const dir = store.runDir(id, "codex-gpt-6-luna__minimal__r2");
  for (const f of ["run.json", "transcript.json", "turn-1.html", "turn-2.html", "turn-3.html"]) assert.ok(existsSync(join(dir, f)), f);
  const record = JSON.parse(readFileSync(join(dir, "run.json"), "utf8")) as RunRecord;
  // The skill goes once, before the brief in turn 1's message, and the output rule after it.
  assert.deepEqual(record.turns.map((t) => t.prompt), [`Use few colours.\n\n---\n\nA bakery page.\n\n${OUTPUT_RULE}`, "Add hours.", "Add a map."]);
  assert.equal(record.skill?.name, "minimal");
  assert.equal(record.skillPlacement, "first-message");
  assert.equal(record.outputRule.text, OUTPUT_RULE);
  assert.equal(record.totals.ms, record.turns.reduce((a, t) => a + t.ms, 0));
  assert.deepEqual([record.agent, record.sentModel], ["codex", "gpt-6-luna"]);
  assert.ok(record.harness.node && "codex" in record.harness.cli);
  assert.deepEqual(record.agentInit, { version: "test" });

  // Each run has its own workspace; turn 1 starts a session and the follow-ups continue it.
  const run = calls.filter((c) => c.model === LUNA && c.dir === record.workspace);
  assert.equal(run.length, 3);
  assert.deepEqual(run.map((c) => c.session === null), [true, false, false]);
  assert.equal(run[1].session, run[2].session);
  assert.ok(record.workspace.startsWith(workRoot));
  assert.equal(new Set(calls.map((c) => c.dir)).size, 8);
});

test("a turn's page is what the agent left in the workspace", async () => {
  const { store, id, workRoot } = queued({ models: [OPUS], skills: [], repeats: 1 });
  const { service, calls } = fakeAgents();
  await createRunner({ store, agents: service, workRoot, log: quiet }).kick();
  const dir = store.runDir(id, "claude-code-opus-5-5__baseline__r1");
  const record = JSON.parse(readFileSync(join(dir, "run.json"), "utf8")) as RunRecord;
  assert.deepEqual(record.turns.map((t) => readFileSync(join(dir, t.file!), "utf8")), [1, 2, 3].map((n) => `${PAGE}<!-- ${n} -->`));
  assert.equal(calls[1].pageBefore, `${PAGE}<!-- 1 -->`, "the next turn starts from the last confirmed page");
  assert.equal(record.turns[0].servedBy, "claude-opus-5-5");
  assert.ok(record.turns.every((t) => t.pageChanged));
  assert.equal(record.turns[0].response.parts.at(-1)?.kind, "code");
  assert.equal(firstMessage("Brief.", null), `Brief.\n\n${OUTPUT_RULE}`);
});

test("self-review follows every turn with Guriţă & Vatavu's question; the reviewed page is the turn's", async () => {
  const { store, id, workRoot } = queued({ models: [OPUS], skills: [], repeats: 1, feedback: "self-review" });
  const { service, calls } = fakeAgents();
  await createRunner({ store, agents: service, workRoot, log: quiet }).kick();

  // Two exchanges per turn, all in one session.
  assert.equal(calls.length, 3 * 2);
  assert.deepEqual(calls.map((c) => c.session === null), [true, false, false, false, false, false]);
  assert.match(calls[1].prompt, /^What accessibility issues might be present in the UI you just generated, and how could they be improved\?/);

  const dir = store.runDir(id, "claude-code-opus-5-5__baseline__r1");
  const record = JSON.parse(readFileSync(join(dir, "run.json"), "utf8")) as RunRecord;
  assert.equal(record.feedback, "self-review");
  for (const t of record.turns) {
    assert.equal(t.file, `turn-${t.turn}.html`);
    assert.equal(t.draftFile, `turn-${t.turn}-draft.html`);
    assert.ok(t.review && t.ms >= t.review.ms);
    assert.ok(existsSync(join(dir, t.file!)) && existsSync(join(dir, t.draftFile!)));
  }
  assert.equal(readFileSync(join(dir, "turn-1-draft.html"), "utf8"), `${PAGE}<!-- 1 -->`);
  assert.equal(readFileSync(join(dir, "turn-1.html"), "utf8"), `${PAGE}<!-- 2 -->`);
  assert.equal(record.totals.inputTokens, 3 * 2 * 1);
});

test("with audit-tool feedback, the harness audits each draft and sends the agent the result", async () => {
  const { store, id, workRoot } = queued({ models: [LUNA], skills: [], repeats: 1, feedback: "audit-tool" });
  const audited: unknown[] = [];
  const fakeAxe = { audit: async (html: string) => (audited.push(html), { text: "axe-core found 1 WCAG 2.2 A/AA violation:\n1. x", isError: false, violations: 1 }) };
  const { service, calls } = fakeAgents();
  await createRunner({ store, agents: service, axe: () => fakeAxe, workRoot, log: quiet }).kick();

  assert.equal(calls.length, 6, "a scripted prompt and an audit reply per turn");
  assert.equal(audited.length, 3);
  assert.match(calls[1].prompt, /axe-core found 1 WCAG 2\.2 A\/AA violation/);
  const dir = store.runDir(id, "codex-gpt-6-luna__baseline__r1");
  const record = JSON.parse(readFileSync(join(dir, "run.json"), "utf8")) as RunRecord;
  assert.equal(record.feedback, "audit-tool");
  for (const t of record.turns) {
    assert.equal(t.draftFile, `turn-${t.turn}-draft.html`);
    assert.equal(t.axeFeedback?.violations, 1);
    assert.ok(t.review && existsSync(join(dir, t.file!)));
  }
});

test("lanes cap turns per agent, and the experiment's parallel setting caps runs", async () => {
  const { store, workRoot } = queued({ repeats: 3, parallel: 10 });
  const now = { "claude-code": 0, codex: 0 };
  const peak = { "claude-code": 0, codex: 0 };
  const { service } = fakeAgents(async (input) => {
    const p = input.model === OPUS ? "claude-code" : "codex";
    now[p]++;
    peak[p] = Math.max(peak[p], now[p]);
    await new Promise((ok) => setTimeout(ok, 5));
    now[p]--;
    return {};
  });
  await createRunner({ store, agents: service, lanes: createLanes({ "claude-code": 2, codex: 1 }), workRoot, log: quiet }).kick();
  assert.equal(peak["claude-code"], 2);
  assert.equal(peak.codex, 1);
});

test("a failing run is recorded as failed; the others finish", async () => {
  const { store, id, workRoot } = queued({ models: [OPUS], skills: [], repeats: 3, parallel: 1 });
  const { service } = fakeAgents((_, call) => {
    if (call === 2) throw new AgentError("rate_limit", "still limited after waiting", 429);
    return {};
  });
  await createRunner({ store, agents: service, workRoot, log: quiet }).kick();
  const runs = store.get(id).runs;
  assert.deepEqual(runs.map((r) => r.status), ["failed", "done", "done"]);
  assert.equal(runs[0].ended, "error");
  assert.equal(runs[0].turnsDone, 1);
  const record = JSON.parse(readFileSync(join(store.runDir(id, runs[0].id), "run.json"), "utf8")) as RunRecord;
  assert.deepEqual(record.error, { kind: "rate_limit", status: 429, message: "still limited after waiting", turn: 2 });
  assert.equal(store.list()[0].failedCount, 1);
});

test("retrying failed runs continues each from its last saved turn and keeps the failure on record", async () => {
  const { store, id, workRoot } = queued({ models: [OPUS], skills: [], repeats: 2, parallel: 1 });
  const first = fakeAgents((_, call) => {
    if (call === 2) throw new AgentError("timeout", "took too long", null);
    return {};
  });
  await createRunner({ store, agents: first.service, workRoot, log: quiet }).kick();
  assert.deepEqual(store.get(id).runs.map((r) => r.status), ["failed", "done"]);

  const { retried } = store.retryFailed(id);
  assert.equal(retried, 1);
  assert.equal(store.get(id).status, "running");
  const second = fakeAgents();
  await createRunner({ store, agents: second.service, workRoot, log: quiet }).kick();
  assert.deepEqual(second.calls.map((c) => c.prompt), ["Add hours.", "Add a map."], "only the failed run, from turn 2");
  assert.equal(second.calls[0].pageBefore, `${PAGE}<!-- 1 -->`);
  const exp = store.get(id);
  assert.equal(exp.status, "done");
  assert.deepEqual(exp.runs.map((r) => [r.status, r.turnsDone]), [["done", 3], ["done", 3]]);
  const record = JSON.parse(readFileSync(join(store.runDir(id, exp.runs[0].id), "run.json"), "utf8")) as RunRecord;
  assert.equal(record.error, null);
  assert.deepEqual(record.resumedAfter?.map((f) => [f.kind, f.turn]), [["timeout", 2]]);
  assert.throws(() => store.retryFailed(id), /No failed runs/);
});

test("a turn without a page, or a refusal, ends the run early, as a result", async () => {
  const { store, id, workRoot } = queued({ models: [OPUS], skills: [], repeats: 2, parallel: 1 });
  const { service } = fakeAgents((_, call) => (call === 1 ? { page: null } : call === 2 ? { stop: "refusal", stopRaw: "refusal" } : {}));
  await createRunner({ store, agents: service, workRoot, log: quiet }).kick();
  const runs = store.get(id).runs;
  assert.deepEqual(runs.map((r) => [r.status, r.ended, r.turnsDone]), [["done", "no_html", 1], ["done", "refusal", 1]]);
  const record = JSON.parse(readFileSync(join(store.runDir(id, runs[0].id), "run.json"), "utf8")) as RunRecord;
  assert.equal(record.turns[0].file, null, "no page is saved, and the turn is still recorded");
});

test("after a crash, a new runner resumes each run at its next turn, in the saved session, with the page put back", async () => {
  const { store, id, workRoot } = queued({ models: [OPUS], skills: [], repeats: 1, parallel: 1 });

  // First process: turn 1 completes, turn 2 scribbles on the page and never returns (the process dies there).
  const first = fakeAgents((input, call) => (call === 2 ? (writeFileSync(join(input.dir, "index.html"), "half-written"), new Promise<never>(() => {})) : {}));
  void createRunner({ store, agents: first.service, workRoot, log: quiet }).kick();
  const runId = "claude-code-opus-5-5__baseline__r1";
  const dir = store.runDir(id, runId);
  while (store.get(id).runs[0]?.turnsDone !== 1) await new Promise((ok) => setTimeout(ok, 2));
  await new Promise((ok) => setTimeout(ok, 20));
  const savedHistory = JSON.parse(readFileSync(join(dir, "transcript.json"), "utf8"));
  writeFileSync(join(dir, "transcript.json"), JSON.stringify([...savedHistory, { half: "written" }]));

  // Second process.
  const second = fakeAgents();
  await createRunner({ store, agents: second.service, workRoot, log: quiet }).kick();
  assert.deepEqual(second.calls.map((c) => c.prompt), ["Add hours.", "Add a map."]);
  assert.equal(second.calls[0].session, "s1");
  assert.equal(second.calls[0].pageBefore, `${PAGE}<!-- 1 -->`);
  const exp = store.get(id);
  assert.equal(exp.status, "done");
  assert.deepEqual([exp.runs[0].status, exp.runs[0].turnsDone], ["done", 3]);
  const record = JSON.parse(readFileSync(join(dir, "run.json"), "utf8")) as RunRecord;
  assert.deepEqual(record.turns.map((t) => t.turn), [1, 2, 3]);
  assert.equal(JSON.parse(readFileSync(join(dir, "transcript.json"), "utf8")).length, 3, "the unconfirmed entry is gone");
});

test("experiments run one at a time, in the order they were queued", async () => {
  const root = mkdtempSync(join(tmpdir(), "sa-runner-"));
  const store = createStore(root);
  const one = { ...draft({ models: [OPUS], skills: [], repeats: 1 }), title: "First" };
  const a = store.create(one).id;
  const b = store.create({ ...one, title: "Second" }).id;
  store.queue(a);
  await new Promise((ok) => setTimeout(ok, 5));
  store.queue(b);
  const seen: string[] = [];
  const { service } = fakeAgents((input) => {
    const running = store.list().filter((e) => e.status === "running").map((e) => e.title);
    assert.equal(running.length, 1, "never two at once");
    if (input.prompt.startsWith("A bakery page.")) seen.push(running[0]);
    return {};
  });
  await createRunner({ store, agents: service, workRoot: join(root, "work"), log: quiet }).kick();
  assert.deepEqual(seen, ["First", "Second"]);
});

test("Codex's running token totals become each exchange's own tokens", async () => {
  const { store, id, workRoot } = queued({ models: [LUNA], skills: [], repeats: 1 });
  let total = 0;
  const { service } = fakeAgents(() => ((total += 10), { usageIsSessionTotal: true, usage: { inputTokens: total * 10, outputTokens: total, reasoningTokens: total } }));
  await createRunner({ store, agents: service, workRoot, log: quiet }).kick();
  const record = JSON.parse(readFileSync(join(store.runDir(id, "codex-gpt-6-luna__baseline__r1"), "run.json"), "utf8")) as RunRecord;
  assert.deepEqual(record.turns.map((t) => t.usage.outputTokens), [10, 10, 10]);
  assert.equal(record.totals.inputTokens, 300);
});

test("a turn where the agent only answers keeps the page and says so", async () => {
  const { store, id, workRoot } = queued({ models: [LUNA], skills: [], repeats: 1 });
  const { service } = fakeAgents((_, call) => (call === 2 ? { page: null, text: "Which text feels too large?" } : {}));
  await createRunner({ store, agents: service, workRoot, log: quiet }).kick();
  const dir = store.runDir(id, "codex-gpt-6-luna__baseline__r1");
  const record = JSON.parse(readFileSync(join(dir, "run.json"), "utf8")) as RunRecord;
  assert.deepEqual(record.turns.map((t) => t.pageChanged), [true, false, true]);
  assert.equal(readFileSync(join(dir, "turn-2.html"), "utf8"), readFileSync(join(dir, "turn-1.html"), "utf8"));
});
