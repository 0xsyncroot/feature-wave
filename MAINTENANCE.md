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
- **A pattern file nobody runs is a wish list.** The first UX file for a product was prose for reviewers, and it was written by an agent, so its sources could be made up too. Fix (5.1.3): each UX pattern has a Check cell that proto-check `--ux` runs in every prototype state, or `review:` for a person, who must answer it (`phase-a.py lint concept`); and each sourced pattern carries a verbatim «quote» that `phase-a.py lint pack --verify` finds on the help page or in the cited lines of code. `lint concept` also regenerates the prototype and fails on a hand edit.
- **Docs drift unless they are part of the change.** 5.1.2 added gates but the README pictures still showed the old flow. Rule: every change to a stage updates README text and the diagrams (`node tools/skill_page.cjs` for `docs/images/skill-page/*.svg`, and `README.md`, `SOLO.md` and `REFERENCE.md`) in the same commit, and the diagrams are rendered and looked at before commit. A diagram never describes a script gap as a feature: fix the script or list the gap under Known limits.
- **A gate is a person's decision, nothing else.** 5.1.2 called the critic's plan check "Gate 3" and drew a tech lead and reviewers as gates, which made the enterprise flow look like five approvals. The model is two: the PO at Gate 1 (intent) and Gate 2 (concept and prototype). Everything after is automatic and done by agents (plan check, destructive-step review, code review, audit); solo has no gate at all. `wave` still reads an old `Gate 3` row in GATES.md.
- **Security and performance were judgment only.** Until 5.1.3, `security-engineer` ran "for sensitive boundaries" when the lead remembered. Now `wave check-spec` uses file names (auth, session, token, permission, payment, upload, migration, `.sql`, `.env`; for M/L also queries, jobs, imports, or a time or volume limit in a criterion) to require a `security:` or `performance:` line under `## Risks`, and `wave verify` then needs `review/security-<stage>.md` PASS or `evidence/perf-<stage>.md` with Budget, Measured and Result. The patterns are a trigger, not a judgment: false positives are answered with `security: none — <reason>`.
- **Simple diagrams beat complete ones.** In 5.1.3 the diagrams were redrawn with icons, code fonts, split gate cells and two detail lines per card; readers found them hard to follow and asked for the old style back. Rule: the overviews are swimlanes (columns: agent, script check, AI reviewer, product owner; rows: stages; right arrow = hand the file to the checks, dashed arrow back = failed, down arrow = all passed), because a list of stages did not show who acts or what happens on a failure. `tools/flow_diagrams.py` draws few cards, a plain title and the tool name small, one pale colour per kind (agent step, file, script check, agent review, person); details go in the text below the picture. Stages that differ by edition get a `-solo` variant; the README is the enterprise page and `SOLO.md` the solo page. 5.2 replaced the swimlanes with the page set in `tools/skill_page.cjs`: one overview per edition that shows where the product owner, AUTO and the person trying the build act, then one question per figure (`REFERENCE.md`). It keeps the rule: no icons, a title and one short line per box, details in the text. The older `docs/images/*.svg` and their generators stay only because published npm READMEs link to them.

## Lessons from 5.2 → 5.3

- **Asking beats guessing for owner-only decisions.** A blind replay (2026-12-21, 3 requests, hidden answers) found the 5.2 solo no-question rule guessed 4 of 8 owner-only decisions wrong; Spec Kit's one-question-at-a-time asked and got 7 of 8. Solo now asks, but only after the unknown log shows the code searched and the web queries with what they found (`lint discovery`).
- **A new name must not replace a document that has a job.** The first 5.3 draft renamed req.md to spec.md, so the build lost its detailed spec and Phase A lost its agreed form. Keep req.md and the prototype as approved; spec/spec.md is a separate build spec checked against req.md (`lint spec`).
- **Size tiers gated the wrong things.** S/M/L decided whether a wave got test cases, a code review or a plan check, so a small change to a shared contract skipped all three. BMAD, Kiro, Spec Kit and OpenSpec grade by risk or by step, not by size. 5.3 keeps two routes (direct, feature-wave); inside a wave each step has its own condition, and test cases, code review and the final run are always on. A ledger that recorded a tier keeps its old rules.
- **Fixing one file at a time missed the flow.** The tier removal first touched scripts piecemeal and left docs, agents and tests out of step. The fix was a full-flow table (each step: reads, writes, checked by), an audit of every file against it, one batch of edits, and one end-to-end test that takes a wave through every step in both layouts (`test_end_to_end_both_layouts`).
- **Scripts spread wherever agents run them.** Playwright probes landed in the wave folder. The wave now keeps documents and evidence only; scripts go to `.qa/<slug>/probes/` and start, verify and close refuse a script inside the wave.

## Lessons from 5.1.3 → 5.2

- **Evidence must be bound to what it checked: run order at registration, reviews to the snapshot, approval to the spec hash.** An outside review reproduced ten cases where 5.1.3 closed a wave on stale proof. Run 002 (mobile failed) was collected before run 001 (all passed), so the older pass counted as the latest result. A code review of earlier code still counted after the code changed, and a REVISE round added after verify was ignored. A spec edited after the plan review still started. `close --qa` with a failing report closed a tier M wave. Fix: `qa.py start` registers each run before it executes and fixes its order; results are kept per test point (TC × viewport) and go stale when the case changes; reviews and audits cite `Snapshot: <sig>`, and every round on the current build must pass; the enterprise plan review cites `Spec: <sha256>`; `wave close` recomputes QA with `qa.py status --json` at any tier and checks every changed file against the plan. Acceptance by a person (UAT) is recorded after close, bound to the build ID, and never gates the close.
