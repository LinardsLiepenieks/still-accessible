# still-accessible

**Does generated UI stay accessible?** A harness that measures WCAG regression in LLM-generated UI across iterative refinement.

An agent generates a page from a brief. Then it gets a fixed script of ordinary change requests, none of which mention accessibility. Every turn is rendered in real Chromium and audited, so you can see whether accessibility holds, decays or recovers as the page is refined.

Part of a bachelor's thesis at Turku University of Applied Sciences (2026).

## Setup

Node 24+.

```sh
npm install
npx playwright install chromium
cp .env.example .env   # API keys, or set them on the Models page
```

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
| `src/server/models/` | Model providers (Anthropic, OpenAI, Claude Code) |
| `src/server/audit/` | Playwright render, audit engines, the audit queue, violation identity across turns |
| `app/` | The React UI |

## Method notes

- Pages must be single self-contained HTML files. During audit, external requests are blocked and recorded. `placehold.co` images are served locally at their requested size.
- axe-core runs at 1280px with `target-size` (WCAG 2.2 SC 2.5.8) **enabled**. axe ships that rule off by default.
- 1.4.10 Reflow is checked at 320px: the page must not scroll sideways.
- Three independent engines (axe-core, HTML_CodeSniffer, IBM Equal Access) plus the harness's own semantic checks, which are validated against WCAG's examples (Control 1).
- Findings are normalised to success criterion + element. A turn's count is the number of distinct pairs across engines; best-practice rules (no criterion) and "needs review" results are kept but not counted.
- Refusal fallbacks are deliberately off, because a fallback would swap the model under test.
