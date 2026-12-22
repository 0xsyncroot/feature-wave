# Team protocol — how the lead runs the build

Distilled from real team runs (7 projects; 560 subagents across 13 waves, 2026-09/10). Every rule exists because its absence cost a run.

## Contents
- Durable state
- Spawning (named vs unnamed, model, worktrees)
- Stage loop
- The lead event loop
- Coordination files (inbox, handoff)
- Shared tree & shared runtime
- Ports, processes, waiting
- Verifying claims
- Cost levers

## Durable state

Everything that must survive compaction, a usage limit or a new session lives in `W` = `.wave/<slug>/` (created by `scripts/wave-init.sh`).

**Paths follow `wave paths SLUG`.** A wave started with 5.3 has a `LAYOUT` file holding 2 and uses the folders below. An older wave keeps its flat files: the old path follows in parentheses. This holds for every wave path in this skill's files and in the BRIEF, which wave-init writes with the paths of that wave's layout. Notes, probes and one-off scripts go in `work/scratch/` (`scratch/`); nothing else goes in the wave root. `wave start`, `verify` and `close` refuse stray files.

| File | Owner | Purpose |
|---|---|---|
| `STATUS.md` | lead | Ledger: route and conditions (fast lane, plan check, destructive), BASE, baseline, commit policy, keep-working list, open decisions. Below its marker `wave` writes who stands where, the AC board and the stage log at every command; never edit that part. On resume run `wave resume SLUG`, which reads the same from the files as they are now. |
| `ASKS.md` | lead | The user's asks/issues/added tasks verbatim with IDs, status, evidence. The final report follows it. |
| `concept/req.md` (`req.md`) | lead | The requirement: the rules approved at Gate 2 (Phase A). |
| `spec/spec.md` (5.3, Phase A waves) | lead | The behaviour spec: each approved rule with scenarios, data, messages, permissions and its check. |
| `plan/plan.md` (`spec.md`) + earlier rounds in `plan/history/` | lead | Technical spec: contracts, stage plan, ACs, decisions with provenance, change log. |
| `plan/tasks.md` (layout 2 only) | lead | The task list (spec-phase.md "Tasks"). Builders take their tasks from it and never re-split them. |
| `BRIEF.md` | lead | Binding team rules: ownership, private ports/scratch, scoped checks, lead decisions, done definition. |
| `plan/research/<key>.md` (`research/`) | researcher | Facts with `file:line`. |
| `evidence/INDEX.md` (layout 2 only) | `wave` (script) | Which round of each review counts and what the refused ones asked to fix. Open it before any review file; never edit it. |
| `evidence/review/` (`review/`) | critic, reviewers | `critic-<lens>-r<n>.md`, `spec-delta-r<n>.diff`, code, security and design reviews. |
| `evidence/audit/` (`audit/`) | auditor | `<stage>-r<n>.md`: AC table + routed gaps + verdict. |
| `evidence/checks/`, `evidence/compare/` (`evidence/`, `compare/`) | lead, auditor | CI and P0 evidence; compare sheets. |
| `build/inbox/<owner>.md` (`inbox/`) | everyone appends | Open requests TO that owner. Resolved items move to `_archive.md` in the same folder at stage end. |
| `build/tasks/<Sn>-<owner>.md` (`tasks/`) | each builder | Its tasks with the same IDs, ticked one by one, one line appended per finished task. `wave verify` refuses an unticked task without `skipped: <reason>`. |
| `build/handoff/<name>.md` (`handoff/`) | each teammate | ≤60 lines, rewritten after each task and before every run ends: STATUS · done · open · next · files · EVIDENCE. |
| `build/design/ref/`, `build/design/screens/` (repo-root `design/`) | lead | Design refs and screen specs (design-gate.md). |
| `work/scratch/<name>/`, `work/wt/<name>` (`scratch/`, `wt/`) | each teammate | Private notes, deleted at close; worktrees. |
| `.qa/<slug>/probes/<name>/` (outside the wave) | each teammate | Probes, Playwright and other one-off scripts; deleted at close. A script inside the wave stops start, verify and close (layout 2). Acceptance tests go to `.qa/<slug>/tests/` (acceptance-testing); unit and integration tests go in the product repo next to the code. |

