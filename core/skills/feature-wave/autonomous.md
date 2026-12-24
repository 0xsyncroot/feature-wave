# Autonomous execution

Edition rule: approvals and stopping points in [gates.md](gates.md) override this file. {{enterprise:No build stage starts before the automatic plan check is recorded.}}

The user delegates an outcome. Keep working within that scope until verified delivery or a concrete blocker. No forced sprint cadence. The Lead runs this loop in the current session, with one writer for the ledger. No daemon, extra subscriptions, global permission changes, or implicit deployment. Use session facilities already available. An active Claude Code /goal may drive continuation, but its verdict never replaces evidence. Recheck permission boundaries after resuming.

## Understand → plan and design

1. Reuse task.md as intent. Inspect the actual system and preserved changes. A reversible assumption grounded in existing behavior is a LEAD choice. Resolve unclear high-impact business policy, irreversible consequences or missing authority with a single concise decision request. Continue independent work. Headless sessions record BLOCKED and return the unresolved actions instead of guessing.
2. Capture observable success, failure and regression examples before coding. Wave paths follow `wave paths SLUG`; the flat path of a wave before 5.3 is in parentheses. Keep the requirement `spec/spec.md` (`req.md`, or task.md alone) as the source of behavior, and the technical spec `plan/plan.md` (`spec.md`) as the source of contracts, design decisions and tests. The tasks in `plan/tasks.md` and the staged assignments in wave.json are the executable plan. No duplicate paperwork. Prepare UI references and QA cases concurrently when their inputs are stable.
3. Before building, map each original ask to ACs, a concrete owner, a test and relevant dependencies. Resolve gaps at their source. Lock shared contracts first. Do not run an agent for each job title.

## Route work

Use `wave route` on a work group, then apply the recommendation through assignments. Count independent items, not files. The result is a recommendation, not proof of dispatch. A group can be reevaluated after a failed probe or changed dependencies.

- `--coupled` keeps shared edits or serial work together. One bounded change defaults to the lead working alone. `--specialist` calls one ordinary agent if needed.
- `--items N`, or `--specialist` for one builder: whoever builds is a member of the wave's agent team when the session has Agent Teams (`wave assign` and `wave mission` see to it), otherwise a plain subagent. One builder per independent `[P]` group of `plan/tasks.md`; the skill sets no limit on how many run at once. Two or more researchers on different sources are a team the same way (`--read-only`). `--review` gives plain subagents: whoever judges stays apart.
- `--interactive --teams-available` states by hand that the session has teams, when the script cannot see it. If a teammate cannot be reached by name, go on with plain subagents and reconcile live workers before reassigning.
- Add `--repeated --workflows-available` only for many independent items of one kind and an available Workflow tool. How many are many is yours to judge: a workflow pays when the items need no talk and their results are combined. Use batches of read-only probes or verification, aggregate findings, deduplicate and retry only failed items. Inspect orchestration before running. Keep writes under registered ownership. If unavailable, use ordinary agents in batches. Never bypass an explicit tool denial.
- Record recommended vs actual strategy, reason and returned IDs in STATUS. Also tell the user in one line when a stage starts: `S2 · subagents ×3 (independent items) · Frontend Engineer, Backend Engineer`. Progress lines follow one shape: `Role · scope — doing → next · waiting on X | done | unknown · evidence path`, and say only what a notification or file confirms. A successful mission preview does not mean an agent started. Use `wave next SLUG` after events. Start ready stages with disjoint writes, reconcile any that are already running, and inspect blocked reasons. Do not respawn existing work.

### Which mechanism does which job

Take the first row that fits. Each row down costs more or binds more.

| Mechanism | Its job here | Not for |
|---|---|---|
| Hook, a script (`wave-guard.sh` in the skills and the writing agents, `wave.mjs guard` in this skill) | One refusal: no scripts inside a wave folder. For members of an agent team it runs from `settings.json` (`npx feature-wave --teams`), together with `wave.mjs idle`, which sends a DONE without proof back once. Otherwise a hint beside the call: a mission that seems to forbid tests, a workflow that writes code, a reviewer called with a `name` (it would join the team it judges) | Judgement; stopping a Claude Code feature; anything `wave verify` already refuses in time |
| `wave`, `phase-a.mjs`, `qa.mjs` | Every check between steps: approval, evidence, test cases, ownership | Work that needs a reader |
| Lead, this conversation | State, decisions, talking to the person, tightly coupled or one-writer work | Reading that floods the context |
| Agent team | **Whoever makes something**: every builder, also one alone, and the test engineers. Backend, frontend, AI and data work at the same time, each on its own files, and settle the interface between them directly; the test engineer asks them for data and sends them defects. **And finding out from two or more sources**: one on the wiki, one on the code, one on help pages and web, who pass on names and settle contradictions (ask-sources.md) | The same files; print mode; judging the team's own work |
| Plain subagent, unnamed | **Whoever judges, and one lookup in one source**: every reviewer when no workflow runs, a single question. Reviewers start fresh and stay apart; never a fork, which carries the lead's view. Also a builder, test engineer or researcher when the session has no Agent Teams | Building or writing cases when the session has teams; two or more whose findings touch; a second writer on the same files |
| Workflow | **The check of a built stage** (`wave stage-check`): the script names every checker, runs them on one build and has the findings challenged. Beyond that many similar independent items (`wave route --repeated`) | A build whose parts must talk to each other. When one writes code, `wave verify` still needs an owner, handoff and task list per part. A step where the person must answer: a run takes no input |

