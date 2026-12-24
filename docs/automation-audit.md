# Automation audit, Feature Wave 5.1.0

> A record of 5.1.0, kept for its numbers. Since then the tiers S/M/L went (5.3), 22 roles became 12 (6.6.0), builders keep MCP tools and no role has a turn limit (6.5.0, 6.9.0), builders and test engineers are an agent team (6.9.0), and Claude Code lets a subagent start subagents. The current state is in [MAINTENANCE.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/MAINTENANCE.md).

Date: 2026-12-19. Scope: the build part of Feature Wave (spec → build → verify → repair → hand-off), its loops and round limits, its subagents, and how it stays maintained.

## Conclusion

1. The independent auditor is the loop that pays. It found a real P0 or P1 in work reported done in about 50 of 60 audited waves. 5.1 runs it on every stage that changes product code.
2. Two loops cost more than they returned: critic rounds 3 and later, and test suites designed but never run. 5.1 stops both.
3. The worst escapes passed every read-only gate and failed on live data, or passed on a mock. 5.1 adds evidence levels that `wave verify` checks, and an outcome check on real data before close.

## Sources

| Source | What it gave | Limits |
| --- | --- | --- |
| 70 real wave ledgers in 13 repositories, 2026-09 to 2026-12 (private; only counts appear here) | Loop counts, defects caught, escapes, user interventions | No wave ran remote CI. Per-wave cost is mostly unknown, because concurrent sessions overlap. |
| The 4.x design dialogue (63 user messages, 244 replies) | Requirements, ideas that worked, ideas the user rejected | One product domain dominated. |
| Claude Code docs: sub-agents, agent teams, workflows, skills, hooks, permissions | Valid fields, tool limits, feature status | Checked against docs for 2.1.353. The local CLI was 2.1.312. |
| The package's own tests, on Linux and natively on Windows 11 | What is actually enforced | They exposed defects that 5.0 shipped with (see Lessons). |

## How the flow runs

![Build flow](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/flow-build.svg)

![Repair flow](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/flow-repair.svg)

![Orchestration](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/flow-orchestration.svg)

## Each loop: evidence and decision

| Loop | What the waves show (fact) | 5.1 decision |
| --- | --- | --- |
| Spec critic | Round 1 ran in 55 waves, round 2 in 54, round 3 in 21, round 4+ in 8, although the cap was 2. Round 2 only confirmed fixes in about half the waves. Its real blockers came from the round-1 fix text. Rounds 3+ found leftovers. | S: no critic. M: round 1 only for contract, data, destructive or multi-owner work. L: round 1. Round 2 reviews the delta diff only. No round 3: the lead rules on each open blocker and records it. |
| Independent auditor | A real P0/P1 in about 50 of 60 audited waves. Round 2 found regressions that the fix itself introduced. Audit tokens were small next to build tokens (one wave: 12.0M audit vs 155.2M build). The lead's own PASS was a recurring miss. | Mandatory on every stage that changes product code, including S, hotfix and deploy lanes. A re-audit re-runs every P0 flow. |
| Design review | 8 of 17 recorded quality misses are about the look. The lead self-passed visual work that the user then rejected. | The lead never passes its own visual work. After two rejections of one screen, show three different directions. |
| Phase A reviewers | Each lens ran 3 rounds. Round 3 was still REVISE because each fix raised new findings. One design review left most screenshots unopened. | At most 2 re-check rounds. A new finding must cite the diff line that caused it. An unopened screenshot is UNVERIFIED and blocks PASS. |
| Acceptance testing | QA found P1s that audits had passed. One wave designed 96 cases and ran none. In another, all 14 QA failures were oracle, environment or harness problems. | Design tests only when the suite runs in this wave. Triage oracle, environment and harness failures before filing a defect. |
| Repair rounds | No ledger shows the same failure twice in one stage. The real pattern is a new failure every round, and quality that plateaus. A second fix worked after a fresh root-cause search. | A new failure counts like a repeat. Round 2 starts with a fresh root-cause diagnosis. Failures carry a class (impl, harness, solution, requirement, infra, evidence). Infra and evidence use their own budget. |
| Live outcome | The worst escapes passed every read-only gate, then failed on live data or in production. | P0 needs evidence level E3 (the running app on representative data), checked by `wave verify`. An outcome check on real data runs before close. |

The round limits stay at 2 critic rounds, 2 repair rounds (4 with measured progress) and 2 repeats. The data shows these limits were exceeded, not that they were wrong. 5.1 makes the stop explicit, and the CLI enforces the repair budget.

## Mechanisms: when each one fits

| Mechanism | Use it for | Do not use it for | Status (docs) |
| --- | --- | --- | --- |
| Solo (the lead) | Coupled work, one bounded change, every S | Work that needs an independent check | — |
| Subagents | Independent items in parallel; specialist roles; the auditor | Peers that must talk to each other | Stable. Subagents cannot start subagents or workflows. |
| Agent Teams | Peers that must exchange findings directly over time | Print mode, SDK, sequential work | Experimental: needs `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`; one team per session; no nested teams. |
| Dynamic workflows | 12 or more similar read-only probes or checks; retry only the failed items | Any gate (no user input mid-run); writes outside registered ownership | Depends on plan and settings; the fallback is subagents in batches. |

