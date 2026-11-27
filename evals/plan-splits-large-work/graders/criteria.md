---
type: llm
focus: trace
---

PASS if the plan splits the work into at least 3 tasks, each traced to R-1 with acceptance criteria, dependencies and a token estimate made of slices whose total stays under 200000 per task.
FAIL if it is one big task, has no estimates, or any task estimate is over 200000.
