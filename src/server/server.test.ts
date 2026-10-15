import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DraftInput } from "../shared/types.ts";
import { maskKey, parseEnv, setEnvVar } from "./env.ts";
import { A11Y_WORDS, formula, planCounts, preflight } from "../shared/plan.ts";
import { createStore, slug } from "./storage.ts";
import { API_HEADER } from "./api.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "sa-test-"));

function draft(over: Partial<DraftInput["setup"]> = {}, title = "Tallyboard landing page"): DraftInput {
  return {
    title,
    setup: {
      models: ["claude-opus-5-5"],
      reasoning: "lowest",
      brief: { text: "Build a landing page for Tallyboard.", sourceName: "landing.md" },
      skills: [{ name: "style.md", text: "Use a bento grid." }],
      followups: ["Add a pricing section.", "  "],
      audit: { engines: ["axe"], withAndWithoutTools: false },
      repeats: 3,
      parallel: 2,
      ...over,
    },
  };
}

test("slug makes safe, readable ids", () => {
  assert.equal(slug("Tallyboard landing page"), "tallyboard-landing-page");
  assert.equal(slug("  Ünïcode & stuff!! "), "unicode-stuff");
  assert.equal(slug("???"), "untitled");
});

test("create writes a self-describing folder with fingerprinted files", () => {
  const store = createStore(tmp());
  const e = store.create(draft());
  assert.match(e.id, /^tallyboard-landing-page-[0-9a-f]{4}$/);
  assert.equal(e.status, "draft");
  assert.deepEqual(e.setup.followups, ["Add a pricing section."]);
  assert.equal(e.setup.skills[0].file, "skills/style.md");
  assert.equal(e.setup.brief?.sourceName, "landing.md");
  const view = store.get(e.id);
  assert.equal(view.briefText, "Build a landing page for Tallyboard.");
  assert.deepEqual(view.skillTexts, ["Use a bento grid."]);
  assert.equal(store.list()[0].plan.runs, 1 * 2 * 1 * 3, "baseline + one skill");
});

test("duplicate skill names get a suffix; removed skills leave no file", () => {
  const root = tmp();
  const store = createStore(root);
  const e = store.create(draft({ skills: [{ name: "a.md", text: "1" }, { name: "A.md", text: "2" }] }));
  assert.deepEqual(e.setup.skills.map((k) => k.file), ["skills/a.md", "skills/a-2.md"]);
  store.update(e.id, draft({ skills: [] }));
  assert.deepEqual(readdirSync(join(root, "experiments", e.id)).sort(), ["brief.md", "experiment.json"]);
});

test("queued experiments are frozen and can't be deleted", () => {
  const store = createStore(tmp());
  const e = store.create(draft());
  const q = store.queue(e.id);
  assert.equal(q.status, "queued");
  assert.ok(q.queuedAt);
  assert.throws(() => store.update(e.id, draft()), /queued/);
  assert.throws(() => store.remove(e.id), /drafts/);
});

test("unknown or unsafe ids are a 404, not a path", () => {
  const store = createStore(tmp());
  assert.throws(() => store.get("../../etc"), /No such experiment/);
});

test("setEnvVar changes one line and keeps the rest", () => {
  const file = join(tmp(), ".env");
  writeFileSync(file, "# keys\nOTHER=1\nANTHROPIC_API_KEY=old\n");
  setEnvVar(file, "ANTHROPIC_API_KEY", "sk-ant-new");
  setEnvVar(file, "OPENAI_API_KEY", "sk-proj-x y");
  assert.equal(readFileSync(file, "utf8"), '# keys\nOTHER=1\nANTHROPIC_API_KEY=sk-ant-new\nOPENAI_API_KEY="sk-proj-x y"\n');
  assert.equal(parseEnv(readFileSync(file, "utf8")).get("OPENAI_API_KEY"), "sk-proj-x y");
  setEnvVar(file, "ANTHROPIC_API_KEY", "");
  assert.ok(!readFileSync(file, "utf8").includes("ANTHROPIC"));
});

test("maskKey never shows the secret", () => {
  assert.equal(maskKey("sk-ant-api03-abcdefgha41f"), "sk-ant-…a41f");
  assert.equal(maskKey("sk-proj-0123456789"), "sk-proj-…6789");
});

