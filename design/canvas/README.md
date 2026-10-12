# App design drafts (Claude Design canvas)

Snapshot of the canvas **"Still accessible? App"**, last saved 2026-10-12 (canvas version 250):
https://claude.ai/artifact/S1FMJ8sqPtGBbcnajo6NBs (private)

The `.dc.html` files are Claude Design artboards. They render only inside the
canvas, so this folder is a backup and a reference for building the real app,
not something to open in a browser. Mock data throughout.

| File | Screen |
|---|---|
| `App.dc.html` | Experiments (dashboard) |
| `NewExperiment.dc.html` | New experiment |
| `TurnA.dc.html` | Turn view: two turns of one run side by side |
| `Checkbox.dc.html` | Checkbox components (square, pixel-animated circle) |
| `canvas.json` | Canvas layout |

Colours: `../palette.css`.

## Decisions so far

**Vocabulary.** Experiment → run → turn. "Iteration" is not used: it could mean a turn or a repeat.

**Experiments screen**
- Left column holds the experiment names and lines up row for row with the main panel. Under the name: the run count ("36 runs", "42 of 48 runs" with a pulsing dot while running). No cost.
- A finished experiment shows a green **● Done** before the run count until it is first opened (stored per experiment; in the mock, browser storage).
- Columns t1–t9, Net, Runs (n). The cell number is the change from the turn before (`+1`, `−1`, `=`); the colour is the drift since turn 1. Turn 1 shows the starting median. Medians use finished runs only.
- **Drill-down, no experiment-level open state.** Rows, top to bottom:
  `All runs` (grand median, answers "does it drift at all?") → `No audit tools` / `With audit tools` (open by default; each is the average over both skill settings, i.e. the main effect of tools) → `No skill` / `Accessibility skill` → model → `Run 1 of 3`… Each level has its own chevron, steps down slightly in row height and type size; runs are grey. Runs are shown individually because a median hides outliers.
- "No audit tools › No skill" is the true baseline. "All runs" is not a baseline: interventions pull it toward flat.
- An experiment with a single condition shows one line ("No audit tools, no skill") that opens straight into models.
- Every label (experiment, group, skill, model, run) links to the Turn view, which always shows one run; clicking pre-fills its dropdowns (not wired in the mock).
- The running experiment shows a progress bar and a "Now: run · model · condition · turn · phase" line. Drafts show the formula and "Start experiment", centred on the sidebar glyph.

**Turn view** (`TurnA.dc.html`)
- Header: "← Experiments", the brief name as h1, then three dropdowns (model, condition, run). Spacing 28px title → dropdowns, 64px → timeline.
- **Timeline:** nine cells edge to edge, separated by 1px rule-grey borders, no gaps. Each cell reads `T3 (=)`: the turn and the change from the turn before, in the dashboard's drift colours. Bare ← → arrows step the window.
- **Selection is a two-turn window** (like a D3 brush): one #b3bbc3 outline around both cells, with the seam between them in the same grey. Clicking a cell outside the window slides it there. Unselected cells and arrows sit at 75% opacity (the timeline recedes).
- **Zoom funnel:** from the window's outer corners to the outer corners of the two pages, one seam line from the cell boundary to the page boundary, each half washed in its cell's colour at 55%. Corners are *measured* from the layout (`getBoundingClientRect`), not predicted: `innerWidth` includes the scrollbar and put every corner off. 64px drop. Everything is 1px #b3bbc3: cell outline, funnel, page borders.
- **Pages:** the two renders sit edge to edge as one sheet, square corners, no top border (the funnel is the top), a soft shadow on the outer sides only (lifted page).
- Under each page: "TURN 3 PROMPT", a sum `3 + 2 − 1 = 4 violations` (+ red, − green, zeros grey), and the prompt.
- **Violations table:** pin number, status, criterion, issue, element, then four engine columns under a "Detected by" label. A grey dot means that engine caught it, a hollow ring on resolved rows, blank when missed. Order: new (highest number first), then resolved, then carried.
- Rejected along the way: titles above the pages, single connector lines, two separate funnels (they fan apart out of a 6px gap and strain at shallow angles), gradients in the funnel.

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

1. Corners and fill: the Turn view went fully square; fields are still rounded and off-white. Probably make everything square.
2. Restyle the Experiments screen to match the Turn view (thick ink borders and black buttons are the old look). Rename its board from "closed state".
3. Turn view: wire the dashboard links to pre-fill model / condition / run; give the table a home for 1.4.10 reflow findings; decide whether a far-apart turn comparison is needed (the window only does neighbours).
4. Harness code: default effort to each model's lowest setting (currently `medium`), record thinking tokens per turn, make turns/repeats configurable.
5. Run the spike.

Open questions: one tooled variant with all selected audits (current) or one per audit? Can skills be combined into one condition (style + a11y)? Report all 9 turns or only 1/3/5/9?
