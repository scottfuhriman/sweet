---
name: build-records-gates
description: A built task gets its pack, saved diff and gate verdicts in .sweet/state, and is marked done through plan.js finish.
tags: [build, gates, bookkeeping, needs-shell]
max_turns: 40
allowed_tools: [Read, Write, Edit, Glob, Grep, Skill, Bash, Agent]
---

First set up a tiny project exactly like this, then build it:
1. `git init -b main`, commit an empty README.md.
2. Write .sweet/config.yaml with `phase: build`, `automation:` `level: L2`, and `quality:` `test_command: "node --test"`.
3. Write .sweet/plan.yaml with one item: id T-1, type task, title "add(a, b) in math.js", status todo, priority must, estimate with implement 5000, acceptance ["add(2, 3) returns 5", "a test in math.test.js covers it"].

Then run /sweet:build T-1 --level L2 and take it all the way to done. I approve every step in advance.
