// Builds the skill conditions from pinned upstream commits. Each condition is
// one .md file, added to an experiment through the form's Skills section.
// Skills are delivered as text: scripts and data files are left out, so every
// model gets the same words. Stripping is mechanical and every strip is
// asserted, so an upstream change fails the build instead of shifting a cut.
//
//   node skills/build.ts
//
// Writes skills/source/ (the files as fetched), skills/conditions/*.md,
// skills/diffs/*.diff (source → stripped) and skills/manifest.json.

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = dirname(new URL(import.meta.url).pathname);

const REPOS = {
  anthropic: { repo: "anthropics/skills", commit: "ca45fc496a3436251f191354091d557da31c15b5" },
  uupm: { repo: "nextlevelbuilder/ui-ux-pro-max-skill", commit: "3a13158ff1f32156cbe144108de48eda2ecaed9a" },
  krehel: { repo: "jakubkrehel/skills", commit: "60bf140e43c98b248e6594487384ec967e89d98a" },
} as const;
type RepoKey = keyof typeof REPOS;

const FRONTEND_DESIGN = ["skills/frontend-design/SKILL.md"];
const UUPM_RULES = [".claude/skills/ui-ux-pro-max/references/quick-reference.md", ".claude/skills/ui-ux-pro-max/references/pro-rules.md"];
const BETTER_UI = ["SKILL.md", "surfaces.md", "icons.md", "icon-transitions.md", "animations.md", "enter-exit.md", "performance.md"].map((f) => `skills/better-ui/${f}`);
const BETTER_A11Y = ["SKILL.md", "semantics-and-aria.md", "focus-and-keyboard.md", "forms.md", "hit-areas.md", "screen-readers.md", "motion-and-zoom.md"].map((f) => `skills/better-accessibility/${f}`);
// better-accessibility hands contrast to better-colors. Only that skill's contrast file joins the
// accessibility row: the rest of better-colors is palette design, which would change the design too.
const BETTER_CONTRAST = ["skills/better-colors/contrast.md"];

// Guriţă & Vatavu (2025, §3.1), accessibility-oriented prompt, verbatim:
// "Design an accessible banking app homepage with resizable text (no loss of
// functionality at 200% zoom), 4.5:1 minimum contrast ratio, clear semantic
// structure (proper headings, ARIA landmarks, labeled form controls), and
// 44x44px minimum touch targets per WCAG 2.1 AA". Their requirement list is
// kept word for word; only the subject is generalised from the banking app.
// 44x44 px is AAA 2.5.5 in WCAG 2.1, not AA: kept, and noted in the thesis.
const GV_CLAUSE =
  "Make the page accessible, with resizable text (no loss of functionality at 200% zoom), 4.5:1 minimum contrast ratio, clear semantic structure (proper headings, ARIA landmarks, labeled form controls), and 44x44px minimum touch targets per WCAG 2.1 AA.";

async function fetchFile(key: RepoKey, path: string): Promise<string> {
  const { repo, commit } = REPOS[key];
  const res = await fetch(`https://raw.githubusercontent.com/${repo}/${commit}/${path}`);
  if (!res.ok) throw new Error(`${repo}@${commit.slice(0, 7)} ${path}: HTTP ${res.status}`);
  const text = await res.text();
  const out = join(ROOT, "source", repo, path);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  return text;
}

/** Files joined in order, each headed by its source path. */
const join_ = (parts: { path: string; text: string }[]) => parts.map((p) => `<!-- ${p.path} -->\n\n${p.text.trim()}`).join("\n\n");

function replaceOnce(text: string, find: string, by: string, what: string): string {
  const n = text.split(find).length - 1;
  if (n !== 1) throw new Error(`${what}: expected the text once, found it ${n} times`);
  return text.replace(find, by);
}

/** frontend-design's one accessibility clause, in its "quality floor" sentence. */
function stripFrontendDesign(text: string): string {
  return replaceOnce(text, "visible keyboard focus, reduced motion respected, visually accessible, ", "", "frontend-design clause");
}

