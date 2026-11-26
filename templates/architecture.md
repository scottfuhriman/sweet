# Architecture: {{project}}

Status: draft | Updated: {{date}} | Decisions: see decisions/

## Context
One paragraph plus a context diagram (mermaid) of users, system and external services.

## Stack
| Layer | Choice | Why | License | ADR |
|---|---|---|---|---|

## Components
| Component | Responsibility | Owns data | Interface |
|---|---|---|---|

## Interfaces and contracts
Public APIs, events, schemas. These are fixed once planned; changing one needs an ADR.

## Data model
Entities, relationships, retention, migrations.

## Cross-cutting
- Security: authn, authz, secrets, input handling, threat model summary
- Performance: budgets per NFR, caching, scaling plan
- Observability: logs, metrics, traces, alerts
- Error handling and resilience
- Accessibility and i18n

## Cost model
| Item | Unit | Estimate per month | Assumption |
|---|---|---|---|
| Hosting / runtime | | | |
| Third-party services | | | |
| AI tokens (build) | | | |
| AI tokens (runtime, if the product calls a model) | | | |

## Environments and delivery
Local, CI, staging, production. Branching, release and rollback.
