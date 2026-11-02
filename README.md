# still-accessible

**Does generated UI stay accessible?** A harness that measures WCAG regression in LLM-generated UI across iterative refinement.

A coding agent (Claude Code or Codex CLI, at its default settings) builds a page from a brief. Then it gets a fixed script of ordinary change requests, none of which mention accessibility. Every turn is rendered in real Chromium and audited, so you can see whether accessibility holds, decays or recovers as the page is refined.

Part of a bachelor's thesis at Turku University of Applied Sciences (2026).

## Setup

Node 24+.

```sh
npm install
npx playwright install chromium
```

The agents run on your own subscriptions, no API keys. Install and sign in once in a terminal:

- Claude Code: `claude` (claude.ai account)
- Codex CLI: `npm i -g @openai/codex`, then `codex login` (ChatGPT account). The harness gives Codex its own home (`~/.still-accessible-agents/codex-home`) holding only a link to that sign-in, so your Codex config, plugins and memories stay out of the runs.

`npm run smoke -- --model codex-gpt-6-luna` runs one turn and one follow-up to check an agent works.

## Use

```sh
npm run dev                      # the app with the runner and audit queue, http://127.0.0.1:5173
npm run build && npm start       # the same, built, http://127.0.0.1:4310
npm test                         # unit tests, plus the audit engines in real Chromium
npm run control1                 # semantic checks against WCAG's examples → fixtures/control-1/REPORT.md
npm run control3                 # identity matcher against scripted edits → fixtures/control-3/REPORT.md
```

Create an experiment (brief, follow-ups, models, skills, engines), run it, and read each run turn by turn. Every saved page is audited in the background.

## Layout

| Path | What |
|---|---|
| `briefs/` | Hand-authored design briefs, one per file |
| `followups/` | Scripted follow-up requests, identical for every model and condition |
| `.still-accessible/experiments/<id>/` | `experiment.json`, brief and skills, and per run `run.json`, `transcript.json`, `turn-N.html` `audit/<engine>@<version>+<config>/turn-N.json`, page snapshots in `dom/` and turn-to-turn comparisons in `identity/` |
| `src/server/runner/` | Queued experiments → runs → turns |
| `src/server/agents/` | The agent CLIs (Claude Code, Codex), their models, retries |
| `~/.still-accessible-agents/runs/<experiment>/<run>/` | Each run's workspace, where the agent keeps `index.html`. Outside the repo on purpose. |
| `src/server/audit/` | Playwright render, audit engines, the audit queue, violation identity across turns |
| `app/` | The React UI |

## Method notes

- Each run gets a workspace folder and one agent session. Turn 1's message ends with one output rule: a single `index.html` with inline CSS and JS, nothing loaded from the network. After every turn the harness copies `index.html` to `turn-N.html`. The agent's shell runs in its CLI's sandbox with the network off.
- Pages must be single self-contained HTML files. During audit, external requests are blocked and recorded. `placehold.co` images are served locally at their requested size.
- axe-core runs at 1280px with `target-size` (WCAG 2.2 SC 2.5.8) **enabled**. axe ships that rule off by default.
- 1.4.10 Reflow is checked at 320px: the page must not scroll sideways.
- Three independent engines (axe-core, HTML_CodeSniffer, IBM Equal Access) plus the harness's own semantic checks, which are validated against WCAG's examples (Control 1).
- Findings are normalised to success criterion + element. A turn's count is the number of distinct pairs across engines; best-practice rules (no criterion) and "needs review" results are kept but not counted.
- Refusal and model fallbacks are deliberately off, because a fallback would swap the model under test.
