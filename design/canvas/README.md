# App design drafts (Claude Design canvas)

Snapshot of the canvas **"Still accessible? App"**, saved 2026-10-05:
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

**New experiment screen**
- One brief per experiment. Its follow-ups are written for it. Another brief means duplicating the experiment.
- The brief is a text box with Upload document (.md/.txt fills the box). The source and version hash are shown.
- Models are added via a dropdown (key status, local models marked exploration only).
- Skills are added by writing them or adding a file. Baseline (no skills) is always included. Each skill is one condition.
- Follow-ups have one field per turn, and a new field appears as you write, up to turn 9.
- Turns (9) and repeats (3) are fixed by the thesis method, not editable.
- Audit is a fixed list: axe-core with target-size, HTML_CodeSniffer, IBM Equal Access, the semantic checks, and Chromium at 1280/320. No Lighthouse.
- Pre-flight blocks Start when: a model or the brief is missing, fewer than 8 follow-ups are written, the brief or a follow-up mentions accessibility, an API key is missing, or the estimate is over the cap. Local models give a warning only.
- Factors lock on Start. Duplicate the experiment to change them.

## Next time

1. Open state of an experiment: one line per model × condition, then each run turn by turn.
2. Run / turn detail: rendered page next to its violations, carried vs new.
3. "Duplicate with another brief" action.
4. Group experiments by question (RQ) on the experiments screen, with a median across briefs.
5. Bring New experiment back into the sidebar layout of the experiments screen, if the two should match exactly.

Open questions: can skills be combined into one condition (style + a11y)? Report all 9 turns or only 1/3/5/9 (the harness audits every turn either way)?
