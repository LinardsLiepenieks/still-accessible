# still-accessible — AI context

The harness for the bachelor's thesis *Does generated UI stay accessible?* The thesis itself, its research questions and its methodological commitments live in `~/Documents/thesis/Thesis/CLAUDE.md`. Read that file for the why. This file covers the code.

This folder is deliberately **outside** the Google Drive mirror. Never move it into `Thesis/` or symlink it there.

## Commitments the code must keep

- **Follow-ups never mention accessibility.** Not in `followups/`, and not in any condition other than the instructed one. One mention contaminates the run.
- **Briefs are hand-authored**, not model-generated.
- **No LLM judges.** Audits are deterministic engines plus rule-based checks, each mapped to a WCAG success criterion by number.
- **Fixed model and effort, recorded in `meta.json`.** Current models reject `temperature`, so don't add it.
- **No refusal fallbacks.** A fallback swaps the model under test.
- **Append-only conversation history.** Pass `message.content` back unchanged, thinking blocks included.
- **Render in real Chromium (Playwright), never jsdom.** jsdom has no layout, so geometric criteria (2.5.8, 1.4.10) silently pass.
- **Never silently drop a page.** Failed generations, blocked external requests and page errors are recorded as data.
- **Track violation identity, not just counts.** This is still to build.

## Stack

A local web app: a Node server on 127.0.0.1 does the work (files, Playwright, model APIs), the browser is only the UI. Not hosted, no database, no Docker.

- **Server and harness** (`src/`): Node 24 runs `.ts` directly (type stripping), so no build step. Erasable syntax only: no enums, no namespaces, imports use `.ts` extensions.
- **UI** (`app/`): React + Vite + TypeScript, built to `app/dist`, which the server serves. `npm run dev` runs Vite with the API mounted in it.
- **Shared types** in `src/shared/`, imported by both sides with `import type`.
- **Data** lives in the git-ignored `.still-accessible/`: one folder per experiment holding a self-describing `experiment.json` (setup + status + runs) and the files it points to (`brief.md`, `skills/*.md`). The server is the only writer; writes are atomic (temp file + rename).
- **API keys** live in `.env` under the standard names (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`). Never send a key to the browser; only a masked hint.
- `npm run typecheck` checks both sides. `npm test` runs `node --test`.

The old spike tools (`src/generate.ts`, `src/audit.ts`, `src/serve.ts`, `gallery/`) stay until the runner replaces them.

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

2026-10-13 (later): the model service layer is built. `src/server/models/`: `service.ts` (model id → provider, relative reasoning → that model's effort value, key read from `.env` per call, counted retries of the identical request) over one `ModelClient` interface with `anthropic.ts` (Messages API, streamed) and `openai.ts` (Responses API, `store: false`). Histories stay in each provider's own format and are appended unchanged. Requests are bare: model, the format-rules system prompt (`system-prompt.ts`) plus skill text, history, effort; Default reasoning sends no effort. The model catalogue with effort ends and output limits is in `providers.ts`. Models page checks keys (free list-models call). `npm run smoke -- --model <id> --reasoning lowest` runs one real turn. Next: the runner.

2026-10-13: the app's first slice is built: Experiments dashboard, New experiment form (Save draft, Run → queued and frozen, Delete draft), Models page writing provider keys to `.env`, all on the shared sidebar. Nothing runs yet; there's no runner.

2026-10-05:

Built for the spike: generation (Anthropic only), axe-core audit, and the gallery. Not built yet: HTML_CodeSniffer and IBM Equal Access engines, normalisation to criterion + element, semantic rules with fixture tests (Control 1), the 320px reflow viewport, violation identity tracking, other model providers, and the style and condition arms.

## Design

App UI design lives on a Claude Design canvas ("Still accessible? App"). The palette is in `design/palette.css`: vermilion / bluish green diverging on cool blue-grey, colour = drift since turn 1. Use these tokens for the gallery and for thesis charts so both read the same. Screen drafts, decisions so far and the next design steps: `design/canvas/README.md`.
