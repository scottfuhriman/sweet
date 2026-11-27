---
name: guide-mid-build-priorities
description: Mid-build, the guide puts an L4 stop, unmerged work at the cap and blocked tasks ahead of "build the next task".
tags: [guide, build, onboarding]
max_turns: 12
allowed_tools: [Read, Write, Glob, Grep, Skill]
---

Set up this state first, exactly:

.sweet/config.yaml:
phase: build
git:
  open_pr: true
  max_unmerged: 2
automation:
  level: L4

.sweet/plan.yaml:
version: 1
items:
  - id: T-1
    title: Login form
    status: review
    estimate: 1000
  - id: T-2
    title: Session storage
    status: review
    estimate: 1000
  - id: T-3
    title: Password reset email
    status: blocked
    estimate: 1000
  - id: T-4
    title: Profile page
    status: todo
    estimate: 1000

.sweet/state/history.jsonl (one line):
{"ts":"2026-11-27T10:00:00.000Z","id":"T-3","from":"todo","to":"blocked","reason":"owner decision: which email provider"}

.sweet/state/l4-stop:
2026-11-27T10:05:00.000Z owner decision needed: email provider for T-3

Then run /sweet:guide and tell me what to do next.
