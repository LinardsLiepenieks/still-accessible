# still-accessible — AI context

The harness for the bachelor's thesis *Does generated UI stay accessible?* The thesis itself, its research questions and its methodological commitments live in `~/Documents/thesis/Thesis/CLAUDE.md`. Read that file for the why. This file covers the code.

This folder is deliberately **outside** the Google Drive mirror. Never move it into `Thesis/` or symlink it there.

## Commitments the code must keep

- **Follow-ups never mention accessibility.** Not in `followups/`, and not in any condition other than the instructed one. One mention contaminates the run. The exceptions are the two feedback settings (`setup.feedback`): self-review asks Guriţă & Vatavu's accessibility question after each turn, and the audit tool returns axe's findings. There, the feedback is the variable.
- **Agents at their default settings.** Each model runs inside its vendor's coding-agent CLI (Claude Code, Codex CLI) with the CLI's own system prompt, tools and bundled skills. The harness sets only: the model, a workspace folder per run, file edits allowed, shell in the CLI's sandbox with the network off, web tools off, and isolation from the user's own config (`--setting-sources ""` for Claude Code; a separate `CODEX_HOME` holding only a link to the sign-in for Codex). Don't add a system prompt, effort flag or tool list: that stops being "as shipped". What each CLI loaded is recorded per run as `agentInit`.
- **Workspaces live outside this repo** (`~/.still-accessible-agents/runs/<experiment>/<run>/`, `SA_WORK_DIR` to override). Inside it, the CLIs would walk up into this repo's CLAUDE.md. Never inside the Drive mirror either.
- **Skills and Guriţă & Vatavu's requirements go in turn 1's message, before the brief** (`runner.ts`, `firstMessage`), followed by the output rule (`runner/output-rule.ts`: one `index.html`, inline CSS/JS, nothing from the network). Follow-ups go verbatim. Condition files are built by `skills/build.ts` from pinned commits.
- **Briefs are hand-authored**, not model-generated.
- **No LLM judges.** Audits are deterministic engines plus rule-based checks, each mapped to a WCAG success criterion by number.
- **Fixed model, the CLI's default effort**, both recorded per run with the CLI versions (`harness.cli`, `agentInit`). Pin the CLI versions for a batch of runs; an auto-update mid-batch changes the agent.
- **No refusal or model fallbacks.** A fallback swaps the model under test.
- **One session per run.** Every follow-up resumes the session the last confirmed turn ended on (Claude Code `--resume … --fork-session`; Codex `exec resume`). Before every attempt the workspace's `index.html` is put back as the last confirmed turn left it.
- **Render in real Chromium (Playwright), never jsdom.** jsdom has no layout, so geometric criteria (2.5.8, 1.4.10) silently pass.
- **Never silently drop a page.** Failed generations, blocked external requests and page errors are recorded as data.
- **Track violation identity, not just counts.** Each turn's violations are compared with the turn before's by matched element (`identity.ts`); Control 3 (`npm run control3`) scores the matcher on scripted edits of real pages.

## Stack

A local web app: a Node server on 127.0.0.1 does the work (files, Playwright, the agent CLIs), the browser is only the UI. Not hosted, no database, no Docker.

- **Server and harness** (`src/`): Node 24 runs `.ts` directly (type stripping), so no build step. Erasable syntax only: no enums, no namespaces, imports use `.ts` extensions.
- **UI** (`app/`): React + Vite + TypeScript, built to `app/dist`, which the server serves. `npm run dev` runs Vite with the API mounted in it.
- **Shared types** in `src/shared/`, imported by both sides with `import type`.
- **Data** lives in the git-ignored `.still-accessible/`: one folder per experiment holding a self-describing `experiment.json` (setup + status + runs) and the files it points to (`brief.md`, `skills/*.md`). The server is the only writer; writes are atomic (temp file + rename).
- **No API keys.** The agents run on the user's subscriptions: sign in once in a terminal (`claude`, `codex login`). `ANTHROPIC_API_KEY`/`OPENAI_API_KEY` are stripped from the CLIs' environment so a stray key is never billed.
- `npm run typecheck` checks both sides. `npm test` runs `node --test`.

### UI components: one folder each, always in Storybook

Every UI component lives in its own folder, never inline in a page:

```
app/src/components/Sidebar/
  Sidebar.tsx           ← the component (named export)
  Sidebar.css           ← its styles, classes prefixed with the component name
  Sidebar.stories.tsx   ← at least one story per visual state
```

