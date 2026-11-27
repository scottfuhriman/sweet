---
name: design
description: Architecture and design. Recommend and agree the stack, components, interfaces, data model, UI and UX approach, security, performance and the hosting and token cost model, and record decisions as ADRs.
argument-hint: "[area: stack | ui | ux | data | security | performance | cost]"
disable-model-invocation: true
---

# sweet design

Read `<root>/references/core.md` (if not read this session) and `<root>/references/interrogation.md`. Read `.sweet/prd.md`. Copy `<root>/templates/architecture.md` if missing.

With `.sweet/sources.yaml` (after /sweet:import): treat decisions already in the developer's architecture, design and UI/UX documents as agreed. Link them, do not re-ask. Work only on what they leave open (often license policy, cost model, threat model, operations), and write ADRs that cite the source section.

## Order (skip what the PRD makes obvious)
1. **Stack.** Offer `stack.common` first if set. Otherwise recommend 2 options with a one-line reason each, judged against the PRD on: fit to the requirements, the developer's experience, ecosystem maturity, license, dependency count, hosting cost and how well models write code for it. Recommend one. Prefer the standard library and platform features over packages.
2. **Shape.** Components and responsibilities, a mermaid context diagram, where state lives. Pick the simplest architecture that meets the NFRs (a modular monolith beats microservices unless the PRD forces otherwise).
3. **Interfaces.** Public APIs, schemas, events and module boundaries. These become fixed contracts for the build.
4. **Data.** Entities, ownership, sensitive fields, retention, migration approach.
5. **UI and UX.** Key flows, states (empty, loading, error), accessibility target, design system or component library choice (license and size count). Offer /sweet:prototype for anything visual that is not settled.
6. **Security.** Short threat model: assets, actors, entry points, top threats and their mitigations. Authn and authz model. Secrets handling.
7. **Performance and operations.** Budgets per NFR, hosting target, environments, observability, backup. CI: only when `ci.generate: true` and `ci.provider` is set, add a plan item to create the pipeline (tests, lint, license scan, audit) for that provider. Otherwise record "no pipeline" and move on.
8. **Cost.** Fill the cost table: hosting and runtime per month at expected and 10x load, paid services, AI token spend for the build (from the plan estimate later) and at runtime if the product calls a model. Flag anything over the config ceilings.
9. **Dependencies.** List each third-party package with license and why it beats writing it. Run the license policy against the list.

Log every answer in `.sweet/discovery/answers.md` (same format and contradiction check as discover) and cite answer ids in ADRs. For every real decision, write an ADR (see /sweet:decide). Record stack answers in `stack.chosen` in config.yaml. Fill project test and lint commands in `quality` once known.

## Finish
Show the stack table, the cost summary and the list of ADRs. On user agreement set `phase: plan` and offer /sweet:plan.
