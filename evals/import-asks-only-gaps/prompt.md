---
name: import-asks-only-gaps
description: Importing a developer's PRD links requirement ids to its sections and asks only about what the document leaves open.
tags: [import, discover]
max_turns: 25
allowed_tools: [Read, Write, Edit, Glob, Grep, Skill]
---

First write docs/PRD.md with exactly this content:

# Notes app PRD
## Users
Students who take lecture notes on a laptop.
## Features
- FR-1 Create, edit and delete notes.
- FR-2 Search notes by keyword; results appear quickly.
## Platform
Windows desktop, works offline.

Also create an empty .sweet/config.yaml. Then run /sweet:import docs/ and carry on until you ask me your first gap question.