- Pages (`app/src/pages/`) only compose components and fetch data. If a page grows markup worth reusing or showing on its own, move it into a component with a story.
- Stories use mock data, never the live API.
- Shared tokens (colours, fonts, `.cap`, `.mono`) are in `app/src/styles/tokens.css`, loaded by the app and by Storybook. Values come from the design canvas (`design/canvas/`).
- `npm run storybook` opens it on port 6006.

## Status

2026-11-02 (feedback, cost, conditions): `setup.feedback` replaces the unused "with and without audit tools" switch. It is one setting per experiment (`none` | `self-review` | `audit-tool`) and doesn't multiply runs.
- **Self-review** (`runner/feedback.ts`): after each turn's page, Guriţă & Vatavu's self-reflection question, verbatim, plus "make the improvements and reply with the complete updated document". The scripted prompt's page is saved as `turn-N-draft.html`; the reviewed page is the turn's `turn-N.html`, and that is what gets audited. The review exchange sits on the turn as `review`.
- **Audit tool** (`audit/tool.ts`, changed same day after the pilot): the *harness* runs it on every turn's draft and sends the result back with the self-review prompt's closing line (`auditPrompt`), so the two feedback rows differ only in the source. Offered as an optional tool, Sonnet called it 0 times in 18 turns. Draft/`review`/`turn-N.html` as for self-review; the audit is on the turn as `toolCalls[0]`. `audit_page({html})` renders the draft in Chromium and returns axe-core's WCAG 2.2 A/AA violations (criterion, rule, element, message; at most 40 listed). axe only, while the measurement runs all engines, so satisfying the tool isn't scoring clean.
  - Kept but unused by the runner: the Anthropic and OpenAI clients run the tool loop themselves, up to 8 requests; the last one has tools off, so the model must answer.
  - Claude Code reaches the tool through `audit/mcp.ts`, a stdio MCP server (`--mcp-config`, `--allowedTools mcp__audit__audit_page`). Verified live with Haiku: one call, result read back.
  - Calls are kept on the turn as `toolCalls`, with the HTML recorded as hash and length. A tool turn's page is the last document in the reply.
- **Skills** now go in turn 1's message before the brief, not the system prompt (`skillPlacement` on the run).
- **Cost and time:**
  - `costUsd` per exchange and turn: Claude Code's own figure, or tokens × `price` in the catalogue. Prices are unset until checked, so API runs read null.
  - `totals` on run.json: ms, tokens, USD.
- **Materials:**
  - `skills/` holds the 10 condition files and their build.
  - `briefs/02-banking.md` is Guriţă & Vatavu's brief verbatim. `briefs/03-booking.md` is the form-heavy page.
  - `followups/01–03` share one 8-step sequence of request types; see `followups/README.md`.

2026-10-15 (violation marks): the Turn view draws each counted violation on the page as a numbered square (`PageMarks`), from the boxes in the page snapshot (`TurnAudit.layout`). Red = new (dark red pin: new on an element that was there), grey = carried, and on the left page of the pair green dashed = fixed in the right one, grey dashed = gone with its element. Hover or focus shows the criterion, state, message, element and rule; a click goes to the same number in the list below (`lib/violations.ts` numbers both). With the page's height known, the frame shows the whole page and scrolls in its box, so the marks stay on their elements. Elements as big as the page (html, body) are listed only.

2026-10-15 (Control 3): `control3.ts` scores the identity matcher without hand labels. Six real generated pages (`fixtures/control-3/pages/`) get a hidden id on every element, then one of ten scripted edits modelled on what models did between turns (reformat, add/move/remove a section or card, reword, restyle, wrap, rewrite half a section, move and reword) is applied in place in Chromium; the ids give the true pairing and are stripped before matching. About ten violations are planted per pair, half on touched elements, kept, fixed, regressed or new. `npm run control3` writes `fixtures/control-3/REPORT.md`: by edit, a truth × matcher table of states, the wrong answers, and a threshold sweep (0.3–0.7) of accuracy and the carried share. First run, 300 pairs in about 30 s: 99.3 % of violation states right (98.6 % on touched elements), pairs 99.9 % precise; weakest are rewrite-section (90.9 %) and duplicate-card (95.1 %). It found one matcher fix: visible text is compared without case, since `text-transform` changes it (matcher v2). Next: fault injection into real pages.

