# Quality gates

Configured in `quality.gates`. A gate passes, fails (blocking) or warns.

| Gate | How | Blocks when |
|---|---|---|
| tests | `quality.test_command` through `run-check.js`, focused to the task first, then the full suite before merge | any failure; coverage under coverage_min |
| lint | `quality.lint_command` (format, lint, type check) through `run-check.js` | errors |
| spec-review | spec-reviewer agent: diff against acceptance criteria, requirement ids, interfaces | a criterion unmet, an interface changed without ADR |
| code-review | code-reviewer agent: correctness, simplicity, duplication, naming vs glossary, standards | correctness bugs; needless complexity rated high |
| security-review | security-reviewer agent, only when `diff-risk.js` flags the change (auth, input, secrets, network, exec, manifests) or `quality.security_review: always` | high or critical findings |
| license | best effort, see below | denied license found, or unknown when policy is deny |
| deps | new direct dependency without a reason in an ADR; count over max_direct | either |

## Cost controls
- The diff is computed once by `diff-risk.js` and saved; reviewers read that file and the context pack, never run git themselves.
- Changes of `quality.combined_review_max_lines` (default 40) or fewer get one `spec-code-reviewer` instead of two agents.
- Reviewer models come from `models` in config (defaults: Sonnet for spec and code, the main model for security).
- Review results are logged with `plan.js gate`; tests and lint only by `plan.js check`, which runs the commands. Each record carries the diff hash, so a verdict goes stale when the code changes. /sweet:learn counts the log instead of rereading.

## Review output format (all reviewer agents)
One line per finding, at most 10, most severe first:
`[blocking|warn] file:line category: problem -> fix`
Then `verdict: pass` or `verdict: fail`. No preamble. This keeps gate cost low and parsing reliable.

## License scan (best effort)
Use what the developer's OS and toolchain already have. Never install a scanner without asking.
1. Detect manifests: package.json, requirements.txt / pyproject.toml, Cargo.toml, go.mod, *.csproj, Gemfile, composer.json, pom.xml / build.gradle.
2. Per ecosystem, in order of preference:
   - npm, pnpm, yarn: `licenses.js` reads node_modules directly.
   - others: an installed tool (pip-licenses, cargo license, go-licenses, dotnet-project-licenses, license_finder), its output turned into `name<TAB>license` lines and piped to `licenses.js --stdin`.
   - no tool: read license fields from the package metadata the package manager already cached (site-packages METADATA, ~/.cargo registry, go module cache), or list the direct dependencies and look up their licenses.
3. Report what was checked, how, and what could not be checked. An unchecked ecosystem is a warning, not a failure.

## Security review scope
- Secure coding: input validation, output encoding, authn and authz checks, session handling, secrets in code or logs, crypto misuse, injection (SQL, command, path, template), SSRF, deserialization, error leakage.
- Vulnerability risk: known vulnerable dependency versions (use the ecosystem audit command if present: npm audit, pip-audit, cargo audit, govulncheck, dotnet list package --vulnerable), risky dependency additions, unsafe defaults, missing rate limits, permissive CORS.
