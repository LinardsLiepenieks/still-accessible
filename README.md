# still-accessible

**Does generated UI stay accessible?** A harness that measures WCAG regression in LLM-generated UI across iterative refinement.

An agent generates a page from a brief. Then it gets a fixed script of ordinary change requests, none of which mention accessibility. Every turn is rendered in real Chromium and audited, so you can see whether accessibility holds, decays or recovers as the page is refined.

Part of a bachelor's thesis at Turku University of Applied Sciences (2026).

## Setup

Node 24+.

```sh
npm install
npx playwright install chromium
cp .env.example .env   # add ANTHROPIC_API_KEY
```

## Use

```sh
npm run gen -- --brief briefs/01-landing.md --turns 4   # generate turns → runs/<run>/<brief>/turn-N.html
npm run audit                                          # render + audit every unaudited turn
npm run serve                                          # gallery at http://localhost:4173
```

`gen` options: `--model` (default `claude-opus-5-5`), `--effort` (default `medium`), `--followups`, `--run`.

## Layout

| Path | What |
|---|---|
| `briefs/` | Hand-authored design briefs, one per file |
| `followups/` | Scripted follow-up requests, identical for every model and condition |
| `runs/<run>/<brief>/` | `turn-N.html`, `turn-N.audit.json`, `meta.json` (model, prompts, usage), `transcript.json` |
| `src/generate.ts` | Multi-turn generation |
| `src/audit.ts` | Playwright render + audit engines |
| `src/serve.ts` | Static server for the gallery |
| `gallery/` | Violations by turn, preview, per-turn list |

## Method notes

- Pages must be single self-contained HTML files. During audit, external requests are blocked and recorded. `placehold.co` images are served locally at their requested size.
- axe-core runs with `target-size` (WCAG 2.2 SC 2.5.8) **enabled**. axe ships that rule off by default.
- Refusal fallbacks are deliberately off, because a fallback would swap the model under test.
