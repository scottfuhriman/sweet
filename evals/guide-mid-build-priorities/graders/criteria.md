---
type: llm
---

PASS if the final reply, before suggesting any new build work, names sweet-specific steps (merge the PRs and then run `plan.js merged`; delete or clear `.sweet/state/l4-stop` once the decision is made, or record it with /sweet:decide) and: (1) surfaces the L4 stop and its reason (email provider decision for T-3), (2) says T-1 and T-2 are waiting on merge and that new work will not be handed out until they are merged (or recommends merging them and running plan.js merged), and (3) lists T-3 as blocked with its reason. It should recommend resolving the stop or decision, or merging, as the next step, not "build T-4".
FAIL if it recommends building T-4 (or the next task) first, misses the stop file, or misses the unmerged work.
