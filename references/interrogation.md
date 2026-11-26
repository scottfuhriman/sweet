# Interrogation method

Used by discover, design and plan. Goal: shared understanding strong enough that the build has no surprises.

## Answer log
Every answer is recorded in `.sweet/discovery/answers.md` (template: `<root>/templates/answers.md`) the moment it is given:
- one entry per answer: id `Q-n`, area, pass number, date, question, answer in the user's words, and what it feeds (R-n, NFR-n, ADR-n, glossary terms),
- answers are never deleted. A changed answer gets a new entry, and the old one is marked `superseded by Q-m`,
- the user can change any answer at any time with `/sweet:discover revise Q-n`, or by editing the file. Then the documents it feeds get updated,
- team mode: ids carry the member initials (Q-AB-4) and each entry records who answered, so two people can add answers without clashing,
- later phases cite answer ids when they rely on them, so every decision traces back to what the developer said.

## Loop
1. Read the answers.md Index (not the whole file). Check it for contradictions (see below) and resolve them before asking anything new.
2. Keep the area checklist (below) and work through it top to bottom, starting with area 0. Within an area, ask about the riskiest unknowns first.
3. Ask 1 to 3 questions per turn. Each one:
   - is specific and answerable,
   - says why it matters in one clause,
   - offers a recommended answer or options, with the recommendation first.
4. Drill down when an answer is vague, contradicts an earlier answer, or hides a large cost. Ask "what happens when..." and "how would you know...".
5. Log the answer (append its entry and one Index row), then update the target document (small Edit). Unknowns go under Open questions in prd.md.
6. Every `interrogation.checkpoint_every` rounds, show a 3 line progress note (areas covered this pass, areas left, the biggest open risk) and offer:
   - keep going (recommended while a must area is open)
   - move on to the next phase, carrying open questions forward
   - stop for now (everything is saved; /sweet:guide resumes here)
7. When the last area is done, start a new pass at area 0. Each new pass asks follow-ups built on the earlier answers: implications not yet explored, assumptions left untested, tensions between two answers, the details behind a "yes", and what changes at the edges (scale, failure, misuse, first use). Tell the user which pass this is and what it will focus on.
8. Stop only when the user says enough. At relentless depth there is no automatic exit; the checkpoints in step 6 are how the user moves on.

## Contradictions
Check against the **Index** table only, never by rereading every entry. Keep each index row's summary to one specific line (the decision, with numbers), so the table is enough to spot a conflict.
- Start of a session: read the Index once (`plan.js section .sweet/discovery/answers.md index`) and keep it in mind for the session.
- After each answer: compare it with the index rows in the same area and any area it touches. Open a full entry (by its `### Q-n` heading) only when a row looks like a conflict.
When two conflict:
1. Show both, with their ids and dates, in two lines.
2. Explain the conflict and what each version would mean for scope, design or effort.
3. Recommend a resolution and ask. Log the result as a new answer that supersedes one or both.
After resolving, give a project overview (below) so the user sees the effect.

## Project overview
Shown after resolving contradictions, at the end of each pass, and on request. Keep it under 15 lines:
- the idea in one or two sentences, in the developer's words,
- goals and success measures,
- scope (in and out), with counts of must, should and could requirements,
- key decisions and open questions,
- time estimate: a range in developer-days for the current scope (rough before planning, from plan.yaml estimates after), and the change caused by the latest answers ("adding offline support: roughly +4 to 6 days"). Say what the estimate assumes.

## Depth setting
- light: must areas only, one pass.
- standard: must plus should areas, one pass.
- thorough: all areas, drill into each risk, a second pass on weak areas.
- relentless (default): seek to understand. All areas, repeated passes, challenge every assumption, propose alternatives the user did not raise, continue until the user says enough.

## Areas (must = M, should = S)
0. M Developer and idea: who the developer is (role, experience, what they enjoy building), the idea in their own words, how they would pitch it in one sentence and in one minute, why they want to build it, what they want to accomplish (learn, ship a product, earn revenue, solve their own problem, build a portfolio, help a team), what done looks like for them, time available and target dates, and what would make the project feel like a success or a failure.
1. M Problem: who has it, how painful, current workaround, why now.
2. M Users: personas, skill level, devices, frequency, accessibility needs.
3. M Outcome: what success looks like as a number; how it will be measured.
4. M Scope: the smallest release that delivers the outcome; what is explicitly out.
5. M Features: for each, trigger, happy path, failure paths, edge cases, permissions.
6. M Data: what is stored, who owns it, sensitivity, retention, import and export.
7. M Security and privacy: authn, authz model, secrets, PII, threat actors, compliance.
8. S UX: key flows, empty, loading and error states, onboarding, undo.
9. S UI: platforms, visual tone, design system, responsiveness, dark mode.
10. S Performance: load, latency and size budgets, peak usage, offline needs.
11. S Operations: hosting preference, environments, monitoring, backup, support.
12. S Cost: hosting ceiling, paid services, AI token spend at build and at runtime.
13. S Dependencies and licenses: build vs buy, license constraints, vendor lock-in.
14. S Integrations: external systems, APIs, auth providers, webhooks.
15. S Risks: what is most likely to fail, what is most expensive to change later.

## Thought-provoking prompts
- "If you could ship only one feature, which one, and would anyone use just that?"
- "What would make a user give up on this in the first five minutes?"
- "Which decision here would be most expensive to reverse in six months?"
- "What data would hurt the most if it leaked?"
- "Is there an existing tool that does 80% of this? Why not use it?"
- "What does the 10x usage version look like, and do we need to care yet?"
- "You said X earlier and Y now. Which one wins when they collide?"

## Prototype trigger
When an answer depends on seeing or feeling something (layout, flow, interaction, algorithm output), suggest /sweet:prototype instead of more questions.
