# Autonomous execution

Edition rule: approvals and stopping points in [gates.md](gates.md) override this file. In the enterprise edition no build stage starts before Gate 3 is approved.

The user delegates an outcome. Keep working within that scope until verified delivery or a concrete blocker. No forced sprint cadence. The Lead runs this loop in the current session, with one writer for the ledger. No daemon, extra subscriptions, global permission changes, or implicit deployment. Use session facilities already available. An active Claude Code /goal may drive continuation, but its verdict never replaces evidence. Recheck permission boundaries after resuming.

## Understand → plan and design

1. Reuse task.md as intent. Inspect the actual system and preserved changes. A reversible assumption grounded in existing behavior is a LEAD choice. Resolve unclear high-impact business policy, irreversible consequences or missing authority with a single concise decision request. Continue independent work. Headless sessions record BLOCKED and return the unresolved actions instead of guessing.
2. Capture observable success, failure and regression examples before coding. Keep spec.md as the source of behavior, contracts, design decisions and tests. The staged assignments in wave.json are the executable plan. For complex work add plan.md for alternatives and sequencing only when useful. No duplicate paperwork. Prepare UI references and QA cases concurrently when their inputs are stable.
3. Before building, map each original ask to ACs, a concrete owner, a test and relevant dependencies. Resolve gaps at their source. Lock shared contracts first. Do not run an agent for each job title.

## Route work

Use `wave route` on a work group, then apply the recommendation through assignments. Count independent items, not files. The result is a recommendation, not proof of dispatch. A group can be reevaluated after a failed probe or changed dependencies.

- `--coupled` keeps shared edits or serial work together. One bounded change defaults to solo. `--specialist` calls one ordinary agent if needed.
- `--items N` for independent work suggests parallel unnamed subagents. Batch to fit policy.json limits.
- Add `--dialogue --interactive --teams-available` only when peers need sustained direct exchanges and the actual session supports Agent Teams. Register those owners with `--team`. In print mode or SDK sessions omit these flags. Validate actual membership and messaging before relying on them. Fall back to lead-routed subagents on capability mismatch, reconcile live workers before reassignment.
- Add `--repeated --workflows-available` only for many similar independent items and an available Workflow tool. The local threshold is configurable. Use bounded batches of read-only probes or verification, aggregate findings, deduplicate and retry only failed items. Inspect orchestration before running. Keep writes under registered ownership. If unavailable, use ordinary agents in batches. Never bypass an explicit tool denial.
- Record recommended vs actual strategy, reason and returned IDs in STATUS. A successful mission preview does not mean an agent started. Use `wave next SLUG` after events, never as a polling loop. Start ready stages with disjoint writes, reconcile any that are already running, and inspect blocked reasons. Do not respawn existing work.

## Execute → verify → repair

- Build the smallest complete behavior first. Smoke on representative data. Use the actual runner for CI and real P0 checks. For low-risk S with no UI, sample, release or sensitive boundary, the Lead may assemble the AC evidence from independently observable automated checks including real P0 behavior. Use the independent auditor for other stages or any doubt. Record who produced the report. Include observations and exactly one standalone `Result: PASS` in each of the separate CI and P0 files only after success. No assertion-only passes.
- Before each repair on a running stage call `wave retry SLUG S1 --failure BUG-1` with a stable issue ID. Use `--progress` only with measured improvements logged in STATUS. Stop on refusal. Policy allows two ordinary repair rounds and up to four with progress. Repeated identical failure without progress stops early. Keep IDs stable across agent replacement and reopen. A real decision resolving the blocker permits `wave unblock SLUG S1 --quote "$reply"`. No retry for permission denials. Never weaken checks, delete failures, invent approvals or broaden scope to finish.
- Budget is opt-in. Track actual elapsed time and available cost. Enforce user time/spend limits at dispatch and safe boundaries, using runtime caps where available. The ledger stops new work at recorded spend or if forecast exceeds the declared budget. It cannot meter in-flight workers. No unbounded relaunch. Preserve state and explain unmet goals on exhaustion.
- On verification, dependents unlock only with fresh evidence. Fix misinterpretations in the spec and rerun stale checks. If user feedback changes the authorized objective, create a linked new brief. In manual mode wait for actual stage acceptance. If the ledger has already closed, use a follow-up wave for changes.

## Finish or escalate

Reconcile final tree, scoped diff, design, regression checks, test suite and outstanding asks. Verify real output, not just the existence of log files. Use the final build binding for full QA. No final permission prompt for technical closure. Report a concise demo, measured verification, gaps and release status. Keep detailed evidence on disk. Record human interventions, repair rounds, elapsed time, available cost, missed regressions and a follow-up case when appropriate. Do not alter shared skills as part of the run.

Only run existing authorized deployment and monitoring procedures within granted scope. Check the exact revision and target, rollout policy and rollback plan. Stop on breached thresholds, roll back only if authorized, and record incidents as follow-up intent. Do not schedule tasks, grant credentials, merge, publish or change live infrastructure just because a build passed. Never auto-record human acceptance.
