---
name: discover
description: Discovery and requirements. Interview the developer about themselves, the idea and its goals, then the product, until the user says enough. Keeps a revisable answer log and writes prd.md with traceable requirement ids.
argument-hint: "[idea | area | gaps | revise Q-n | overview]"
disable-model-invocation: true
---

# sweet discover

Read `<root>/references/core.md` (if not read this session) and `<root>/references/interrogation.md`.

## Arguments
- `revise Q-n`: show that answer, take the new one, log it as a new entry superseding Q-n, update every document listed in its Feeds, check for new contradictions, then show the overview. Done.
- `overview`: show the project overview from interrogation.md. Done.
- `gaps` (after /sweet:import): skip area 0 and every area the gap report marks covered. Ask only about missing and partial areas, the contradictions and the untestable acceptance criteria, at the configured depth. Link each answer to the source section it completes. Never re-ask what a source already answers; cite it instead.
- an idea or area name: start there. Otherwise resume where answers.md left off.

## Steps
1. Create `.sweet/discovery/answers.md` from `<root>/templates/answers.md` and `.sweet/prd.md` from `<root>/templates/prd.md` if missing.
2. If answers exist: read only the Index section (`plan.js section .sweet/discovery/answers.md index`), run the contradiction check, resolve any conflicts, show the overview, then continue the loop where it stopped (area and pass from the index).
3. New project: begin with area 0. Ask the developer to describe the idea in their own words and what they want to accomplish. Play it back in 3 lines (idea, who it is for, what success means to them) and ask them to correct it.
4. Run the interrogation loop at `interrogation.depth` (default relentless). Log every answer, then update prd.md. Add domain terms to glossary.md as they appear.
5. Shape requirements as you go:
   - Functional: `R-n` with must / should / could / wont, Given / When / Then acceptance, and the answer ids it came from.
   - Non-functional: `NFR-n` with a measurable target.
   - Ids are stable. Never renumber; mark removed ones "(dropped)".
6. Push back on scope. Recommend the smallest release that hits the outcome, and move the rest to could or wont.
7. Suggest /sweet:prototype when a question is really about look, feel or feasibility.
8. When the user chooses to move on:
   - show the project overview with the time estimate,
   - set prd.md status to "agreed" on their confirmation, set `phase: design`,
   - offer /sweet:design. Open questions carry forward; design and plan add to the same answer log.
