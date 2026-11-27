# Token budgeting

## The ceiling
`budget.ceiling_tokens` (default 250000) is an advisory limit for one main session. It never blocks work.
Past it, Claude says so plainly: continuing is fine, but effectiveness may drop and error rates may rise.

## What is counted
Two numbers, both from the main session's transcript:
- **Context size**: the window on the latest turn (input, output and cached tokens). Quality depends on this, so the notices follow it. After a compaction it drops and the notices rearm.
- **Session total**: uncached input plus output tokens summed over the session. This is spend; compaction never resets it. Shown in every notice and in `/sweet:status usage`.
Subagents are not visible to the main session's transcript, so they are not counted. Keep their briefs narrow instead.

## Slices (all count toward a task estimate)
| Slice | What it covers | Typical |
|---|---|---|
| orient | context pack, coding standards, reading listed files | 10k to 25k |
| implement | reasoning plus code written and edited | 10k to 40k |
| test | writing tests, running them, reading output | 8k to 25k |
| review | spec, code and security review agents (their own contexts, counted for cost) | 15k to 30k |
| fix | addressing review findings, rerunning tests | 5k to 20k |
| overhead | tool output, retries, hook notices | 10% to 15% of the rest |

Heuristics: ~10 tokens per line of code read, ~15 per line written including reasoning. Test output is the usual surprise, so run focused tests and tail logs.
`plan.js validate` warns (does not fail) when a task is over `ceiling_tokens * task_max_ratio`.

## Calibration
The Stop hook keeps one small file per session in `.sweet/metrics/sessions/` with both numbers and the active task id.
/sweet:learn compares estimates with actuals and proposes new slice defaults when the error exceeds 25%.

## Notices (PostToolUse hook, one per threshold per session)
| Threshold | Notice |
|---|---|
| warn_at (70%) | narrow reads, keep tool output small |
| checkpoint_at (85%) | good point coming to checkpoint: finish the unit, test, write handoff, offer a fresh session |
| 100%, then every extra 10% | past the ceiling: continuing is allowed, quality may drop and errors may rise; recommend handoff |

Claude relays each notice to the user in one line and follows their choice.

## Cost
Token cost per task = slices across every context times the model price.
Record the price source in `cost.model_pricing_note`; prices change, so do not hard-code them.
