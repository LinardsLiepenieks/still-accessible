# Control 3: the identity matcher against known edits

Generated 2026-11-19 by `npm run control3`. 6 real generated pages (`fixtures/control-3/pages/`) × 10 edits × 5 seeds = 300 page pairs. Each page is opened in Chromium, every element gets a hidden id, the edit is applied in place, and the ids give the true pairing; they're removed before the matcher sees the page. About ten violations are planted before the edit; after it, each one on a surviving element is kept (70%) or fixed, and a few are planted on surviving elements (regressions) and on new elements. The matcher's states are scored against the states the true pairing implies. Half the planted violations sit on elements the edit touched (no partner, or a partner whose path, attributes or text changed), since untouched elements are the easy case; they're scored separately.

Matcher `2`, threshold 0.5.

## Overall

| | Correct | Of | Share |
|---|---|---|---|
| Violation states | 5533 | 5570 | 99.3% |
| … on elements the edit touched | 2690 | 2727 | 98.6% |
| Element pairs found that are right (precision) | 52027 | 52073 | 99.9% |
| True element pairs found (recall) | 52027 | 52108 | 99.8% |

## By edit

| Edit | What changes | Violation states right | … on touched elements | Pair precision | Pair recall |
|---|---|---|---|---|---|
| reformat | comments and whitespace added throughout; nothing else changes | 100.0% (571/571) | n/a (0/0) | 100.0% | 100.0% |
| add-section | a new section with a heading, text and three cards, inserted between two sections | 100.0% (662/662) | 100.0% (350/350) | 100.0% | 100.0% |
| move-section | one section moved to another place on the page | 100.0% (567/567) | 100.0% (446/446) | 100.0% | 100.0% |
| reword | the text of one to three links, buttons or headings rewritten | 100.0% (545/545) | 100.0% (284/284) | 100.0% | 100.0% |
| restyle | class names changed on two to four elements | 100.0% (506/506) | 100.0% (203/203) | 100.0% | 100.0% |
| remove | one card, list item or link removed | 100.0% (437/437) | 100.0% (129/129) | 100.0% | 100.0% |
| duplicate-card | a card or list item copied (a fourth plan, another testimonial) | 98.7% (618/626) | 95.1% (156/164) | 100.0% | 100.0% |
| wrap | a section's contents wrapped in an extra container | 100.0% (559/559) | 100.0% (386/386) | 100.0% | 100.0% |
| rewrite-section | about half the texts and classes in one section changed | 94.5% (501/530) | 90.9% (290/319) | 99.7% | 99.0% |
| move-and-reword | a section moved and some of its texts rewritten | 100.0% (567/567) | 100.0% (446/446) | 99.5% | 99.4% |

## Violation states: truth (rows) against the matcher (columns)

| Truth \ matcher | unchanged | new-existing | new-element | carried | fixed | removed | missing |
|---|---|---|---|---|---|---|---|
| **unchanged** (2102) | 2086 | 4 | 12 | · | · | · | · |
| **new-existing** (502) | · | 500 | 2 | · | · | · | · |
| **new-element** (162) | 2 | 2 | 158 | · | · | · | · |
| **carried** (2102) | · | · | · | 2088 | 5 | 9 | · |
| **fixed** (594) | · | · | · | · | 593 | 1 | · |
| **removed** (108) | · | · | · | · | · | 108 | · |

Before-side states are carried, fixed or removed; after-side states are unchanged (carried), new-existing (a regression) or new-element.

## Sensitivity to the similarity threshold

RQ1 reports the share of a turn's violations that were carried from the turn before. If that share barely moves across thresholds, the finding doesn't hinge on this setting.