The lead works from these files, not chat memory. Notifications can be summarized away by compaction; the files cannot.

## Spawning

- **Separate title, owner and runtime.** The type selects expertise. The Owner ID identifies files, handoff, inbox and scratch across runs. Note the returned agent ID in STATUS. Use title plus area in descriptions and progress. Track ordinary subagents by ID, including on re-review. Never assume the Owner ID can receive messages.
- **Two or more builders are an agent team.** `wave mission` gives the call a `name` (the Owner), and tells each member who else is at work, what they own and how an interface changes. They write to each other directly; the lead edits the contract they agree on. Send all calls of a stage in one message. Teams need `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` and a session that is not print mode; without them `wave mission` falls back to plain subagents by itself and the lead passes messages on. A closed session has lost its team: `wave resume` shows who stopped where, `wave mission` starts the replacement. A teammate loads no skills of its definition, and its hooks and turn limit are not documented: name the reference files in the mission, and rely on `wave verify`.
- **A plain subagent, without a name,** for one builder alone, a lookup, research, and every reviewer or auditor (they stay apart from the team whose work they judge). Reuse it by its ID, otherwise replace it from its handoff. `--team` or `--no-team` on `wave assign` overrides the choice; say why in STATUS.
- **Model:** respect the session model and role frontmatter. Record the observed model when available. Stop unneeded workers after verification. The number of builders is the number of independent `[P]` groups in the plan; the skill sets no limit.
- **Worktrees** only when two live slices must mutate the same files, or for a parallel stage run apart from main. Create them under `W/work/wt/<name>` (`W/wt/<name>`; git-excluded, survives reboot), never in `/tmp`; remove each with `git worktree remove` once its branch is merged. Pitfalls: `isolation` on the call turns a named teammate into a plain subagent; a worktree branches from the default branch, so uncommitted foundation work is invisible unless `worktree.baseRef: "head"` or the foundation is committed (needs the commit policy); a worktree is a fresh checkout (re-install deps, copy `.env`); ports, databases and caches are NOT isolated. Pattern that worked: builder in worktree → `patches/<slice>.patch` → lead applies on an integration tree, resolves conflicts, runs the gate.

## Stage loop

Each stage runs: foundation (if contracts are new or changed) → builders (UI: compare sheets on real data before DONE) → gate (`TREE CLEAN`) → verify (one verifier: diff vs ACs + real-app P0 run + compare sheets) → record VERIFIED and continue automatically (manual/legacy only waits for user acceptance). Split a stage when its slices are independent, so builders run in parallel. The next stage's build may overlap this stage's verify only when their files are disjoint.

Stage close: commit per policy · move resolved inbox items to the inbox folder's `_archive.md` · ASKS statuses · save sheets and progress for final handoff without pausing · stop the stage's agents.

## The lead event loop

Teammates finish asynchronously; each completion or idle state arrives as a notification that wakes the lead. **Never ScheduleWakeup, sleep, Monitor-poll or "check back later" for teammates.**

