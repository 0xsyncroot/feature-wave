# The full test process

For the test cases of a wave (`--wave <slug>`), and for a finished feature when somebody needs the record: written cases, defect files, an HTML report. Any other test of a finished feature follows [`SKILL.md`](SKILL.md) alone.

Before anything else, Glob `.qa/*/` once (ignore `lib/`, `node_modules/` and files): resume an existing test run instead of starting over.

You are the **test lead**. You set up the run, own `STATUS.md`, route defects, run the gates and verify claims yourself. Agents do the volume work. Nothing passes until it was observed in the real app.

`<skill>` below is the folder this file stands in; `SKILL.md` gives its full path. Reference files — read the one for the phase you are in: [`test-design.md`](test-design.md) (analysis, impact, techniques, case format) · [`test-review.md`](test-review.md) (review checklist, when a review is asked for) · [`test-execution.md`](test-execution.md) (Playwright, evidence, defects, retest selection, mobile lane) · [`test-report.md`](test-report.md) (completion report). Templates in `templates/`. One CLI: `node <skill>/scripts/qa.mjs <init|lint|select|start|collect|status|report> --help`.

Terms used everywhere (ISTQB): **test basis** (what tests are derived from: ACs, asks, keep-working list, impact items, risks) · **test case** (TC) · **confirmation test** (re-run of the TC that found a defect, after its fix) · **regression test** (re-run of TCs for behaviour the fix or the feature could have broken) · **defect report** (BUG-n) · **exit criteria** · **test completion report**.

## Roles (custom agents in `~/.claude/agents/`)

**One test engineer does the testing.** The agent that writes the cases also uses the app freely, automates the cases and runs them: it knows the rules by then, and nothing is handed over. Give it both jobs; when a stage is ready to be tested, continue the same agent (`SendMessage`) instead of calling a new one. A second one (`tx-<surface>`) only when another surface is real work of its own and can be tested at the same time; the cases stay with the first.

| Agent | Spawn | Does | Never |
|---|---|---|---|
| `test-engineer`, jobs `design` and `run` | handoff ID `td-<slug>`; in a wave with Agent Teams also its `name` | test analysis + design → `test-basis.md`, `testcases.yml`; then free use, automation (`tests/*.spec.ts`), runs, evidence, defect reports, confirmation + regression runs | edit product code, change an expected result to get green |
| `test-engineer`, job `run` | handoff ID `tx-<surface>`, only for a further surface; in a wave with Agent Teams also its `name` | the same for its surface | edit `testcases.yml` |
| `qa-engineer`, mission `cases` | unnamed, background, only when asked for (T2) | independent review of the test cases → `reviews/review-r<n>.md` APPROVE/REVISE | edit test cases |

In a wave whose session has Agent Teams (`wave next` says `agent-teams`) the test engineers are members of the wave's team: add `name: "<handoff ID>"` to their calls, so that a builder answers their questions about data and accounts and gets their defects directly. A QA engineer is never a member: it judges. In a wave it audits every stage and runs that stage's P0 cases itself, so the test engineer's word is never the only evidence. Standalone, or without Agent Teams: ordinary subagents, resumed by their agent IDs. The test lead may do the testing itself when it is ≤ ~20 min of work. Whoever reviews cases did not write them. Tokens: missions ≤40 lines of pointers, returns ≤6 lines, one task per agent, stop agents as soon as their result is verified (same levers as feature-wave).

Mission templates (≤40 lines, pointers only; `Q` = `.qa/<slug>` absolute):

```
Agent({ subagent_type: "test-engineer", run_in_background: true, description: "Design tests <slug>",
  prompt: `Job: design. Job run follows when I say a stage is ready. Test run <slug> (mode <wave|standalone>). Run dir: <Q>. Test basis: <wave: task.md asks + plan/plan.md ACs + spec/spec.md R-n scenarios + K-n + PR-n + RISK-n | user ask verbatim + git diff <BASE>..HEAD>.