test("API: guards, save, preflight, queue", async () => {
  const dir = tmp();
  process.env.SA_DATA_DIR = join(dir, "data");
  process.env.SA_ENV_FILE = join(dir, ".env");
  const { startApp } = await import("./main.ts");
  const { server, url } = await startApp(0, { runner: false });
  const h = { [API_HEADER]: "1", "content-type": "application/json" };
  try {
    assert.equal((await fetch(`${url}/api/experiments`)).status, 403, "no header → forbidden");

    const created = await (await fetch(`${url}/api/experiments`, { method: "POST", headers: h, body: JSON.stringify(draft()) })).json();
    assert.equal(created.status, "draft");

    // No API key yet, and the brief mentions accessibility: Run is refused with reasons.
    const bad = draft({ brief: { text: "Make it accessible.", sourceName: null } });
    const r1 = await fetch(`${url}/api/experiments/${created.id}/queue`, { method: "POST", headers: h, body: JSON.stringify(bad) });
    assert.equal(r1.status, 422);
    const fields = (await r1.json()).problems.map((p: { field: string }) => p.field);
    assert.deepEqual(fields.sort(), ["brief", "models"]);

    // A run on disk, as the runner leaves it: its record through the API, its page through /pages, sandboxed.
    const runDir = join(dir, "data", "experiments", created.id, "runs", "claude-opus-5-5__baseline__r1");
    mkdirSync(runDir, { recursive: true });
    writeFileSync(join(runDir, "run.json"), JSON.stringify({ schema: 1, runId: "claude-opus-5-5__baseline__r1", turns: [] }));
    writeFileSync(join(runDir, "turn-1.html"), "<!doctype html><html><body>page</body></html>");
    const rec = await fetch(`${url}/api/experiments/${created.id}/runs/claude-opus-5-5__baseline__r1`, { headers: h });
    assert.equal((await rec.json()).runId, "claude-opus-5-5__baseline__r1");
    assert.equal((await fetch(`${url}/api/experiments/${created.id}/runs/nope__r1`, { headers: h })).status, 404);

    const page = await fetch(`${url}/pages/${created.id}/claude-opus-5-5__baseline__r1/turn-1.html`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /page/);
    assert.match(page.headers.get("content-security-policy") ?? "", /^sandbox allow-scripts;.*default-src 'none'/);
    assert.equal(page.headers.get("x-frame-options"), "SAMEORIGIN");
    for (const bad of [
      `/pages/${created.id}/claude-opus-5-5__baseline__r1/run.json`,
      `/pages/${created.id}/claude-opus-5-5__baseline__r1/..%2Frun.json`,
      `/pages/${created.id}/..%2F..%2F/turn-1.html`,
      `/pages/${created.id}/claude-opus-5-5__baseline__r1/turn-2.html`,
    ]) {
      assert.equal((await fetch(`${url}${bad}`)).status, 404, bad);
    }

    const check = await (await fetch(`${url}/api/providers/anthropic/check`, { headers: h })).json();
    assert.equal(check.status, "no-key", "no key yet → nothing sent to the provider");
    assert.equal((await fetch(`${url}/api/providers/nope/check`, { headers: h })).status, 404);

    const k = await fetch(`${url}/api/providers/anthropic/key`, { method: "PUT", headers: h, body: JSON.stringify({ key: "sk-ant-api03-secretsecreta41f" }) });
    const anthropic = await k.json();
    assert.equal(anthropic.keyHint, "sk-ant-…a41f");
    assert.ok(!JSON.stringify(anthropic).includes("secret"));

    const r2 = await fetch(`${url}/api/experiments/${created.id}/queue`, { method: "POST", headers: h, body: JSON.stringify(draft()) });
    assert.equal(r2.status, 200);
    assert.equal((await r2.json()).status, "queued");
    const r3 = await fetch(`${url}/api/experiments/${created.id}`, { method: "PUT", headers: h, body: JSON.stringify(draft()) });
    assert.equal(r3.status, 409);
    assert.ok(existsSync(join(dir, "data", "experiments", created.id, "experiment.json")));

    // 1e400 parses to Infinity, which JSON would write back as null.
    for (const repeats of ["-5", "1.5", "1e400"]) {
      const body = JSON.stringify(draft()).replace('"repeats":3', `"repeats":${repeats}`);
      const r = await fetch(`${url}/api/experiments`, { method: "POST", headers: h, body });
      assert.equal(r.status, 400, `repeats ${repeats} → bad request`);
    }

    assert.equal((await fetch(`${url}/%E0%A4%A`)).status, 400, "malformed URL → bad request");
    assert.equal((await fetch(`${url}/api/experiments`, { headers: h })).status, 200, "server still up");
  } finally {
    server.close();
  }
});

test("formula reads like the form's sum", () => {
  assert.equal(
    formula(planCounts({ models: 2, skills: 0, withAndWithoutTools: true, repeats: 3 })),
    "2 models × 1 condition × 2 (with and without audit tools) × 3 repeats = 12 runs",
  );
});

test("the accessibility check flags the words, not words that contain them", () => {
  for (const t of ["Add aria labels", "Make it accessible", "Check WCAG", "better contrast"]) assert.ok(A11Y_WORDS.test(t), t);
  for (const t of ["A dark variant of the hero", "Various sections", "A Bulgarian bakery"]) assert.ok(!A11Y_WORDS.test(t), t);
});

test("a blank follow-up in the middle blocks Run instead of renumbering the turns", () => {
  const keys = new Set(["claude-opus-5-5"]);
  const gap = draft({ followups: ["", "Add a pricing table", "  "] });
  assert.deepEqual(preflight(gap, keys).map((p) => p.message), ["Turn 2 is empty."]);
  const store = createStore(tmp());
  assert.deepEqual(store.create(gap).setup.followups, ["", "Add a pricing table"]);
});
