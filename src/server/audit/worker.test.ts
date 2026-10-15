import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser } from "playwright";
import type { DomNode, EngineId, Finding, RunRecord } from "../../shared/types.ts";
import { expandRuns } from "../runner/expand.ts";
import { createStore } from "../storage.ts";
import { fingerprint, type Engine } from "./engines.ts";
import type { Snapshotter } from "./snapshot.ts";
import { cellOf, identityFingerprint } from "./summarize.ts";
import { createAuditor } from "./worker.ts";

const finding = (criterion: string | null, element: string, over: Partial<Finding> = {}): Finding => ({
  engine: "axe",
  rule: "r",
  criterion,
  kind: criterion ? "violation" : "best-practice",
  element,
  engineRef: element,
  html: "<x>",
  message: "m",
  impact: null,
  ...over,
});

/** An engine that answers from the page text and counts its calls. */
function fakeEngine(id: EngineId, version = "1", answer: (html: string) => Finding[] = () => [finding("1.1.1", "img")]) {
  const calls: string[] = [];
  const engine: Engine = {
    id,
    version,
    config: {},
    viewport: { width: 1280, height: 800 },
    run: async (_b, html) => {
      calls.push(html);
      if (html.includes("CRASH")) throw new Error("page crashed the engine");
      return { findings: answer(html), externalRequests: [], pageErrors: [] };
    },
  };
  return { engine, calls };
}

const unavailable = (id: EngineId): Engine => ({ id, version: "unavailable", config: null, viewport: null, run: null });

/** An experiment with one run of `pages.length` turns, as the runner leaves it. */
function experiment(pages: (string | null)[], engines: EngineId[] = ["axe", "htmlcs"]) {
  const store = createStore(mkdtempSync(join(tmpdir(), "sa-audit-")));
  const id = store.create({
    title: "Audit test",
    setup: { models: ["claude-opus-5-5"], reasoning: "lowest", brief: { text: "b", sourceName: null }, skills: [], followups: pages.slice(1).map(() => "f"), audit: { engines, withAndWithoutTools: false }, repeats: 1, parallel: 1 },
  }).id;
  store.queue(id);
  const [run] = expandRuns(store.get(id).setup, pages.length);
  store.start(id, [{ ...run, status: "done", turnsDone: pages.length, ended: "complete" }]);
  const record = {
    turns: pages.map((html, i) => ({ turn: i + 1, file: html === null ? null : `turn-${i + 1}.html` })),
  } as unknown as RunRecord;
  pages.forEach((html, i) => html !== null && store.saveTurn(id, run.id, { file: `turn-${i + 1}.html`, html }, [], { ...record, turns: record.turns.slice(0, i + 1) }));
  return { store, id, runId: run.id };
}

const launch = async () => ({ close: async () => {} }) as unknown as Browser;

/** A snapshot of the fake pages: <html> and one element per <p>, named as the fake engine names them. */
const snapshotter: Snapshotter = {
  fingerprint: "dom@test",
  take: async (_b, html) => [
    { path: "html", tag: "html", attrs: [], text: "", visibleText: "", box: null, parent: -1 },
    ...[...html.matchAll(/<p>([^<]*)<\/p>/g)].map((m, i): DomNode => ({ path: `p:nth-of-type(${i + 1})`, tag: "p", attrs: [], text: m[1], visibleText: m[1], box: null, parent: 0 })),
  ],
};
const quiet = () => {};

test("cellOf counts distinct criterion × element violations across engines, not best practice or review", () => {
  const ok = (findings: Finding[]) => ({ status: "ok", findings }) as never;
  assert.equal(cellOf([ok([finding("1.1.1", "img"), finding("1.1.1", "img", { engine: "semantic" }), finding("1.4.3", "img"), finding(null, "div"), finding("2.4.4", "a", { kind: "review" })])]), 2);
  assert.equal(cellOf([ok([]), null]), null);
  assert.equal(cellOf([ok([]), { status: "error", findings: [] } as never]), "error");
  assert.equal(cellOf([]), null);
});

