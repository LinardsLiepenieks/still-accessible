# Control 1: semantic checks against WCAG's examples

Generated 2026-10-15 by `npm run control1` from `fixtures/control-1/fixtures.json`. Each fixture is copied from the cited WCAG 2.2 technique or WAI tutorial example ("derived" says what was changed), rendered in Chromium, and checked. A failing example must give the expected number of findings; a passing one, none.

| Rule | Criterion | Fixtures | TP | FP | FN | Precision | Recall |
|---|---|---|---|---|---|---|---|
| alt-not-alternative | 1.1.1 | 14 | 10 | 0 | 0 | 100% | 100% |
| link-text-generic | 2.4.4 | 8 | 2 | 0 | 0 | 100% | 100% |
| link-text-generic | 2.4.9 | 1 | 1 | 0 | 0 | 100% | 100% |
| placeholder-only-label | 1.3.1 | 3 | 2 | 0 | 0 | 100% | 100% |
| name-not-meaningful | 4.1.2 | 3 | 1 | 0 | 0 | 100% | 100% |

## Fixtures

| Fixture | Rule | Expected | Found | | Source |
|---|---|---|---|---|---|
| F30-spacer | alt-not-alternative 1.1.1 | 1 | 1 | ✓ | [failures/F30#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F30#example-1) (derived: F30 lists the text; placed as the alt of an img) |
| F30-image | alt-not-alternative 1.1.1 | 1 | 1 | ✓ | [failures/F30#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F30#example-1) (derived: F30 lists the text; placed as the alt of an img) |
| F30-picture | alt-not-alternative 1.1.1 | 1 | 1 | ✓ | [failures/F30#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F30#example-1) (derived: F30 lists the text; placed as the alt of an img) |
| F30-blank | alt-not-alternative 1.1.1 | 1 | 1 | ✓ | [failures/F30#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F30#example-1) (derived: F30 lists " "; placed as the alt of an img) |
| F30-picture-1 | alt-not-alternative 1.1.1 | 1 | 1 | ✓ | [failures/F30#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F30#example-1) (derived: F30 lists the text; placed as the alt of an img) |
| F30-0001 | alt-not-alternative 1.1.1 | 1 | 1 | ✓ | [failures/F30#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F30#example-1) (derived: F30 lists the text; placed as the alt of an img) |
| F30-intro-1 | alt-not-alternative 1.1.1 | 1 | 1 | ✓ | [failures/F30#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F30#example-1) (derived: F30 lists the text; placed as the alt of an img) |
| F30-oct-jpg | alt-not-alternative 1.1.1 | 1 | 1 | ✓ | [failures/F30#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F30#example-1) (derived: F30 lists the text; placed as the alt of an img) |
| F30-chart-jpg | alt-not-alternative 1.1.1 | 1 | 1 | ✓ | [failures/F30#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F30#example-1) (derived: F30 lists the text; placed as the alt of an img) |
| F30-path | alt-not-alternative 1.1.1 | 1 | 1 | ✓ | [failures/F30#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F30#example-1) (derived: F30 lists the text; placed as the alt of an img) |
| H37-ex1 | alt-not-alternative 1.1.1 | 0 | 0 | ✓ | [html/H37#example-1](https://www.w3.org/WAI/WCAG22/Techniques/html/H37#example-1) |
| H30-ex2 | alt-not-alternative 1.1.1 | 0 | 0 | ✓ | [html/H30#example-2](https://www.w3.org/WAI/WCAG22/Techniques/html/H30#example-2) |
| H30-ex3 | alt-not-alternative 1.1.1 | 0 | 0 | ✓ | [html/H30#example-3](https://www.w3.org/WAI/WCAG22/Techniques/html/H30#example-3) |
| H30-ex5 | alt-not-alternative 1.1.1 | 0 | 0 | ✓ | [html/H30#example-5](https://www.w3.org/WAI/WCAG22/Techniques/html/H30#example-5) |
| F84-ex2 | link-text-generic 2.4.4 | 1 | 1 | ✓ | [failures/F84#example-2](https://www.w3.org/WAI/WCAG22/Techniques/failures/F84#example-2) (derived: F84 fails 2.4.9; under 2.4.4 the link's only context is the preceding heading, which WCAG 2.2 lists as advisory (H80), not sufficient) |
| F84-ex1 | link-text-generic 2.4.4 | 0 | 0 | ✓ | [failures/F84#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F84#example-1) (derived: F84 fails 2.4.9 (AAA); its enclosing sentence passes 2.4.4 (G53)) |
| F84-ex1-249 | link-text-generic 2.4.9 | 1 | 1 | ✓ | [failures/F84#example-1](https://www.w3.org/WAI/WCAG22/Techniques/failures/F84#example-1) (derived: Same markup as F84-ex1: still fails 2.4.9, which the harness keeps as out of scope) |
| G53-ex1 | link-text-generic 2.4.4 | 0 | 0 | ✓ | [general/G53#example-1](https://www.w3.org/WAI/WCAG22/Techniques/general/G53#example-1) (derived: G53 gives the sentence in prose; marked up as a paragraph) |
| G53-ex1-sentence-in-div | link-text-generic 2.4.4 | 0 | 0 | ✓ | [general/G53#example-1](https://www.w3.org/WAI/WCAG22/Techniques/general/G53#example-1) (derived: Same sentence inside a div instead of a paragraph: the enclosing sentence still gives the purpose) |
| H78-ex1 | link-text-generic 2.4.4 | 0 | 0 | ✓ | [html/H78#example-1](https://www.w3.org/WAI/WCAG22/Techniques/html/H78#example-1) |
| H80-ex3-card | link-text-generic 2.4.4 | 1 | 1 | ✓ | [html/H80#example-3](https://www.w3.org/WAI/WCAG22/Techniques/html/H80#example-3) (derived: H80 example 3's card with the 'Read more' link its script appends; H80 is advisory for 2.4.4 in WCAG 2.2, so the heading alone isn't sufficient context) |
| H77-ex1 | link-text-generic 2.4.4 | 0 | 0 | ✓ | [html/H77#example-1](https://www.w3.org/WAI/WCAG22/Techniques/html/H77#example-1) |
| H30-ex1 | link-text-generic 2.4.4 | 0 | 0 | ✓ | [html/H30#example-1](https://www.w3.org/WAI/WCAG22/Techniques/html/H30#example-1) |
| WAI-forms-placeholder-labelled | placeholder-only-label 1.3.1 | 0 | 0 | ✓ | [tutorials/forms/instructions/#placeholder-text](https://www.w3.org/WAI/tutorials/forms/instructions/#placeholder-text) |
| WAI-forms-placeholder-only | placeholder-only-label 1.3.1 | 2 | 2 | ✓ | [tutorials/forms/instructions/#placeholder-text](https://www.w3.org/WAI/tutorials/forms/instructions/#placeholder-text) (derived: The tutorial's example with the label elements removed: 'placeholder text is not a replacement for labels') |
| H44-ex1 | placeholder-only-label 1.3.1 | 0 | 0 | ✓ | [html/H44#example-1](https://www.w3.org/WAI/WCAG22/Techniques/html/H44#example-1) |
| ARIA14-ex1 | name-not-meaningful 4.1.2 | 0 | 0 | ✓ | [aria/ARIA14#example-1](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA14#example-1) (derived: The dialog is open so its button is rendered) |
| ARIA14-ex1-no-label | name-not-meaningful 4.1.2 | 1 | 1 | ✓ | [aria/ARIA14#example-1](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA14#example-1) (derived: ARIA14 example 1 without the aria-label it uses to fix the name: the button's name is just the symbol) |
| H44-ex3-submit | name-not-meaningful 4.1.2 | 0 | 0 | ✓ | [html/H44#example-3](https://www.w3.org/WAI/WCAG22/Techniques/html/H44#example-3) (derived: The example's submit button on its own) |

Caveat: the corpus is small and comes from the examples WCAG publishes, so it shows the checks do what WCAG's examples say, not how often they're right on generated pages. That needs fault injection into real pages.