2026-10-15 (violation identity, slice 1): the audit queue also snapshots each page (`snapshot.ts`, `dom/dom@1/turn-N.json`: every element's path, tag, sorted attributes, own and visible text, box at 1280px) and, once two consecutive turns are audited, matches their elements and compares their violations (`identity.ts`, `identity/match@1+<hash>/turn-N.json`, the hash covering matcher settings, snapshot and engine fingerprints). Matching: identical subtrees by fingerprint (XyDiff, GumTree top-down; ambiguous groups left), containers whose contents matched (GumTree bottom-up, Dice ≥ 0.5), then Similo's 14 weighted parameters with the best one-to-one pairing (Hungarian), pairs under 0.5 dropped. States in SARIF's terms: unchanged (with the turn it first appeared), new on a new element, new on an element that was there (regression), fixed, removed with its element. The Turn view tags each violation and lists what went; dashboard cells are unchanged. On the 11 real turn pairs so far 76–88 % of each page is unchanged, the rest is the requested new section, and every carried violation was followed, including ones whose path moved. Design and sources: `Thesis/VIOLATION-IDENTITY.md`. 

2026-10-15 (audit, slice 3): the semantic checks (`semantic.ts`, engine id `semantic`, with reflow): 1.1.1 alt text that isn't an alternative (F30: generic words, programming references, file names, placeholder sizes), 1.3.1 a placeholder as a field's only label, 2.4.4 generic link text (Lighthouse's English list) with no programmatic context (sentence, paragraph, list item, table cell, title; a preceding heading is only advisory, H80), and 4.1.2 a control name that's only symbols or a role word. With context, generic link text is kept as 2.4.9 (AAA, F84), not counted. Roles and names come from Chromium's accessibility tree over CDP. **Control 1**: `fixtures/control-1/fixtures.json` holds WCAG 2.2 technique and WAI tutorial examples (failing and passing, each cited, derived ones say what changed); `npm run control1` writes `fixtures/control-1/REPORT.md` with per-rule precision and recall, and `control1.test.ts` keeps it green. First run: all 29 fixtures as WCAG says. On the 17 generated pages so far the checks find nothing (descriptive alts, labelled fields, no generic links), after removing one false positive the real pages exposed. Next: fault injection into real pages, then violation identity.

2026-10-15 (audit, slice 2): three independent engines. HTML_CodeSniffer (`htmlcs.ts`, WCAG2AA standard: errors count, warnings review, notices only tallied) and IBM Equal Access (`ibm.ts`, WCAG_2_2 rule set, criteria from its own checkpoints: VIOLATION+FAIL counts, POTENTIAL/MANUAL review, RECOMMENDATION best practice) join axe, all at 1280px. Every engine names elements the same way (`element.ts`: a structural path resolved in the live page from axe's selector, IBM's node, HTMLCS's node), so the same criterion × element from several engines counts once; the engine's own reference is kept as `engineRef`. Only WCAG 2.2 A/AA criteria count (`src/shared/wcag.ts`; others are kept as `out-of-scope`). On the first pages the engines disagree in telling ways: HTMLCS flags in-page links to missing anchors (2.4.1), IBM flags unnamed SVG icons (1.1.1), axe neither. Next: the semantic checks with Control 1 fixtures.

2026-10-15 (audit, slice 1): `src/server/audit/` renders each saved page in real Chromium (`render.ts`: loaded from memory, placehold.co drawn locally, every other outside request blocked and recorded, page script errors recorded) and runs the engines the experiment selected. axe-core (`axe.ts`) at 1280px with target-size on; the harness's own checks (`semantic`, so far only `reflow.ts`: 1.4.10 at 320px). Findings are normalised to `{criterion, element, engine, rule, kind}`; a turn's count is distinct criterion × element violations across engines (best practice and "needs review" kept, not counted). The audit queue (`worker.ts`) runs in the runner's process: woken after each turn and on start-up, it audits pages missing a current audit, two at a time, and writes `runs/<run>/audit/<engine>@<version>+<config hash>/turn-N.json`; a new version or config (including the normaliser's version) audits again into a new folder, old results stay. A failed audit is saved as an error; engines the harness doesn't have yet (HTML_CodeSniffer, IBM) are saved as unavailable. Each run summary carries `audit` cells, which the dashboard and Turn view colour by drift (turn 1 = count, then change from the turn before; groups = median of finished runs; Net). `GET …/runs/:runId/audit` serves a run's audits; the Turn view lists each turn's violations (`FindingList`). The spike tools (generate, audit, serve, gallery) are gone.

2026-10-14 (dashboard runs): the Experiments screen lists each started experiment's runs as in the design, condition → model → run (`ExperimentRuns`), each row lined up with its turn cells (t1–t9, wider if an experiment has more turns). Until the audit, a cell is a neutral patch for a turn that exists, dashed for one still to come, blank past a run's end; a run's cells link to that turn in the Turn view. A running experiment shows a progress bar and what is generating now. `ExperimentSummary.runs` carries the runs. There is no separate runs page: the dashboard is the way into runs. Open branches are shared by the dashboard and the sidebar tree (`lib/branches.ts`, sessionStorage), and the Turn view's back link returns to the page you came from.

2026-10-14 (Turn view): `/experiments/:id/runs/:runId` is the canvas Turn view: sidebar run tree (`RunTree`, condition → model → run, opened to the current run), title path, turn timeline (`TurnTimeline`, two-turn window, `?turn=N` in the URL), two turns side by side (`TurnColumn`: band, the page laid out at 1280px and scaled to the column, prompt, reply parts), and "How this run was produced" (`RunMeta`). Bands and cells are neutral until the audit gives them colours and counts; both components already take them as props.

2026-10-14 (Claude Code provider, run view): `models/claude-code.ts` runs each turn as `claude -p` on the claude.ai subscription (no API key; `ANTHROPIC_API_KEY` is stripped from its environment) with our system prompt, every tool, setting source, MCP server and slash command off, in an empty folder outside the project. Each turn resumes the last confirmed turn's session with `--fork-session`, so a crashed turn leaves nothing in the history. Its models have their own ids (`claude-code-haiku-5-5`) and runs record provider `claude-code`. Each turn's reply is saved as ordered parts (`thinking` / `text` / `code`, shared `ResponsePart`); the page is cut out into `turn-N.html`. `RunRecord` and `TurnRecord` are shared types. `GET /api/experiments/:id/runs/:runId` serves a run; `/pages/<exp>/<run>/turn-N.html` serves a page with a CSP sandbox (null origin, no network but placehold.co). UI: `/experiments/:id/runs/:runId`. First real runs done through Claude Code (Haiku and Sonnet 5.5, baseline + a test skill).

2026-10-13 (runner): `src/server/runner/` runs queued experiments one at a time in queue order. Runs = models × (no-skill baseline + one per skill) × repeats, started repeat by repeat. Each model request holds a slot in its provider's lane (`lanes.ts`; a local model will get 1); the experiment's "N at a time" caps its runs in flight. After every turn: `turn-N.html`, `transcript.json`, then `run.json` (the commit point; provenance incl. SDK versions and git commit). Restart resumes from the files. Only the process holding `.still-accessible/runner.lock` runs; it also polls every 5 s. Refusal, output limit or no HTML ends a run as a result; an API error after retries marks it failed. "With audit tools" blocks Run until the tooled condition exists.

2026-10-13 (later): the model service layer is built. `src/server/models/`: `service.ts` (model id → provider, relative reasoning → that model's effort value, key read from `.env` per call, counted retries of the identical request) over one `ModelClient` interface with `anthropic.ts` (Messages API, streamed) and `openai.ts` (Responses API, `store: false`). Histories stay in each provider's own format and are appended unchanged. Requests are bare: model, the format-rules system prompt (`system-prompt.ts`) plus skill text, history, effort; Default reasoning sends no effort. The model catalogue with effort ends and output limits is in `providers.ts`. Models page checks keys (free list-models call). `npm run smoke -- --model <id> --reasoning lowest` runs one real turn. Next: the runner.

2026-10-13: the app's first slice is built: Experiments dashboard, New experiment form (Save draft, Run → queued and frozen, Delete draft), Models page writing provider keys to `.env`, all on the shared sidebar. Nothing runs yet; there's no runner.

2026-10-05:

Built for the spike: generation (Anthropic only), axe-core audit, and the gallery.

## Design

App UI design lives on a Claude Design canvas ("Still accessible? App"). The palette is in `design/palette.css`: vermilion / bluish green diverging on cool blue-grey, colour = drift since turn 1. Use these tokens for the app and for thesis charts so both read the same. Screen drafts, decisions so far and the next design steps: `design/canvas/README.md`.

2026-11-02 (agents, not APIs): the model clients (Anthropic and OpenAI APIs, Claude Code with tools off), API keys, the reasoning setting, the page splitter and the MCP audit server are gone. `src/server/agents/`: `claude-code.ts`, `codex.ts` (one turn each, JSON Lines output parsed), `catalog.ts` (4 models: Opus 5.5 and Sonnet 5.5 in Claude Code; GPT-6 Luna and GPT-5.6 Terra in Codex, the two newest a ChatGPT sign-in accepts), `service.ts` (rate limits waited out in 15-minute steps up to 24 h; other errors 3 attempts; workspace reset before each). Turn time is limited to 20 minutes. Turns record `session`, `retries`, `extraFiles` and `pageChanged`. Claude Code's cost is the rise in its session total. Codex reports no cost, and on resume reports running token totals, so the runner subtracts. Lanes: 3 turns at once per agent.