Surfaces/roles/viewports: <…>. Project rules that matter: <3–5 from CLAUDE.md>. Stage order: <S1, S2…>.
Write <Q>/test-basis.md + <Q>/testcases.yml; lint to 0 errors. Existing screens this work can reach: automate and run their regression cases now, as the baseline. Handoff: <Q>/handoff/td-<slug>.md.` })
SendMessage({ to: "<its agent ID, or its name in the team>", message: `Job: run. Test run <slug>, surface <surface>. TCs: <ids | --grep | "stage Sn P0">. App: <urls/ports, running or start cmd>.
Run ids from <next id>. Defects → <W/build/inbox/<owner>.md (W/inbox/ before 5.3) | <Q>/defects only>. Handoff: <Q>/handoff/td-<slug>.md.` })
// a further surface: Agent({ subagent_type: "test-engineer", … }) with the same mission and handoff tx-<surface>.md
// a review, when asked for (T2):
Agent({ subagent_type: "qa-engineer", run_in_background: true, description: "Review tests <slug>",
  prompt: `Mission: cases. Review <Q>/testcases.yml round <n> against <test basis paths>. Read <lint and impact evidence> and return the complete Markdown report.` })
```

## Intake

The test basis starts from an approved task brief (`task.md`, task-brief skill): the user's asks verbatim (A-n → basis `ask`), ACs (AC-n → `ac`), quality bar (Q-n → `quality`, text = the measurable check), keep-working (K-n → `keep`), non-goals (out of scope). Wave mode: the wave's `task.md`, `plan/plan.md` (ACs, stages, Risks, Project rules → `rule` PR-n) and `spec/spec.md` (each `### R-n` → `spec` R-n, every scenario a row of a table or a check in a flow). `wave paths <slug>` prints them. Standalone without `--brief` and with a vague request → `Skill({ skill: "task-brief", args: "<request> --to acceptance-testing" })` first. UI work: the wave's design (`build/design/design.md`, `design/` before 5.3, or the provided design) is test basis too — every screen it names gets `visual:` expectations at the viewports it names.

## Two modes

