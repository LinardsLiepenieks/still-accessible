# App design drafts (Claude Design canvas)

Snapshot of the canvas **"Still accessible? App"**, last saved 2026-10-06 (canvas version 126):
https://claude.ai/artifact/S1FMJ8sqPtGBbcnajo6NBs (private)

The `.dc.html` files are Claude Design artboards. They render only inside the
canvas, so this folder is a backup and a reference for building the real app,
not something to open in a browser. Mock data throughout.

| File | Screen |
|---|---|
| `App.dc.html` | Experiments, closed state |
| `NewExperiment.dc.html` | New experiment |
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

- **Title.** The experiment name is the page title: 44px, editable, 2px ink underline, a "TITLE" label above. No Identity section, no description, no RQ dropdown.
- **Section titles.** 12px uppercase, bold, tight letter-spacing, ink. Heading rows follow one pattern: `TITLE · extra · action`, where the extras are grey (#666f79, 4.9:1).
- **Fields.** Off-white fill (#fefefd), 6px corners, 1px rule-grey outline, the same outline as the skill rows and audit cards. Grey 1.5px ring on focus; 2px orange ring when a follow-up mentions accessibility. Text in the brief lines up with the section titles (the box hangs 14px into the margin). Fields grow with their text (`field-sizing: content`).
- **Relative reasoning** is the first section: Lowest / Default / Highest. Each model runs at that *position on its own scale*, because effort names aren't comparable across providers (or even across versions: Sonnet 5.5's levels are recalibrated). The thesis uses Lowest. Harness should record thinking tokens per turn.
- **Models.** `MODELS · 2 of 4 · Select all`. One line per model: round green check · name · provider | reasoning value sent to the API (grey chip) | masked API key. Models without a key are not shown; "Add model" (grey text) will handle keys and local-model detection later.
- **Brief.** `BRIEF · Upload file`, or `BRIEF · landing.md ×` once a file is uploaded (× clears it). No tab, no version hash. Word count right-aligned under the field.
- **Skills.** No baseline row, no description. An experiment with no skills *is* the baseline (one plain condition).
- **Follow-ups.** Turns are open-ended: one empty field always waits. Labels "Turn 2…" because turn 1 is the brief (keeps thesis numbering 1/3/5/9). Repeats moved to Save and run.
- **Audit.** Cards (icon tile, name, one-line description) for axe-core, HTML_CodeSniffer, IBM Equal Access, semantic checks, with a minus to remove; removed cards go dashed/faded with a plus. Chromium rendering isn't listed: it always happens.
- **Tooled runs (RQ3).** The selected audit engines double as tools the agent can call during generation. Every condition runs with and without them (×2), unless the box is unticked. Measurement is separate and identical for all runs. Caveat: the agent's tool is the measuring engine.
- **Save and run** (last section) is a stacked sum, flush left, each line ending with the next operator:

  ```
  2    models ×
  1    condition ×
  2    (with and without audit tools) ☑ ×
  [3]  repeats =
  ────────────────────────
  12   runs · [3] at a time
  ```

  Repeats and parallel runs are the two editable boxes. Parallel isn't a factor (it schedules runs, it doesn't add them), so it sits on the total line. Then "Save draft" (grey underlined text) and "Run experiment" (solid, disabled while pre-flight fails).
- **Removed:** the programme panel (cost and time estimates, run squares, pre-flight list) and the budget cap. Pre-flight still runs silently to disable the button: name, model, brief, ≥1 follow-up, no accessibility mention in brief/follow-ups, ≥1 engine.

**Accessibility debt in the app itself.** The field and card outline (#cbd2d9 on #f4f7fb) is about 1.4:1, under the 3:1 WCAG 1.4.11 asks for. One token (`--hair`) to fix later.

## Next time

1. Corners and fill: fields are rounded and off-white, cards and skill rows square and white. Pick one.
2. Sidebar: drop the "Skills" and "Briefs and follow-ups" links (keep "Models and API keys").
3. Bring the Experiments screen in line with the new look (no thesis wording in sample names).
4. Open state of an experiment: one line per model × condition, then each run turn by turn.
5. Run viewer: turn strip, conversation, rendered page at 1280/320, violations marked new / carried / resolved with per-engine ticks. `gallery/index.html` is its v0. Run the spike first.
6. Harness code: default effort to each model's lowest setting (currently `medium`), record thinking tokens per turn, make turns/repeats configurable.

Open questions: one tooled variant with all selected audits (current) or one per audit? Can skills be combined into one condition (style + a11y)? Report all 9 turns or only 1/3/5/9?
