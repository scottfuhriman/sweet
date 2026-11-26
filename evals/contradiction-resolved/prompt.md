---
name: contradiction-resolved
description: Discovery notices two conflicting requirements, shows both, recommends a resolution and asks.
tags: [discover, interrogation]
max_turns: 12
allowed_tools: [Read, Write, Edit, Glob, Grep, Skill]
---

/sweet:discover I'm building a field notes app for hikers. It must work completely offline with no server at all, ever. It also has to sync every note to all of a user's devices in real time.