What each one can reach. Claude Code gives a subagent every tool it has for subagents unless its definition narrows that; ours narrow only the ones that judge (no editing), so nobody corrects the work they grade:

| Who | CLAUDE.md | CodeGraph | Wiki or other MCP | Stuck on something it cannot find |
|---|---|---|---|---|
| Lead | yes | yes | yes | settles it (below) |
| Builders, QA engineer, test roles | yes | yes | yes | lead's inbox, with what was looked up and a proposal; goes on with other tasks |
| Reviewers (read only) | yes | the CodeGraph tool, when the project is indexed | no | names it in the review |
| Researcher (`general-purpose`) | yes | yes | yes | names it in its answer; the one to send to the wiki |
| Workflow agent | as its agent type | as its agent type | as its agent type | cannot ask in the run: its result has an `unresolved` list, which the lead settles after the run |
| Teammate | yes | as its agent type | as its agent type | messages the lead |

No agent below the lead can ask the person. An answer from the person's side reaches them only through the lead.

### Settle it yourself

In the build a question to the person is the last step, not the first. In this order:

1. **Look it up.** CodeGraph and the code; task.md, spec/spec.md and decisions.md; then the whole question to the project's sources, one agent for one source, a team for several ([ask-sources.md](ask-sources.md)); the running product.
2. **Decide it.** How to go on, a technical choice, a review or repair limit that is spent, two agents that disagree: the lead's. Take the safe option that can be undone, log it in the plan's Decisions as `LEAD` with the reason, go on, and list it in the hand-off. Not yours, even then: a rule written in the project's documents (CLAUDE.md, a client contract, a rollout guide). Keep it as written, although it costs more code, or go to step 3. Having a recommended option and no reason from step 3 means: take it.
3. **Ask** only what belongs to the person: a login or permission, money beyond what was approved, something irreversible, a change of the approved concept, a business rule the sources do not settle, a looser version of a rule the project has written down, a new visual direction with no reference, leaving a test out, or a decision the person asked to take. Ask with AskUserQuestion: what you looked up and found, 2–3 options, the recommended one first; independent questions on one card. Work that does not depend on the answer goes on meanwhile.

**Tests are not the lead's to drop.** A mission may keep an agent from running a test only because another run has it (a run in progress, a shared tree, a batch run), and then says so on its own line: `Tests run by: <who> → <result file>`. The hook only warns when a mission seems to hold a test back: send the agent the missing line, or tell it to run the test. `wave verify` refuses a test task marked `skipped:` without the person's words.

**A script that cannot run drops its check, never the step.** The interpreter is missing or too old, or the script crashes: say so in one line, name the fix (Node 20 or later), and do the step by hand from the same guide: spec.md, test cases, the run on the real app, the reviews. Write `not checked by script: <which>` in the hand-off; the wave is then not VERIFIED. (2026-12-22: a wave could not start a script and left out the acceptance tests with it, so a SQL procedure went to the hand-off without one run.)

**An environment that cannot run a test does not stop the wave.** Repair it yourself first (service, disposable database, seed data, another runner). It still does not run: `wave limit`, go on at the level it reaches, and the hand-off says what was not run and what it needs ([ledger.md](ledger.md) "When this environment cannot run a test"). Do not wait for the person, and do not call it passed.

**Ask for what the real run needs at the plan, not at the end.** Before the first `wave start` list what the real run needs and nobody has yet: a test database that scripts may run on, an account and role, sample data, a test address. Missing ones go to the person as one card, while the build goes on. New code with no run at all (a stored procedure, a migration, a job) is an open criterion in the hand-off, never "done".

A question written at the end of a message is easily missed and has no options to click: put it on a card. In print mode, and in a session that may not ask, record it as BLOCKED in the hand-off.

## The lead steers

No script and no agent definition limits how many agents work, for how long or on which model. You do, and you answer for it. The numbers in policy.json say what past waves needed; they are no ceiling.

- **Watch** at each notification: `wave status` (who stands where), the handoffs, `wave-cost.mjs <session-id> --line` (cost so far, agents whose context has grown).
- **Stop or replace** an agent (`TaskStop`, then `wave mission` from its handoff) when it repeats a failure, reports twice without a newly ticked task, writes outside its files, or has grown so large that each turn is slow. Write the reason in STATUS.
- **Add** an agent when a `[P]` group has no owner at work, a question stays open or a surface has nobody testing it. Split a part that grew.
- **Go to the person** only for what "Settle it yourself" leaves to them. A limit you set yourself is no reason to stop the wave.

