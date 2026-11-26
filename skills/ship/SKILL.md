---
name: ship
description: Prepare and run a release to production. Readiness checklist, versioning, changelog, deploy, smoke test and rollback plan.
argument-hint: "[version | milestone id]"
disable-model-invocation: true
---

# sweet ship

Read `<root>/references/core.md` (if not read this session) and the Environments and delivery section of architecture.md.

1. Scope: the items done since the last release (`.sweet/state/history.jsonl` and git tags). Confirm the version (semver unless the project says otherwise).
2. Readiness checklist (show pass, fail or n/a for each; block on fails unless the user accepts the risk as an ADR):
   - all must requirements in scope are traced to done tasks (`plan.js trace`)
   - full test suite and lint pass on the release commit; CI green
   - security review of the release diff; dependency audit; `licenses.js` clean
   - migrations reviewed and reversible; backups taken
   - config and secrets present for the target environment, none in the repo
   - observability: logs, health check, alerts on the key NFRs
   - cost check against `cost.hosting_budget_monthly_usd`
   - rollback plan written (exact steps)
3. Write release notes from item titles and requirement ids, in user language. Update CHANGELOG if the project keeps one.
4. Deploy using the project's own pipeline or commands. Never improvise production commands; if none exist, write a deploy script in `scripting.language` as a plan item first. Confirm with the user before any production action.
5. Smoke test the acceptance criteria of the top must requirements. On failure, follow the rollback plan.
6. Tag the release, sync the tracker, set `phase: learn`, offer /sweet:learn.
