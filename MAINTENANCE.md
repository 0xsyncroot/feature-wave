# Maintenance

Feature Wave depends on Claude Code features that change often: subagent frontmatter, Agent Teams, dynamic workflows, hooks and permission rules. This file says when to check the package again, and how.

## Triggers

| Trigger | Where it shows | What to do |
| --- | --- | --- |
| Claude Code is one minor version, or 25 or more releases, past the checked version (`policy.json` → `maintenance.claude_code_checked`) | `wave init` and `wave resume` print one `NOTE:` line. `npx feature-wave check` shows a WARN row. | Update the package first (`npx feature-wave@latest`). If it is already the latest, run the maintenance pass below. |
| A quality miss: the user finds a defect the wave passed | `wave miss` records it. The close report lists it under Quality and Lessons. | Add a privacy-safe case to `base/skills/feature-wave/evals/quality-misses.md`, and a brief case to `base/skills/task-brief/evals/retro.md` when the brief caused it. Change a rule only if it reproduces on two products. |
| A human intervention that the flow should have avoided | The close report's Autonomy section counts user decisions and blocked events. | Find the step that stopped. Add a rule or a test only when the same stop happened before. |
| A new default model | Release notes. | Run the task-brief behavioral evals (below). |
| A failing check before publish | `npm pack` runs `prepack`: build, lint of both editions, CLI tests, installer tests. | Do not publish. Fix the cause. |
| A GitHub issue | https://github.com/0xsyncroot/feature-wave/issues | Reproduce it first, then fix. |

## The maintenance pass

1. Read the Claude Code changelog from the checked version to the current one. List changes to subagents, Agent Teams, workflows, skills, hooks and permissions.
2. Check each agent in `base/agents/` and `core/agents/` against the current subagent docs:
   - Every field is still valid. Unknown fields are ignored without an error, so a typo fails silently.
   - Reviewers keep a `tools` allowlist with no write tools.
   - Writers deny `Agent`, `Workflow`, `ScheduleWakeup`, `CronCreate` and every MCP tool (`mcp__*`).
   - `maxTurns` caps every long-running role.
3. Check `team-protocol.md` and `autonomous.md` against the Agent Teams and workflow docs: how each is enabled, its limits, and its fallback.
4. Run `npm pack --dry-run`. Its `prepack` step builds both editions, lints them, and runs the CLI tests and the installer tests. On a Windows machine, run both suites natively too: copy the repo to a Windows folder (not a `\\wsl$` share), put Git Bash first on PATH, then run `python -X utf8 base/skills/feature-wave/evals/test_wave.py` and `python tools/test_install.py`. Two 5.0 defects showed up only there.
5. Run the task-brief behavioral evals with a cost cap:
   `claude plugin eval ~/.claude/skills/task-brief --allow-tools Bash Write Edit --no-publish --runs 1 --max-cost-usd 5`.
   Keep a rule only while the with-skill arm beats the without-skill arm.
6. Set `maintenance.claude_code_checked` and `maintenance.checked_on` in `base/skills/feature-wave/policy.json`. Bump the version in `package.json` and `tools/build.py`, then publish.

## Claude Code features this package depends on

| Feature | Used by | Risk if it changes |
| --- | --- | --- |
| Subagent frontmatter (`tools`, `disallowedTools`, `maxTurns`, `autoCompactWindow`, `effort`, `omitClaudeMd`, `model`) | `base/agents/*.md`, `core/agents/*.md` | An unknown field is ignored silently, so a tool limit can be lost without an error. |
| MCP patterns in `disallowedTools` (`mcp__*`) | Writer agents | Writers could gain email, payment or other side-effect tools. |
| Agent Teams (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`, interactive only) | `team-protocol.md`, `wave route --teams-available` | Named spawns change meaning; the fallback is ordinary subagents. |
| Dynamic workflows (`Workflow` tool) | `wave route --workflows-available` | Availability depends on plan and settings; the fallback is subagents in batches. |
| `SendMessage`, `ListAgents`, task notifications | `team-protocol.md` | The roster check falls back to STATUS and handoff notes. |
| Skill frontmatter (`allowed-tools`, `disallowed-tools`, `argument-hint`) | The three `SKILL.md` files | Tool approval prompts can come back. |
| `claude --version` output | The maintenance notice | The notice stays silent. |

## Lessons from 5.0 → 5.1

- **The tests ran against a copy that was not shipped.** `base/` and `core/` both held `scripts/wave`. The build shipped the core copy, but the tests ran the base copy. Fix: one source per file (the build now fails on a base/core duplicate), and the tests run the built payload.
- **The enterprise edition could not start a build.** `wave init` raised `NameError` whenever Gate 3 had passed. No test exercised the enterprise CLI. Fix: an enterprise Gate 3 test.
- **The test suite still called a hook that 5.0 had removed.** 7 of 22 CLI tests failed, and nothing ran them before publish. Fix: `prepack` now runs every test.
- **`wave init` failed on native Windows.** Python's CreateProcess looks in System32 before PATH, so a bare `bash` started WSL's bash, and Git Bash dropped the backslashes in `C:\...` arguments. Output piped on Windows also used cp1252. Fix: the CLI resolves Git Bash itself, passes `C:/...` paths and always prints UTF-8. Found only by running the tests natively on Windows.
- **`brief.py` wrote cp1252 on Windows (5.1.0).** Nine reads and six writes had no encoding, so `raw.md` got a cp1252 dash that Claude Code's Write tool refused, and `lint` crashed on Vietnamese text. `PYTHONUTF8=1` does not help under `-I`. Fix: every text read and write names UTF-8, and `test_scripts_use_utf8` fails the build on any new one that does not. Found by a user on a second Windows machine.
- **A passing mock was taken as proof.** In the Codex 4.x runs, a P0 report that said "synthetic mock, no product handler invoked" was recorded as verified. Fix: evidence levels, checked by `wave verify`.

## Lessons from 5.1 → 5.1.2

- **Same model, same request, different entry point.** One run put first-time payroll setup at "Getting started" in Help; two later runs put it at the nearest feature in the repo they ran in. Causes: the pack was read last (rung 5) and agents stopped at the code; the attach point was derived from the nearest feature, not from the person and the moment; the pack lessons that mattered cited only agent notes. Fix: the pack is rung 0, discovery lists the person, the moment and the attach candidates, and `phase-a.py lint` checks them before any reviewer round. The pack must cite primary sources or say `unverified` (`phase-a.py lint pack`).
- **A rule a reviewer must remember is a rule that drifts.** Spec Kit's `analyze`, task lists and test-first existed only as prose. Fix: `wave check-spec` (runs before init too, so the enterprise plan is checked before Gate 3), and `wave verify` reads `W/tasks/` and the `RED:` lines.
- **Hand-written prototypes vary run to run.** Fix: `proto-gen` builds them from `storyboard.json`; the entry must match intent.md.
- **One rule, three wordings.** The critic staffing and the review folder (`review/` vs `reviews/`) differed between files. Fix: the SKILL.md tier table is the one source; editions add only their difference.