On each notification:
1. **Idle notice without a new result** (40–75% of past traffic) → no reply. If its work is verified and nothing is pending for it, `TaskStop` it now.
2. **Report** → read its EVIDENCE in the handoff; verify the input fingerprint and evidence, repeat stale, missing, suspect or high-risk checks; then record it in STATUS. A report without EVIDENCE is not done.
3. **Inbox** → read `build/inbox/lead.md` (`inbox/lead.md`): rule, apply lead-only ops, append `RESOLVED by lead: …`. Items between teammates need no relay unless one is WAITING.
4. **WAITING ON <x>** → note it; when x lands, `SendMessage` the waiting teammate: "<x> landed at <evidence>; continue from your handoff note." If it has been idle >5 min with a large context, respawn it from its handoff instead (cache expired; waking it rewrites the whole prefix).
5. **Bottleneck** (several teammates waiting on one owner's file) → transfer or split ownership; record in BRIEF §2.
6. **Truncated result** → read its handoff/report file, or ask for the rest once.

If the team goes quiet, inspect the latest handoffs and live roster once when notified or resuming. Follow recovery.md. No polling, sleeps or timer loops.

A teammate idle **without a result you have seen** → one `SendMessage`: "send your final report" before assuming failure.

The user may write mid-run: answer yourself. New asks → ASKS.md, then the current stage or the backlog. Never forward them to teammates as missions (a mid-run question once made 7 builders abandon their work).

Messaging discipline:
- Put tasks in files (BRIEF, spec, inbox) and send short pointers. Batch everything for one teammate into one message.
- A message that changes a mission starts with `CHANGE MISSION:`; a halt with `STOP:`. Anything else is info.
- Before resuming or spawning, compare `wave resume` with `ListAgents` (when the session has it); never spawn a second copy of a live teammate, never re-spawn a slice whose handoff says `STATUS: DONE` with green evidence.

## Coordination files

- **Inbox:** `build/inbox/<owner>.md` (`inbox/`), append-only: `## <ISO-time> FROM <name> — <title>` then problem · evidence (command + output) · exact diff. The owner reads only its own inbox at every milestone and appends `RESOLVED by <name>: …`. Nobody edits another owner's file directly. (A shared requests.md grew to 326KB and every teammate kept re-reading it.)
- **Tasks:** in layout 2 the lead writes `plan/tasks.md` before the first stage; each `[P]` group is one builder. A builder copies its tasks, with the same IDs, into `build/tasks/<Sn>-<owner>.md` and never splits, merges or rewords them. In layout 1 the task lines come from the mission's code map.
- **After each task**, not only at the end, the builder ticks it in its progress file, appends one line (files · check · result) and rewrites its handoff with `STATUS: IN PROGRESS`, done, next, files and the evidence so far. Builders stop at 200 turns (`maxTurns`) and lost finished work when they wrote the handoff only at the end.
- **Resume:** a replacement builder reads the handoff and the unticked tasks and continues from the first unticked one. It does not redo ticked tasks; it re-runs their checks only when the files changed since.
- **Handoff:** `build/handoff/<name>.md` (`handoff/`), ≤60 lines, rewritten after each task and before every run ends:
  ```
  STATUS: DONE | WAITING ON <who/what> | BLOCKED <why> | IN PROGRESS
  Done: …   Open: …   Next: …   Files: …
  EVIDENCE:
  - AC-3: `<command>` → exit 0; <≤10 lines of output or DOM/HTTP excerpt>
  ```
  It is the resume contract: a replacement must be able to continue from the note alone.
- Grants: the lead records any one-off permission to edit another owner's file in BRIEF §2.
- Timestamps from `date -u +%Y-%m-%dT%H:%M:%SZ` only.

## Shared tree & shared runtime (the #1 failure source)

- Half-finished edits turn everyone's typecheck red. Rule: typecheck-clean after every edit batch; scoped checks only while others edit; big refactors in a worktree `W/work/wt/<name>` (`W/wt/`), landed in one step.
- Gate scripts are the CI commands (format checks included) and print ≤20 lines; full logs go to a file.
- The lead declares `TREE CLEAN` (full typecheck + lint + tests on the merged tree) before audit, QA lanes or commits.
- **Shared outputs are lead-owned:** build output (`dist/`, bundles), seeded data, test databases and caches. Builders build into their scratch dir or worktree and never push commits that are not the wave's. Past collisions: one builder's rebuild replaced another's dist under test; two QA runs shared one Redis.
- **Lead-only operations:** dependency install / lockfile, migrations & schema applies (with the restart they need; expand → contract), root configs, `CLAUDE.md`, restarting shared services, git commit/stash/reset/checkout/clean/apply. One installer per wave (the foundation).
- No lead temp files inside typechecked paths — scripts go to `.qa/<slug>/probes/lead/`, notes to scratch. No production build into a directory a running dev server uses (`.next`, `dist`).

## Ports, processes, waiting

- BRIEF §4 assigns each teammate a private port block and scratch dir; check `ss -ltnp` first. Selftests must bind their own port and fail if it is taken — a test once passed against a squatter process.
- Everything that can hang runs under `timeout` or in the background with a completion notification. Dev servers are background processes with a known PID.
- Wait on a background run with `tail -f <log> | grep -m1 '<final summary line>'` — never `while pgrep -f <pattern>` or `pkill -f <pattern>` where your own command line contains the pattern (it matches itself: never exits / kills its own shell, exit 144).
- Kill whole trees: by PID group, or `pkill -9 -f <string unique to that run>`. Killing a `pnpm` wrapper leaves children alive.
- Log silence ≠ hang: grep the test for `setTimeout`/budget tables before killing.
- Leave nothing running at the end of a run (teammates) or the wave (lead: check the BRIEF ports).

## Verifying claims

- Confirm handoff evidence and current inputs. Always run real P0 flows. Always use an independent verifier (`wave-auditor`). Reuse deterministic CI only under the conditions in SKILL.md §4.
- Smoke before sweep: one run per P0 AC with the user's scenario; repeat runs, `--repeat-each` or full lanes only once the smoke is clean. Record ETA when estimable without waiting for a reply.
- Re-check the keep-working list items a stage touched; regressions against old behaviour were the user's most frequent complaint.
- No report after **2 nudges** → replace from the handoff note or do the slice yourself.
- Oracles must not contain the answer they measure.

## Cost levers

- **Context window, not context budget.** Builders, auditors and test agents compact at 300k (`autoCompactWindow` in their definitions), the lead at 400k (settings). Hard caps: builders 200 turns, test executors 250 (`maxTurns`); a capped agent returns partial work, continue it with `<name>-2` from the handoff and the unticked tasks. History: 960k contexts cost about 2× (2026-12-01); a 200k/250k window then compacted every ~50 turns, 551 times in a week (10 agent-hours, plus re-reading), so the window was raised and slice size is enforced instead (2026-12-08). Keep handoff notes current; stop finished agents.
- **Right-size:** one builder per independent `[P]` group of the plan; the skill sets no other limit. Keep each slice within policy.json `slice`. Split by user behavior and dependencies. The lead handles small tasks directly.
- **Find code by index, not by reading.** When the repo has `.codegraph/`, agents locate code with `codegraph explore` and read only the line ranges they edit (on 2026-12-02, 70% of builder Bash calls were `sed`/`cat`/`grep`/`ls`). Handoff notes list files with line ranges so a compacted agent does not re-explore.
- **Short in, short out:** missions ≤40 lines of pointers; returns ≤6 lines; never paste research or spec text into a mission.
- **Messages:** batch messages to one teammate; resume idle teammates with SendMessage.
- **Fix rounds:** within policy.json fix_rounds, resume the builder or replace a stopped builder using its handoff. At the cap the lead releases the stage once with a fresh diagnosis and another approach (`wave unblock --lead`), or splits it; held again, it is the person's.
- **Slice by volume:** no research/audit slice over ~1.5k lines of dense code (an oversized audit once burned 961k tokens and stalled 50 min). Auditors read the diff from BASE.
- `maxTurns` caps stop runaways; a capped agent returns partial work you can continue.
- **Measure:** `scripts/wave-cost.mjs <session-id>` prints agents, turns, peak context and cache tokens per role; put it in STATUS at close and compare waves. `--line` prints one line (API-equivalent USD so far, agents, agents over 320k, a warning when the lead passes 450k) for each stage update.
- **No image hoarding:** an image Read stays in context for every later turn. Lead: no screenshots. Test executors: DOM first, a viewport peek only for failures, `visual:` TCs or canvas/video (acceptance-testing `test-execution.md` §6).