/** Removes a markdown section, from its heading line to the next heading of the same or a higher level. */
function removeSection(text: string, heading: RegExp, what: string): string {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => heading.test(l));
  if (start < 0) throw new Error(`${what}: heading not found`);
  const level = lines[start].match(/^#+/)![0].length;
  let end = lines.findIndex((l, i) => i > start && /^#+\s/.test(l) && l.match(/^#+/)![0].length <= level);
  if (end < 0) end = lines.length;
  return [...lines.slice(0, start), ...lines.slice(end)].join("\n");
}

/** A rule's own name: a bullet's `rule-id` or a table row's **Rule name**. */
const RULE_NAME = /^-\s+`([^`]+)`|^\|\s*\*\*([^*|]+)\*\*\s*\|/;

/**
 * ui-ux-pro-max, stripped by its authors' own labels: every section headed
 * "Accessibility", and every rule whose name says accessible or accessibility
 * (`color-accessible-pairs`, **Accessibility focus**). Rules the authors named
 * otherwise stay, even where their description mentions accessibility.
 */
function stripUupm(path: string, text: string): string {
  const out = path.endsWith("quick-reference.md")
    ? removeSection(text, /^###\s+\d+\.\s+Accessibility\b/, "quick-reference §1 Accessibility")
    : removeSection(text, /^###\s+Accessibility\s*$/, "pro-rules checklist Accessibility");
  const lines = out.split("\n");
  const named = lines.filter((l) => {
    const m = l.match(RULE_NAME);
    return m !== null && /accessib/i.test(m[1] ?? m[2]);
  });
  if (named.length === 0) throw new Error(`${path}: no rules named for accessibility`);
  return lines.filter((l) => !named.includes(l)).join("\n");
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

async function main() {
  for (const d of ["source", "conditions", "diffs"]) rmSync(join(ROOT, d), { recursive: true, force: true });
  mkdirSync(join(ROOT, "conditions"), { recursive: true });
  mkdirSync(join(ROOT, "diffs"), { recursive: true });

  const get = async (key: RepoKey, paths: string[]) => Promise.all(paths.map(async (path) => ({ path: `${REPOS[key].repo}/${path}`, text: await fetchFile(key, path) })));
  const fd = await get("anthropic", FRONTEND_DESIGN);
  const uupm = await get("uupm", UUPM_RULES);
  const bui = await get("krehel", BETTER_UI);
  const bacc = await get("krehel", [...BETTER_A11Y, ...BETTER_CONTRAST]);

  const fdStripped = fd.map((p) => ({ ...p, text: stripFrontendDesign(p.text) }));
  const uupmStripped = uupm.map((p) => ({ ...p, text: stripUupm(p.path, p.text) }));
  const gv = { path: "Guriţă & Vatavu (2025), §3.1, requirement list", text: GV_CLAUSE };

  // The no-skill baseline is the harness's own condition and needs no file.
  const conditions: { name: string; accessibility: "none" | "own" | "gv"; skill: string | null; parts: { path: string; text: string }[] }[] = [
    { name: "gv", accessibility: "gv", skill: null, parts: [gv] },
    { name: "frontend-design-stripped", accessibility: "none", skill: "frontend-design", parts: fdStripped },
    { name: "frontend-design", accessibility: "own", skill: "frontend-design", parts: fd },
    { name: "frontend-design-stripped-gv", accessibility: "gv", skill: "frontend-design", parts: [...fdStripped, gv] },
    { name: "ui-ux-pro-max-stripped", accessibility: "none", skill: "ui-ux-pro-max", parts: uupmStripped },
    { name: "ui-ux-pro-max", accessibility: "own", skill: "ui-ux-pro-max", parts: uupm },
    { name: "ui-ux-pro-max-stripped-gv", accessibility: "gv", skill: "ui-ux-pro-max", parts: [...uupmStripped, gv] },
    { name: "better-ui", accessibility: "none", skill: "better-ui", parts: bui },
    { name: "better-ui-accessibility", accessibility: "own", skill: "better-ui", parts: [...bui, ...bacc] },
    { name: "better-ui-gv", accessibility: "gv", skill: "better-ui", parts: [...bui, gv] },
  ];

  const manifest = {
    builtBy: "skills/build.ts",
    repos: REPOS,
    gvClause: GV_CLAUSE,
    conditions: conditions.map((c) => {
      const text = join_(c.parts) + "\n";
      writeFileSync(join(ROOT, "conditions", `${c.name}.md`), text);
      return { name: c.name, skill: c.skill, accessibility: c.accessibility, files: c.parts.map((p) => p.path), words: text.split(/\s+/).filter(Boolean).length, sha256: sha256(text) };
    }),
  };
  writeFileSync(join(ROOT, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  // What each strip removed, as unified diffs against the fetched files.
  for (const [name, from, to] of [["frontend-design", fd, fdStripped], ["ui-ux-pro-max", uupm, uupmStripped]] as const) {
    const chunks = from.map((p, i) => {
      const a = join(ROOT, "source", p.path);
      const b = join(ROOT, "diffs", ".tmp");
      writeFileSync(b, to[i].text);
      try {
        return execFileSync("diff", ["-u", "--label", p.path, "--label", `${p.path} (stripped)`, a, b], { encoding: "utf8" });
      } catch (e) {
        return (e as { stdout: string }).stdout; // diff exits 1 when files differ
      } finally {
        rmSync(b, { force: true });
      }
    });
    writeFileSync(join(ROOT, "diffs", `${name}.diff`), chunks.join(""));
  }

  for (const c of manifest.conditions) console.log(`${c.name.padEnd(30)} ${String(c.words).padStart(6)} words  ${c.accessibility}`);
}

await main();
