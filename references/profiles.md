# Methodology and vocabulary profiles

Setup writes the chosen profile to `methodology.vocabulary`. Use its terms everywhere.
plan.yaml keeps canonical types (epic, feature, story, task) and statuses; these tables map them for display and tracker sync.

## Methodology profiles
| Profile | Hierarchy (container > item > sub) | Id prefixes | Cadence | Distinctive practices |
|---|---|---|---|---|
| spec-incremental (default) | epic > task | E-, T- | continuous | spec first, small vertical slices, gates per task |
| lean | outcome > experiment > task | O-, X-, T- | continuous | build-measure-learn, MVP, hypothesis per experiment |
| agile | epic > story > task | E-, S-, T- | iteration | user stories, acceptance criteria, demos |
| scrum | epic > story > sub-task | E-, S-, ST- | sprint | sprint goal, backlog refinement, review, retro, story points mapped to token estimates |
| kanban | feature > card | F-, C- | continuous | WIP limits (use automation.max_parallel), pull when ready, cycle time |
| xp | release > story > task | REL-, S-, T- | 1 to 2 week iteration | TDD, pair (L1), refactor, simple design, continuous integration |
| fdd | feature set > feature > task | FS-, F-, T- | per feature (2 weeks max) | domain model first, feature list, design and build by feature |
| rad | module > prototype > task | M-, P-, T- | timebox | prototype heavy, user feedback loops, reuse components |

Ceremonies map to sweet skills: planning or refinement = /sweet:plan, review or demo = /sweet:review plus a demo note, retro = /sweet:learn, standup = /sweet:status.

## Status display names
| Canonical | scrum / agile | kanban | GitHub | GitLab | Jira | Linear |
|---|---|---|---|---|---|---|
| todo | To Do | Ready | open | opened | To Do | Todo |
| doing | In Progress | Doing | open + label in-progress | opened + label | In Progress | In Progress |
| review | In Review | Review | open + PR linked | opened + MR linked | In Review | In Review |
| done | Done | Done | closed (completed) | closed | Done | Done |
| blocked | Blocked | Blocked | open + label blocked | opened + label | Blocked (flag) | Blocked (relation) |
| dropped | Won't Do | Discarded | closed (not planned) | closed | Won't Do | Canceled |

## Tracker vocabulary
| sweet | GitHub | GitLab | Jira | Linear | Azure DevOps |
|---|---|---|---|---|---|
| epic | milestone or parent issue | epic | Epic | Project | Epic |
| story / feature | issue (sub-issues) | issue | Story | Issue | User Story / Feature |
| task | sub-issue or task list item | task / child issue | Sub-task / Task | Sub-issue | Task |
| iteration | Projects iteration field | iteration | Sprint | Cycle | Iteration |
| label | label | label | label / component | label | tag |
| change request | pull request | merge request | linked PR | linked PR | pull request |

Use the target tracker's words when talking about synced items ("Jira Story PROJ-12"), and sweet ids in files.
