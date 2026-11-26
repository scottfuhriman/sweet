---
name: prototype
description: Build a quick throwaway prototype (clickable UI, flow, CLI or algorithm spike) to answer a design question before committing to it.
argument-hint: "<question the prototype should answer>"
disable-model-invocation: true
---

# sweet prototype

A prototype answers one question cheaply. It is thrown away, never promoted to production code as-is.

1. State the question in one line (from `$ARGUMENTS` or ask). State what result would settle it. If it can be settled by a sentence or a sketch, say so and skip the build.
2. Pick the cheapest form that answers it:
   - Look and feel, layout, flow: one self-contained HTML file (inline CSS and JS, no build step, no packages) with fake data and clickable states. Publish it as an artifact when the Artifact tool is available, so the user can click through it.
   - Interaction logic or state model: a small script with a text interface.
   - Feasibility or performance: a spike in the candidate stack measuring the one number that matters.
   - Architecture options: a mermaid diagram per option with tradeoffs.
3. Keep it under ~300 lines and one sitting. Put it in `.sweet/prototypes/<short-name>/` with a README of 5 lines: question, how to run, what it shows.
4. Walk the user through it. Ask what they learned and what they would change. Offer one more iteration at most before deciding.
5. Record the outcome: update prd.md (requirements, UX section) or architecture.md, and log an ADR via the /sweet:decide steps when it settled a real decision.
6. Return to the phase the user came from.
