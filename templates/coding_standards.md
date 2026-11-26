# Coding standards: {{project}}

Builders read this before writing code. Keep it short; each rule should earn its tokens.
Rules added from /sweet:learn carry the date and the evidence that prompted them.

## Defaults
- Follow the idiomatic conventions of the chosen language and framework.
- Prefer the standard library. A new dependency needs a reason and a license check.
- Small functions with one job. Delete dead code instead of commenting it out.
- Name things with the glossary terms.
- Validate input at trust boundaries. Never log secrets. Parameterize queries.
- Every behavior change ships with a test that fails without it.

## Project rules