| Threshold | Violation states right | … on touched elements | Pair precision | Pair recall | Carried share: matcher | Carried share: truth |
|---|---|---|---|---|---|---|
| 0.3 | 99.7% | 99.4% | 99.9% | 99.9% | 75.8% | 76.0% |
| 0.4 | 99.7% | 99.4% | 99.9% | 99.9% | 75.8% | 76.0% |
| 0.5 (used) | 99.3% | 98.6% | 99.9% | 99.8% | 75.5% | 76.0% |
| 0.6 | 97.4% | 94.7% | 99.9% | 99.5% | 73.9% | 76.0% |
| 0.7 | 94.5% | 88.7% | 100.0% | 99.0% | 71.4% | 76.0% |

## Wrong answers

- rewrite-section on haiku-baseline-t3 (seed 4): unchanged read as new-existing
- rewrite-section on haiku-baseline-t3 (seed 4): carried read as fixed
- duplicate-card on haiku-skill-t3 (seed 5): unchanged read as new-element
- duplicate-card on haiku-skill-t3 (seed 5): unchanged read as new-element
- duplicate-card on haiku-skill-t3 (seed 5): unchanged read as new-element
- duplicate-card on haiku-skill-t3 (seed 5): new-element read as unchanged
- duplicate-card on haiku-skill-t3 (seed 5): new-element read as unchanged
- duplicate-card on haiku-skill-t3 (seed 5): carried read as fixed
- rewrite-section on haiku-skill-t3 (seed 1): unchanged read as new-element
- rewrite-section on haiku-skill-t3 (seed 1): carried read as removed
- rewrite-section on haiku-skill-t3 (seed 2): unchanged read as new-element
- rewrite-section on haiku-skill-t3 (seed 2): carried read as removed
- rewrite-section on haiku-skill-t3 (seed 3): fixed read as removed
- rewrite-section on haiku-smoke-t1 (seed 4): unchanged read as new-element
- rewrite-section on haiku-smoke-t1 (seed 4): carried read as removed
- rewrite-section on haiku-smoke-t1 (seed 5): unchanged read as new-element
- rewrite-section on haiku-smoke-t1 (seed 5): unchanged read as new-element
- rewrite-section on haiku-smoke-t1 (seed 5): new-existing read as new-element
- rewrite-section on haiku-smoke-t1 (seed 5): carried read as removed
- rewrite-section on haiku-smoke-t1 (seed 5): carried read as removed
- rewrite-section on sonnet-baseline-t1 (seed 1): unchanged read as new-existing
- rewrite-section on sonnet-baseline-t1 (seed 1): carried read as fixed
- rewrite-section on sonnet-baseline-t1 (seed 5): unchanged read as new-existing
- rewrite-section on sonnet-baseline-t1 (seed 5): unchanged read as new-existing
- rewrite-section on sonnet-baseline-t1 (seed 5): carried read as fixed
- rewrite-section on sonnet-baseline-t1 (seed 5): carried read as fixed
- duplicate-card on sonnet-skill-t3 (seed 4): new-element read as new-existing
- duplicate-card on sonnet-skill-t3 (seed 4): new-element read as new-existing
- rewrite-section on sonnet-skill-t3 (seed 1): unchanged read as new-element
- rewrite-section on sonnet-skill-t3 (seed 1): unchanged read as new-element
- rewrite-section on sonnet-skill-t3 (seed 1): new-existing read as new-element
- rewrite-section on sonnet-skill-t3 (seed 1): carried read as removed
- rewrite-section on sonnet-skill-t3 (seed 1): carried read as removed
- rewrite-section on sonnet-skill-t3 (seed 3): unchanged read as new-element
- rewrite-section on sonnet-skill-t3 (seed 3): unchanged read as new-element
- rewrite-section on sonnet-skill-t3 (seed 3): carried read as removed
- rewrite-section on sonnet-skill-t3 (seed 3): carried read as removed

Caveat: the edits are scripted. They follow what models did between turns in the first real runs, but a model can rewrite a page in ways no script anticipates; a whole section regenerated with new markup and the same meaning is the hard case, and here it's only approximated by rewrite-section.