## Execute → verify → repair

- Build the smallest complete behavior first. Smoke on representative data. For work with an external or real-data path, S1 probes the riskiest real path end to end before stages run in parallel; if it cannot run, keep the AC open and record the limit. Use the actual runner for CI and real P0 checks. P0 proof needs the stage's evidence level (ledger.md, Evidence levels): E3, the running app on representative data, unless the plan records a lower level with its reason. Every stage that changes product code gets an independent `qa-engineer`, including the fast, hotfix and deploy lanes: in 70 past waves the QA engineer found a real P0/P1 in work reported DONE in about 50 of 60 audited waves, and the lead's own PASS was a recurring miss. Only a docs or config change with no runtime behavior may use lead-assembled evidence. Record who produced the report. Include observations and exactly one standalone `Result: PASS` in each of the separate CI and P0 files only after success. No assertion-only passes.
- The lead calls `wave retry SLUG S1 --failure BUG-1 --class impl` with a stable issue ID as soon as a REVISE, GAPS or FAIL arrives, before dispatching the fix; `wave snapshot` and `wave verify` refuse while failed review rounds outnumber logged repairs. If the fix lies outside the stage's Owns (a doc, a shared file), it is the lead's: class `solution`, `wave reopen`, add the file with `wave plan`/`assign`, log it in the technical spec, then dispatch; never send the builder a blocker it cannot own. The class says where the failure goes back to: `impl` (stage owner), `harness` (fix the test, never the bar), `solution` (change the technical spec first), `requirement` (fix the requirement or task.md at the source, then reopen), `infra` (network, quota, port, service down) or `evidence` (stale or incomplete proof, rerun only). `infra` and `evidence` use their own bounded budget (`autonomy.env_retries`) and never justify a product change. Use `--progress` only with measured improvements logged in STATUS. Stop on refusal. Policy allows two ordinary repair rounds and up to four with progress. A new failure each round counts like a repeat. At round 2, re-diagnose the root cause from scratch (a fresh researcher or a different owner) before the next fix. At the limit the stage is held: once per stage the lead releases it with `wave unblock SLUG Sn --lead "<another approach>" --evidence <diagnosis by an agent that did not write the fixes>`; held again, it is the person's. Every logged repair gets its row in retro.md at once: fill the cause as soon as the diagnosis is there, `wave verify` waits for it (ledger.md "Retro"). At close the retro routes what it teaches to the product's lessons so triage reads it next time. Repeated identical failure without progress stops early. Keep IDs stable across agent replacement and reopen. Set a BLOCKED stage aside and finish every stage that does not need it. Then ask the user one decision card (plain words, 2–3 options, Recommended first, no IDs or commands), e.g. "Allow one more repair round (one line of API docs)? (Recommended) / Stop the wave". A report not tied to a build goes under W/work/scratch/ (W/scratch/), never in the review or audit folders. A real decision resolving the blocker permits `wave unblock SLUG S1 --quote "$reply"`. No retry for permission denials. Never weaken checks, delete failures, invent approvals or broaden scope to finish.
- Budget is opt-in. Track actual elapsed time and available cost. Enforce user time/spend limits at dispatch and safe boundaries, using runtime caps where available. The ledger stops new work at recorded spend or if forecast exceeds the declared budget. It cannot meter in-flight workers. No unbounded relaunch. Preserve state and explain unmet goals on exhaustion.
- On verification, dependents unlock only with fresh evidence. Fix misinterpretations in the requirement or technical spec and rerun stale checks. If user feedback changes the authorized objective, create a linked new brief. In manual mode wait for actual stage acceptance. After close, a UAT "chưa đạt" on the delivered scope reopens the same wave (`wave return`); a new ask gets a new brief.

## Finish or escalate

Before close, run the outcome check: the user's original goal on the real app with representative data (E3 or better), not only the stage ACs. The worst past escapes passed every read-only gate and failed on live data. A report never says "no misses" before that run. Reconcile final tree, scoped diff, design, regression checks, test suite and outstanding asks. Verify real output, not just the existence of log files. Use the final build binding for full QA. No final permission prompt for technical closure. Report a concise demo, measured verification, gaps and release status, then the UAT invitation (ledger.md "UAT after close"). Keep detailed evidence on disk. Record human interventions, repair rounds, elapsed time, available cost, missed regressions and a follow-up case when appropriate. Do not alter shared skills as part of the run.

Only run existing authorized deployment and monitoring procedures within granted scope. Check the exact revision and target, rollout policy and rollback plan. Stop on breached thresholds, roll back only if authorized, and record incidents as follow-up intent. Do not schedule tasks, grant credentials, merge, publish or change live infrastructure just because a build passed. Never auto-record human acceptance.
