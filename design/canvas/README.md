# App design drafts (Claude Design canvas)

Snapshot of the canvas **"Still accessible? App"**, last saved 2026-10-05 (canvas version 88):
https://claude.ai/artifact/S1FMJ8sqPtGBbcnajo6NBs (private)

The `.dc.html` files are Claude Design artboards. They render only inside the
canvas, so this folder is a backup and a reference for building the real app,
not something to open in a browser. Mock data throughout.

| File | Screen |
|---|---|
| `App.dc.html` | Experiments, closed state |
| `NewExperiment.dc.html` | New experiment |
| `BriefOptions.dc.html` | Open: six options for decluttering the brief field |
| `canvas.json` | Canvas layout |

Colours: `../palette.css`.

## Decisions so far

**Vocabulary.** Experiment → run → turn. "Iteration" is not used: it could mean a turn or a repeat.

**Experiments screen (closed state)**
- Left column holds the experiment names and lines up row for row with the main panel.
- One line per condition. Columns t1–t9, Net, Runs (n).
- The cell number is the change from the turn before (`+1`, `−1`, `=`). The cell colour is the drift since turn 1. Turn 1 shows the starting median.
- Medians use finished runs only, so every column covers the same runs.
- The running experiment shows a progress bar and a "Now: run · model · condition · turn · phase" line.
- Legend: `VIOLATIONS | less [swatches] more`, at the bottom of the header, with less/more in the better/worse text colours.

**Colour.** Okabe–Ito vermilion / bluish green diverging scale on a cool blue-grey page. Both arms are lightness-matched in OKLCH and checked for colour-blind separation. Worse and better are text accents only. Earlier rejected: Gerstner pink/orange (hue jumps), indigo, ink, ochre, blue-only ramps, red/blue (blue read as a link and clashed with the warm page).

**New experiment screen** (reworked in the second session)

The app is a general harness, not thesis-only: no RQ tags, no thesis-specific wording in the UI.

- **Title.** The experiment name is the page title: 44px, editable, 2px ink underline, small "TITLE" label above. No Identity section, no description, no RQ dropdown.
- **Corners.** Sharp for choices (segmented controls, buttons), soft or no box for places you write. Fields are mostly plain text on a 1px muted underline that grows with the text; the underline turns red on focus.
- **Relative reasoning** is the first section: Lowest / Default / Highest. Each model runs at that *position on its own scale*, because effort names aren't comparable across providers (or even across versions: Sonnet 5.5's levels are recalibrated). The thesis uses Lowest. Harness should record thinking tokens per turn.
- **Models.** One column, round green checks, "Select all / Clear all" text toggle beside the heading (`MODELS · 2 of 4 selected · Select all`). Each line: name · provider | reasoning value sent to the API (grey chip) | masked API key. Models without a key are not shown; "Add model" (grey text, no box) will handle keys and local-model detection later.
- **Brief.** Folder-style tab on top (`<title-slug>.md`, or the uploaded file name), then an underline field. Below the line: "Upload file" (left) and word count (right). Version hash dropped. Still feels cluttered: see `BriefOptions.dc.html` (recommendation B: upload icon inside the tab, count below).
- **Skills.** No baseline row, no description. An experiment with no skills *is* the baseline (one plain condition).
- **Follow-ups.** Heading line carries `FOLLOW-UPS · Repeats 3 ⌃⌄` (number, no underline, chevrons beside). Turns are open-ended: one empty field always waits; labels in Archivo, first field is "Turn 2" because turn 1 is the brief (keeps thesis numbering 1/3/5/9).
- **Audit.** Cards (icon tile, name, one-line description) for axe-core, HTML_CodeSniffer, IBM Equal Access, semantic checks, with a minus to remove; removed cards go dashed/faded with a plus. Chromium rendering isn't listed: it always happens.
- **Save and run** (last section): `Parallel runs 3 ⌃⌄`, then "Save draft" (text) and "Run experiment" (solid, disabled while pre-flight fails). Budget/spending cap removed.
- **Programme panel** keeps runs, generations, cost/time estimates and pre-flight. Pre-flight: name, model, brief, ≥1 follow-up, no accessibility mention in brief/follow-ups, ≥1 engine.

## Next time

1. Pick a brief option (A–E in `BriefOptions.dc.html`), apply it, delete that board.
2. Bring the Experiments screen in line with the new look (40px top padding, underline fields, no thesis wording in sample names).
3. Open state of an experiment: one line per model × condition, then each run turn by turn.
4. Run / turn detail: rendered page next to its violations, carried vs new.
5. "Duplicate with another brief" action; grouping by shared setup (same models + skills) instead of RQ tags.
6. Thinking settings per model (chevron on the model line) if the general tool needs overrides.
7. Harness code: default effort to each model's lowest setting (currently `medium`), record thinking tokens per turn, make turns/repeats configurable.

Open questions: can skills be combined into one condition (style + a11y)? Report all 9 turns or only 1/3/5/9 (the harness audits every turn either way)?