test("audits each page once per engine, records unavailable engines, and fills the cells", async () => {
  const { store, id, runId } = experiment(["<p>one</p>", "<p>two</p><p>more</p>", null]);
  const axe = fakeEngine("axe", "1", (html) => [...html.matchAll(/<p>/g)].map((_, i) => finding("1.3.1", `p:nth-of-type(${i + 1})`)));
  const engines = { axe: axe.engine, htmlcs: unavailable("htmlcs"), ibm: unavailable("ibm"), semantic: unavailable("semantic") };
  const auditor = createAuditor({ store, engines, launch, snapshotter, log: quiet });

  await auditor.kick();
  assert.equal(axe.calls.length, 2, "turn 3 has no page");
  assert.deepEqual(store.list()[0].runs[0].audit, [1, 2]);
  const dir = join(store.runDir(id, runId), "audit");
  assert.deepEqual(readdirSync(dir).sort(), [fingerprint(axe.engine), "htmlcs@unavailable"]);
  assert.equal(store.readAudit(id, runId, "htmlcs@unavailable", 1)?.status, "unavailable");

  await auditor.kick();
  assert.equal(axe.calls.length, 2, "nothing left to audit");
});

test("a new engine version audits again into a new folder and keeps the old results", async () => {
  const { store, id, runId } = experiment(["<p>one</p>"], ["axe"]);
  const v1 = fakeEngine("axe", "1");
  await createAuditor({ store, engines: { axe: v1.engine, htmlcs: unavailable("htmlcs"), ibm: unavailable("ibm"), semantic: unavailable("semantic") }, launch, snapshotter, log: quiet }).kick();
  const v2 = fakeEngine("axe", "2", () => []);
  await createAuditor({ store, engines: { axe: v2.engine, htmlcs: unavailable("htmlcs"), ibm: unavailable("ibm"), semantic: unavailable("semantic") }, launch, snapshotter, log: quiet }).kick();
  assert.equal(v2.calls.length, 1);
  assert.equal(readdirSync(join(store.runDir(id, runId), "audit")).length, 2);
  assert.deepEqual(store.list()[0].runs[0].audit, [0]);
});

test("an engine that fails on a page is saved as an error, not dropped or retried", async () => {
  const { store, id, runId } = experiment(["<p>ok</p>", "CRASH"], ["axe"]);
  const axe = fakeEngine("axe");
  const auditor = createAuditor({ store, engines: { axe: axe.engine, htmlcs: unavailable("htmlcs"), ibm: unavailable("ibm"), semantic: unavailable("semantic") }, launch, snapshotter, log: quiet });
  await auditor.kick();
  await auditor.kick();
  assert.equal(axe.calls.length, 2);
  assert.deepEqual(store.list()[0].runs[0].audit, [1, "error"]);
  assert.match(store.readAudit(id, runId, fingerprint(axe.engine), 2)?.error ?? "", /crashed/);
});

test("the runner's progress updates keep the audit cells", () => {
  const { store, id, runId } = experiment(["<p>one</p>"], ["axe"]);
  store.setAuditCell(id, runId, 1, 3);
  const run = store.list()[0].runs[0];
  const { audit: _, ...withoutAudit } = run;
  store.setRun(id, { ...withoutAudit, turnsDone: 1 });
  assert.deepEqual(store.list()[0].runs[0].audit, [3]);
});

test("compares each turn's violations with the turn before, following carried ones back to their first turn", async () => {
  const pages = ["<p>one</p>", "<p>one</p><p>two</p>", "<p>two</p>"];
  const { store, id, runId } = experiment(pages, ["axe"]);
  // A violation on every paragraph: "one" from turn 1, "two" from turn 2, and "one" goes in turn 3.
  const axe = fakeEngine("axe", "1", (html) => [...html.matchAll(/<p>/g)].map((_, i) => finding("1.3.1", `p:nth-of-type(${i + 1})`)));
  const engines = { axe: axe.engine, htmlcs: unavailable("htmlcs"), ibm: unavailable("ibm"), semantic: unavailable("semantic") };
  await createAuditor({ store, engines, launch, snapshotter, log: quiet }).kick();
  const fp = identityFingerprint([axe.engine]);
  assert.equal(store.readIdentity(id, runId, fp, 1), null, "turn 1 has nothing before it");
  const states = (turn: number) => store.readIdentity(id, runId, fp, turn)?.violations.map((v) => [v.state, v.element, v.since]);
  assert.deepEqual(states(2), [
    ["unchanged", "p:nth-of-type(1)", 1],
    ["new-element", "p:nth-of-type(2)", 2],
  ]);
  // Turn 3's only paragraph is "two", which was p 2 at turn 2.
  assert.deepEqual(states(3), [
    ["unchanged", "p:nth-of-type(1)", 2],
    ["removed", "p:nth-of-type(1)", 1],
  ]);
});
