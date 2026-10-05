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

Node 24 runs `.ts` directly (type stripping), so there's no build step. That means erasable syntax only: no enums, no namespaces, and imports use `.ts` extensions. `npm run typecheck` runs `tsc`. Plain HTML/JS gallery, no framework.

## Status (2026-10-05)

Built for the spike: generation (Anthropic only), axe-core audit, and the gallery. Not built yet: HTML_CodeSniffer and IBM Equal Access engines, normalisation to criterion + element, semantic rules with fixture tests (Control 1), the 320px reflow viewport, violation identity tracking, other model providers, and the style and condition arms.

## Design

App UI design lives on a Claude Design canvas ("Still accessible? App"). The palette is in `design/palette.css`: vermilion / bluish green diverging on cool blue-grey, colour = drift since turn 1. Use these tokens for the gallery and for thesis charts so both read the same. Screen drafts, decisions so far and the next design steps: `design/canvas/README.md`.