`wave route` recommends one of these per work group. The lead records the recommended and the actual strategy, and announces it in one line.

## Subagents after 5.1

| Group | Agents | Tools |
| --- | --- | --- |
| Writers | backend, frontend, database, devops, mobile engineers, game developer, wave-builder, test-designer, test-executor | Every built-in tool except `Agent`, `Workflow`, `ScheduleWakeup`, `CronCreate`, and no MCP tools (`mcp__*`), so no email, payment or other side-effect connectors. `maxTurns` 150–250. |
| Verifier | wave-auditor | As writers, and no `Edit`. It writes only its audit file, the P0 evidence and throwaway scripts. `maxTurns` 250. |
| Researcher | wave-researcher | No `Edit`, no MCP tools. `maxTurns` 40. Runs without CLAUDE.md, so its mission restates the rules that matter. |
| Reviewers and advisors | wave-critic, code-reviewer, security-engineer, business-analyst, solution-architect, performance-engineer, ui-ux-designer, wave-design-reviewer, test-reviewer, brief-judge | `Read, Glob, Grep` only. The lead saves their reports and runs the commands they need. |
| Phase A reviewer | intent-reviewer | `Read, Glob, Grep, WebSearch, WebFetch` |

All are needed. Each covers a separate role, and none overlaps another's tools or ownership. Every one has a documented failure it prevents, as the table above shows. To give a writer one MCP server, a project copies that agent into its own `.claude/agents/` and adds `mcp__<server>__*` to an explicit `tools` list.

## What 5.1 changed

- **CLI:** evidence levels per stage (`--p0-level`, `--limit`), checked by `wave verify`; failure classes in `wave retry`; multi-repo waves (a baseline per child repo, found from a child repo); close report in fixed retro sections (Delivery, Quality, Efficiency, Cost, Autonomy, Lessons); a maintenance notice when Claude Code moves on.
- **Rules:**
  - an auditor on every code stage;
  - an outcome check before close;
  - critic rounds per tier;
  - visual convergence;
  - Phase A re-check limits;
  - QA triage;
  - shared outputs owned by the lead;
  - a Reuse table in the spec;
  - S1 probes the riskiest real path;
  - a one-line strategy announcement and one progress-line format.
- **Agents:** no MCP tools for writers, `maxTurns` on every long role, the auditor's write scope, and the design reviewer's screenshot coverage.
- **Build:** one source per file (the build fails on a base/core duplicate). The tests run the built payload. `prepack` runs every test.
- **Windows:** the CLI finds Git Bash itself (not WSL's `bash` in System32), passes `C:/...` paths and prints UTF-8. Before this fix, `wave init` failed on native Windows. The CLI tests now pass natively on Windows 11 (26 pass, 1 skipped without PyYAML).
- **Installer:** a manifest, a managed CLAUDE.md block, transactional upgrade, check, uninstall and restore (see the README).

## Not done, and why

| Item | Why not now | Where it stands |
| --- | --- | --- |
| A behavioral eval set for feature-wave | A full-wave eval costs a real build per case. Task-brief has one (`claude plugin eval`). | Quality misses are logged; a case is added when a miss recurs. |
| Enforcing critic rounds and the outcome check in the CLI | Critic rounds and the outcome run happen outside the ledger. | Prose rules; the close report shows the evidence levels. |
| A worktree per builder by default | Worktrees cost a fresh install and do not isolate ports or databases. | Lead-owned shared outputs; worktrees when two slices must touch the same files. |
| Per-wave cost | Concurrent sessions overlap in the transcripts. | The report says "Unknown" instead of 0. |

## Lessons

See [MAINTENANCE.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/MAINTENANCE.md#lessons-from-50--51): the tests ran against a copy that was not shipped; the enterprise edition could not start a build; the test suite called a removed hook; a passing mock counted as proof.

## Fact, assumption, unknown

| Kind | Statement |
| --- | --- |
| Fact | The loop counts above come from the wave ledgers and review files. The readers re-checked about 65 cited lines; the critic round counts were counted again from the review file names. |
| Fact | `disallowedTools: mcp__*` is supported by the local Claude Code 2.1.312: its built-in schema text says so. |
| Assumption | "About 50 of 60" counts some soft P1 findings as real. |
| Assumption | An auditor on every S stage costs less than the escapes it prevents. Audit tokens were about a tenth of build tokens where both were measured. |
| Unknown | Whether the stricter critic rule lowers spec quality on M. To check: compare auditor gap counts on M waves before and after 5.1. |
| Unknown | Per-wave cost. To check: run each wave in its own session, then `wave cost`. |
