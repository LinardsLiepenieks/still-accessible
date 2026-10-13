# App design drafts (Claude Design canvas)

Snapshot of the canvas **"Still accessible? App"**, last saved 2026-10-13 (canvas version 292):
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

**Look ("Lab instrument", canvas v251+).** Warm paper `#f6f5f1`, sidebar `#efede7`, ink `#1b1d20`, muted `#5c5f63`, rules `#d8d5cc`. IBM Plex Serif 500 for headings and the brand ("Still accessible" + a muted "?", 22px), Plex Sans for body, Plex Mono 11px uppercase for labels and numbers. Buttons are 1px ink outlines with 4px corners; the current page's button gets a `#e6e4dd` fill. Thin connecting lines and the selection outline are `#b9b5aa`.

**One sidebar everywhere.** The 300px sidebar is identical on the dashboard and the Turn view, same paddings and sizes; only the main column changes. Top to bottom: brand, New experiment, an EXPERIMENT label row, then each experiment (48px ring glyph, name, run count with a pulsing dot while running or a green **● Done** until first opened) followed by its **run tree**, then "Models and API keys" at the bottom.

**Run tree: condition → model → run, three levels.** Conditions are flat (audit tools × skill): "No audit tools, no skill", "No audit tools, accessibility skill", "With audit tools, no skill", "With audit tools, accessibility skill". Each level has a chevron and steps down in row height and type size (rows 40/36/28 px, type 14/14/12); runs are grey. Runs are listed individually because a median hides outliers (the mock plants one in the baseline, Opus, Run 2).

**Experiments screen**
- The tree labels live in the sidebar and line up row for row with the cells in the main panel; the table has no label column. Columns t1–t9, Net, Runs (n).
- The experiment's own row carries the median over all its runs (replaces the old "All runs" row). Single-condition experiments leave it empty so the same line isn't shown twice.
- Cell number = change from the turn before (`+1`, `−1`, `=`); colour = drift since turn 1. Turn 1 shows the starting median. Medians use finished runs only.
- Header: "Experiments" h1 (Plex Serif 34px) with the colour key on the same line, right-aligned: "Fewer ■■■■■■■■■ More violations".
- The running experiment shows a progress bar under its rows and "42 / 48 runs · Now: run · model · condition · turn · phase". Drafts show the formula and "Start experiment". No cost anywhere.

**Turn view** (`TurnA.dc.html`)
- Same sidebar; the current experiment's tree opens to the run on screen, which gets a grey row. Clicking a run selects it (the mock changes only the title).
- Main column: "← Experiments", then the title as the full path: `Tallyboard landing page · No audit, no skill · Opus 5.5 · Run 2` (Plex Serif 30px, separators `#b9b5aa`). 28px back link → title, 44px title → timeline.
- **Timeline:** nine cells edge to edge, 1px rule borders, no gaps, each reading `T3 (=)` in the drift colours. Bare ← → arrows step the window. 44px title → timeline.
- **Selection is a two-turn window** (like a D3 brush): the two cells are taller (40px) and share one 1px `#b9b5aa` outline with a 1px seam drawn on the outline (not a cell border, whose transparent neighbours cut its ends at an angle) and a light lift: `0 1px 2px rgba(18,22,29,.06), 0 6px 14px -6px rgba(18,22,29,.14)`. Clicking outside the window slides it there. Unselected cells sit at 75% opacity.
- **Link to the pages: colour bands, no funnel.** Each page carries a 32px band in its turn's cell colour reading `T3 (=) … 3 violations`, outlined like the page. The colour and label tie page to cell; nothing is drawn between them. Bands follow the selection.
- **Pages:** two separate renders, 24px apart and 24px below the timeline, full 1px `#b9b5aa` borders, square corners, the same light shadow on both (`0 1px 2px rgba(18,22,29,.05), 0 6px 18px -6px rgba(18,22,29,.09)`). Scale 0.4109.
- Under each page: "TURN 3 PROMPT", a sum `3 + 2 − 1 = 4 violations` (+ red, − green, zeros grey), and the prompt.
- **Violations table:** pin number, status, criterion, issue, element, then four engine columns under "Detected by". A grey dot = that engine caught it, a hollow ring on resolved rows, blank when missed. Order: new (highest number first), then resolved, then carried.
- Rejected along the way: titles above the pages, single connector lines, two separate funnels, gradients in the funnel, the measured zoom funnel into joined pages (pages want a gap; a funnel into two separated pages strains), focus+context timeline (pages too narrow), dropdowns under the title, dropdowns in the sidebar (replaced by the tree). Other options tried on a versions board: small multiples, sparkline + per-page locators, a vertical timeline in the gutter.