- **Inside a feature-wave** (`--wave <slug>`, every wave — 5.3 has no tiers): design the test cases as soon as the plan is final, while the build runs (`wave start` does not wait). `wave verify` refuses a stage until a linked QA has ready cases, a clean `qa.mjs lint --ready` and a current `testcases.md`. Depth follows risk, not size: a one-rule fix may need three cases, a migration many. Before filing a defect, triage the failure: oracle, environment and harness failures go to the test owner or the lead, not to a builder (one wave's 14 QA failures were all of that kind). Test basis = `task.md` + `plan/plan.md` ACs + `spec/spec.md` scenarios + keep-working list + the stage plan's owned paths (`wave paths <slug>`). Each P0 case names its `stage:`. Free use and automation of a stage start when that stage's gate is `TREE CLEAN` (regression cases of existing screens before, as the baseline); that stage's P0 cases are its smoke, and `wave verify` refuses the stage until they pass in a collected run. Defects go to the owner's inbox (`build/inbox/<owner>.md`; `inbox/` before 5.3) as a pointer to the BUG file. Run the final suite against the verified integrated build before close: `wave close` requires it for every wave. Use the binding procedure below.
- **Standalone, with the record** (dev finished, no wave, somebody asked for the documents): test basis = the user's description/ticket + `git diff <BASE>..HEAD` + impact analysis. Ask the user once (AskUserQuestion) only for what the code cannot answer and that passes the ask test, as decision cards (the ask test in task-brief): BASE commit, which roles/accounts exist, out-of-scope areas. Defects go to `defects/` and the report's "Gửi team thi công" section; the user or dev fixes, then tells you.

## Automatic handoff to Feature Wave

In an authorized build a defect goes to the owner of the file: a pointer in its inbox always (that is what a closed session keeps), and a message as well when both are team members; otherwise the lead passes it on. Reproduce, fix and retest without a user handoff. Honor the wave retry limit first. Standalone testing never grants product write access. Never waive defects, lower expectations or invent acceptance.
For new autonomous waves link `qa.mjs init QA_SLUG --wave WAVE_SLUG`. After all stages verify, capture `bid=$(node ~/.claude/skills/feature-wave/scripts/wave.mjs build-id WAVE_SLUG)`. Register the final run before it executes: `qa.mjs start QA_SLUG --run RUN_ID --build-id "$bid"`. Run the complete suite with `QA_RUN=RUN_ID`, collect with `qa.mjs collect QA_SLUG --run RUN_ID`, then `qa.mjs report QA_SLUG`. `wave close` recomputes the result with `qa.mjs status --json` and refuses a failing, unregistered or other-build run, or a report older than the run. On drift, reopen/reverify affected work, register a new run and rerun on the new build. Never relabel earlier results. Smoke, standalone and legacy runs may omit `--build-id`, but every run is registered with `qa.mjs start` first.

## Wave levers (speed · accuracy · coverage) — mandatory

Testing must not add a serial phase after the build. In wave mode the timeline is:

```
plan checked ─┬─ build S1 ──gate──┬─ build S2 ──gate──┬─ … ── step 6 final run ── report
               └─ T1 design (parallel)                  │                   │
                  regression TCs automated + baseline ──┘ S1 smoke (its P0) └ S2 smoke …
```

- **Shift left:** the design finishes while S1 is being built; regression TCs for existing screens are automated and run first (baseline) before the stage touching them lands.
- **Per-stage smoke = the stage's P0 TCs**, run right after its gate. Defects found there are fixed inside the stage, while the builder still has the context — the cheapest fix there is.
- **Last stage: the other cases run beside its check**, not after it. A case that fails for the first time in the final run costs a whole round more: repair, check, verify, run again.
- **Fail fast, file early:** smoke before full; `--max-failures`; each defect filed the moment it reproduces twice, so the lead has it for the one repair round.
- **Builders self-verify:** every BUG file carries the exact re-run command; a builder runs it before claiming fixed. This removes most reopen rounds.
- **Selective re-runs:** `qa.mjs select` (confirmation + impact-based regression) after each fix batch; the full suite runs once more on the hand-over build, after the last repair: its P0 cases for real, the others taken over when they passed on those same files.
- **Accuracy gates:** expected values worked out from the requirement, never from the app; reproduce-twice for defects; the lead looks at P0 evidence; no healing of expected results.
- **Coverage gate:** `qa.mjs lint` — every basis item covered, changed files without an impact item flagged, number of cases and share of P0 printed, a reason asked for above 12 (test-design.md §7).

## Workflow (copy into STATUS and tick)

```
- [ ] T0 Init       qa.mjs init <slug> [--wave <slug>]; profile ok; exit criteria written; BASE recorded
- [ ] T1 Design     test-engineer: test-basis.md + testcases.yml (qa.mjs writes testcases.md); qa.mjs lint → 0 errors
- [ ] T2 Review     only when asked for: qa-engineer (≤2 rounds; then the lead rules)
- [ ] T3 Implement  the same test-engineer: free use, then specs tagged @TC-id; dry run on what exists (per stage in wave mode)
- [ ] T4 Execute    qa.mjs start → smoke (all P0) → qa.mjs start → full run → qa.mjs collect; failures → BUG-n (reproduced twice)
- [ ] T5 Fix loop   fix lands → qa.mjs select → qa.mjs start → confirmation + regression run → collect; repeat
- [ ] T6 Complete   exit criteria met (or user-accepted deviations) → qa.mjs report → stop all agents
```

**T0 Init.** `qa.mjs init <slug>` creates `.qa/<slug>/` (git-excluded) and, once per repo, `.qa/profile.yml` + `.qa/playwright.config.ts`. Fill the profile from the project (CLAUDE.md, Makefile, `.env.example`): base URLs, start commands, health URLs, how to get a logged-in session per role, DB access, test-data prefix, cleanup. Then `bash <skill>/scripts/pw-setup.sh` (pinned Playwright into `.qa/node_modules`, never into the workspace or a scratchpad that disappears). Record in STATUS: mode, BASE, surfaces, roles, viewports, exit criteria (defaults below, edit only with reason).

**T1 Design** — see `test-design.md`. Every basis item gets an ID (AC-n, A-n, Q-n, K-n, IMP-n, PR-n project rules, RISK-n, R-n rules of spec/spec.md). Impact analysis comes from the real code graph (`codegraph explore` callers of changed symbols → routes/screens/APIs), never from guessing. `qa.mjs lint` must report 0 errors. Before a case becomes `ready`, its author works each expected value out once more by hand from the requirement line it cites.

**T2 Review, only when it is worth it** — see `test-review.md`. No round by default. Ask for one when a wrong expected value would cost money, data or access, or when the person wants it. The lead gives the reviewer the current lint output and code maps, and saves its report unchanged at `<Q>/reviews/review-r<n>.md`. A review that was asked for counts: while the newest one says REVISE on the current cases, `wave verify` refuses the stage. Findings → the author fixes in place. Cap 2 rounds; then the lead rules: a finding overruled goes into the newest review as `## Lead ruling: <finding> — <why>` with a last line `## Verdict: APPROVE`. To let the user look at the plan before execution: `qa.mjs report <slug> --plan` (optional; the user did not ask to approve each case).

**T3–T5** — see `test-execution.md`. As soon as a stage runs, first use it freely, the way people would ([`SKILL.md`](SKILL.md) step 2, about a third of the work): what is wrong is a defect, and a rule it showed that no case covers becomes a row. Then the cases. Smoke before sweep. A test that is green while the screen shows the defect is a FAIL. An executor may repair a locator or a wait ("healing"); it may never change an `expected` to make a test pass. Only the requirement changes a case: cite its line in `changes:`, and in a wave the lead stamps it with the reason (`wave trace <slug> testcases --reason …`).

**T5 fix loop.** For each fix: `qa.mjs select <slug> --since <fix-commit-or-BASE>` prints the TCs to re-run (the defect's TCs = confirmation; TCs whose impact items touch the changed files or that share a basis item = regression) and the `--grep` pattern. Register a new run (`qa.mjs start`), re-run, collect, update the BUG status. A defect reopened 3 times → stop routing it, tell the user with the evidence.

**T6 Complete** — see `test-report.md`. `qa.mjs report <slug>` builds `report.html` (self-contained, evidence linked relatively). In wave mode the report includes the build summary from the wave's STATUS. Tell the user: verdict, counts, open defects, residual risks, report path.

## Exit criteria (defaults — edit in STATUS only with a reason)

1. Every test basis item is covered by ≥1 `ready` TC (`qa.mjs lint` coverage 100%).
2. 100% of P0 TCs PASS on every viewport they list (test point = TC × viewport), each in the latest registered run that covered it, on the final build; ≥95% of P1 PASS, and none of the failing ones covers a P0 criterion. A result for an older version of the case (steps, expected, viewports, data, role or surface changed) is stale: re-run it, never relabel it.
3. 0 open defects of severity S1/S2. S3/S4 may stay open only as `deferred` with the user's verbatim OK in the defect's `user_ok:` field. What a P0 AC must refuse is shown by a passing case: the one its basis row names (`negative: "TC-… row 3"`), else its negative or security case, whatever its own priority.
4. No unexplained console errors or HTTP 5xx during P0 flows.
5. Every PASS has evidence (screenshot and/or DOM/DB/network excerpt) from the run that is reported, and every evidence file it names exists. Every row of a case's `data:` table ran, each named `row <n>`.
6. Final regression run (all `ready` TCs) after the last fix, on the build that will be handed over.

## Hard rules

- Real app on its surface (browser, HTTP, job, CLI), real data paths. Unit tests (they live in the product repo) are not evidence for a TC. Mocks only for third parties the team does not control (and say so in the TC).
- The oracle must not contain the answer: assert on what the user sees, the DB row the API wrote, the network response — not on the fixture you fed in.
- Test data carries the profile's prefix and is cleaned up by the run that made it. Never touch real users' rows; never run against production unless the user says so for that run.
- Identity in tests comes from a real session for that role (profile), never from a body field the product should ignore — that is itself a thing to test.
- Every defect: reproduced twice, exact steps, expected vs actual, evidence, severity, priority, owner. One defect per BUG file.
- Never claim a PASS you did not observe in this run; flaky = run 3×, report the ratio, file it as a defect if it fails in product code.
- `timeout` everything that can hang; own ports only; never `pkill -f` a pattern your own command contains; leave nothing running except what the user asked to keep.
- macOS: ports → `lsof -nP -iTCP -sTCP:LISTEN`; `timeout` → `gtimeout` (`brew install coreutils`); no `setsid` → `nohup <cmd> > log 2>&1 &` + record `$!`.
- Windows (Claude Code native runs commands in Git Bash): read [`windows.md`](windows.md) once per session — no `ss`/`pkill`/`setsid`, `taskkill //F //T //PID` for process trees.
- STATUS.md is the source of truth after compaction or a new session: read it first, reconcile with `ListAgents` and `qa.mjs status`, then continue.
- The project's CLAUDE.md rules are part of the test basis (e.g. audit-log row per self-mutation, owner-only gates, never-fabricate data) — they become rows of the cases they touch, not reviewer opinions.
- Report in the user's language.
