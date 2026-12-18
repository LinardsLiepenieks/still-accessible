# Results

Two batches with the same design, briefs, conditions, follow-ups and audit settings (13 conditions × 2 agents × 3 briefs × 3 repeats = 234 runs and 2106 audited turns each). Together they form a 2 × 2: two vendors, each at two tiers of its model line-up. All agents ran at their default settings.

| Folder | Exported | Claude Code | Codex CLI | Distinct violations |
|---|---|---|---|---|
| `2026-11-17/` | 2026-11-17 | Claude Opus 5.5 | GPT-6 Luna | 3598 |
| `2026-12-18/` | 2026-12-18 | Claude Haiku 5.5 | GPT-6.2 Sol | 1495 |

The first batch paired Anthropic's largest model with OpenAI's smallest. The second adds the other two corners: Haiku (Anthropic's small tier, paired with Luna) and Sol (OpenAI's top tier available on a ChatGPT sign-in, paired with Opus). CLI versions were the same in both batches: Claude Code 2.1.292 and codex-cli 0.166.0.

The rendered pages, transcripts and raw engine output (about 1.6 GB per batch) are kept outside git and are available on request.

Both folders hold the same two files.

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

A violation that stays on the page appears on every turn it stays. To count distinct violations, count rows whose state is `first-turn`, `new-element` or `new-existing` (see the table above).
