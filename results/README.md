# Results

The thesis batch, exported with `npm run export` on 2026-11-17: 9 experiments, 234 runs (13 conditions × 2 agents × 3 briefs × 3 repeats), 2,106 audited turns. Agents: Claude Code with Claude Opus 5.5, Codex CLI with GPT-6 Luna, at their default settings.

The rendered pages, transcripts and raw engine output (about 1.6 GB) are kept outside git and are available on request.

## `turns.csv` — one row per turn

| Column | Meaning |
|---|---|
| `experiment`, `run` | where the turn comes from |
| `agent`, `model`, `condition`, `feedback`, `brief`, `repeat` | the cell of the design |
| `ended` | how the run ended (`complete` for all 234) |
| `turn` | 1–9 |
| `violations` | distinct success criterion + element pairs that fail, across all engines and the harness rules |
| `carried`, `newOnNewElement`, `newOnExistingElement`, `fixed`, `removed` | the violation identity states against the previous turn |
| `pageMode`, `retained` | whether the turn was an edit or a rewrite, and the share of the previous page's lines kept |
| `pageChanged` | false when the agent left the page unchanged |
| `ms`, `inputTokens`, `outputTokens` | duration and token use as reported by the agent |
| `retried` | true when the turn followed a failed attempt (an error or a usage limit) and was resumed |

## `violations.csv` — one row per violation per turn

`criterion` and `element` identify the violation; `engines` lists which of `axe`, `htmlcs`, `ibm` and `semantic` reported it; `state` is `first-turn`, `unchanged`, `new-element`, `new-existing`, `fixed` or `removed`; `since` is the turn it first appeared.

A violation that stays on the page appears on every turn it stays. To count distinct violations, count rows whose state is `first-turn`, `new-element` or `new-existing` (3,598 in this batch).