**Colour.** Okabe–Ito vermilion / bluish green diverging scale (worse `#fde1d5 #f9b59b #bb4c22 #872d08`, better `#d5ecdf #9bd0b4 #13875a #035a3a`, steps at 1/3/5/7), neutral `#e6e4dd`. Both arms are lightness-matched in OKLCH and checked for colour-blind separation. Worse and better are text accents only. Earlier rejected: Gerstner pink/orange (hue jumps), indigo, ink, ochre, blue-only ramps, red/blue (blue read as a link and clashed with the warm page).

**New experiment screen** (reworked in the second session)

The app is a general harness, not thesis-only: no RQ tags, no thesis-specific wording in the UI.

- **Title.** "← Experiments" back link above (as in the Turn view, 28px gap), then the experiment name as the page title: 44px, editable, 2px ink underline. No visible label: the placeholder reads "Title" and the input is named "Title" for screen readers (canvas v291). No Identity section, no description, no RQ dropdown.
- **Section titles.** 12px uppercase, bold, tight letter-spacing, ink. Heading rows follow one pattern: `TITLE · extra · action`, where the extras are grey (#666f79, 4.9:1).
- **Fields.** Off-white fill (#fefefd), 6px corners, 1px rule-grey outline, the same outline as the skill rows and audit cards. Grey 1.5px ring on focus; 2px orange ring when a follow-up mentions accessibility. Text in the brief lines up with the section titles (the box hangs 14px into the margin). Fields grow with their text (`field-sizing: content`).
- **Relative reasoning** is the first section: Lowest / Default / Highest. Each model runs at that *position on its own scale*, because effort names aren't comparable across providers (or even across versions: Sonnet 5.5's levels are recalibrated). The thesis uses Lowest. Harness should record thinking tokens per turn.
- **Models.** `MODELS · 2 of 4 · Select all`. One line per model: round green check · name · provider | reasoning value sent to the API (grey chip) | masked API key. Models without a key are not shown; "Add model" (grey text) will handle keys and local-model detection later.
- **Brief.** `BRIEF · Upload file`, or `BRIEF · landing.md ×` once a file is uploaded (× clears it). No tab, no version hash. Word count right-aligned under the field.
- **Skills.** Rows laid out like the audit cards: a minus at the front removes the skill, then name and word count (no star, no trailing ×; canvas v292). No baseline row, no description. An experiment with no skills *is* the baseline (one plain condition).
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

1. Turn view: the violation count shows twice per page (band and the prompt sum); probably drop it from the band.
2. New experiment screen: give it the shared sidebar (run trees under each experiment) so all three screens match.
3. Turn view: wire run selection to the timeline, pages and table; a home for 1.4.10 reflow findings; decide whether a far-apart turn comparison is needed (the window only does neighbours).
4. Harness code: default effort to each model's lowest setting (currently `medium`), record thinking tokens per turn, make turns/repeats configurable.
5. Run the spike.

Open questions: one tooled variant with all selected audits (current) or one per audit? Can skills be combined into one condition (style + a11y)? Report all 9 turns or only 1/3/5/9?
