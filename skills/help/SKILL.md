---
name: help
description: sweet help. Lists commands and explains any topic (workflow, automation, budget, gates, licenses, tracker, files...). "all" prints everything.
argument-hint: "[topic | all]"
disable-model-invocation: true
---

# sweet help

Run `node "<root>/scripts/help.js" $ARGUMENTS` and show its output to the user as-is (it is already formatted markdown).
If the command cannot run (no shell tool, or no Node), Grep `<root>/references/help.md` for the matching `## topic` heading or `keywords:` line and Read only that section (all of it for `all`, the `## overview` section when no topic is given). Show it as-is.

Then add one line: the most relevant next command for this project, based on the injected "sweet:" session line.
If the user asked a question the output does not answer, answer it briefly from the sweet references and suggest the closest topic.
