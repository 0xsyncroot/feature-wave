---
name: acceptance-testing
description: 'Acceptance and regression testing of a built (or being-built) feature, run by agents on the real app (browser, HTTP API, job or CLI). Follows the ISTQB test process (analysis → design → implementation → execution → completion) and ISO/IEC/IEEE 29119-3 documents. Derives test cases from the acceptance criteria, user asks and a code-impact analysis (UI, business rules, negative, security, data, regression of affected features) into testcases.yml (with a generated testcases.md for people), gets them independently reviewed, automates them with Playwright, runs them with screenshot/trace evidence, files defect reports to the build team, re-runs confirmation + regression tests after each fix until the exit criteria hold, and writes an HTML test completion report. Every feature-wave has its test cases, designed after the plan check and before the build (ATDD); standalone after dev finishes. Triggers: "test tính năng", "QA", "kiểm thử", "nghiệm thu", "test case", "testcase", "regression", "bàn giao", "acceptance test", "e2e test trên trình duyệt". Not for unit tests.'
argument-hint: <feature slug or description> [--wave <slug>] [--brief .wave/<slug>/task.md]
allowed-tools: Read Glob Grep Edit Write Bash Agent SendMessage ListAgents TaskStop AskUserQuestion Skill
hooks:
  PreToolUse:
    - matcher: "Write|Edit"
      hooks:
        - type: command
          command: 'f="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/feature-wave/scripts/wave-guard.sh"; [ ! -f "$f" ] || sh "$f"'
          timeout: 10
---

# Acceptance testing: $ARGUMENTS

Before anything else, Glob `.qa/*/` once (ignore `lib/`, `node_modules/` and files): resume an existing test run instead of starting over.

You are the **test lead**. You set up the run, own `STATUS.md`, route defects, run the gates and verify claims yourself. Agents do the volume work. Nothing passes until it was observed in the real app.

Reference files — read the one for the phase you are in: [`test-design.md`](test-design.md) (analysis, impact, techniques, case format) · [`test-review.md`](test-review.md) (review checklist, lint) · [`test-execution.md`](test-execution.md) (Playwright, evidence, defects, retest selection, mobile lane) · [`test-report.md`](test-report.md) (completion report). Templates in `templates/`. One CLI: `node ${CLAUDE_SKILL_DIR}/scripts/qa.mjs <init|lint|select|start|collect|status|report> --help`.

Terms used everywhere (ISTQB): **test basis** (what tests are derived from: ACs, asks, keep-working list, impact items, risks) · **test case** (TC) · **confirmation test** (re-run of the TC that found a defect, after its fix) · **regression test** (re-run of TCs for behaviour the fix or the feature could have broken) · **defect report** (BUG-n) · **exit criteria** · **test completion report**.

## Roles (custom agents in `~/.claude/agents/`)

| Agent | Spawn | Does | Never |
|---|---|---|---|
| `test-engineer`, job `design` | handoff ID `td-<slug>`; in a wave with Agent Teams also its `name` | test analysis + design → `test-basis.md`, `testcases.yml`; fixes review findings | edit product code, run the app for results |
| `qa-engineer`, mission `cases` | unnamed, background | independent review of the test cases → `reviews/review-r<n>.md` APPROVE/REVISE | edit test cases |
| `test-engineer`, job `run` | handoff ID `tx-<surface>`, one per surface; in a wave with Agent Teams also its `name` | automation (`tests/*.spec.ts`), runs, evidence, defect reports, confirmation + regression runs | fix product code, weaken an expected result |

In a wave whose session has Agent Teams (`wave next` says `agent-teams`) the test engineers are members of the wave's team: add `name: "<handoff ID>"` to their calls, so that a builder answers their questions about data and accounts and gets their defects directly. The QA engineer who reviews the cases is never a member: it judges. Standalone, or without Agent Teams: ordinary subagents, resumed by their agent IDs. The lead supplies current lint output and indexed code maps to the reviewer and saves its report unchanged at <Q>/reviews/review-r<n>.md each round. The test lead may do a role itself when it is ≤ ~20 min of work. Reviewer ≠ designer, always. Tokens: missions ≤40 lines of pointers, returns ≤6 lines, one task per agent, stop agents as soon as their result is verified (same levers as feature-wave).

Mission templates (≤40 lines, pointers only; `Q` = `.qa/<slug>` absolute):

```
Agent({ subagent_type: "test-engineer", run_in_background: true, description: "Design tests <slug>",
  prompt: `Job: design. Test run <slug> (mode <wave|standalone>). Run dir: <Q>. Test basis: <wave: task.md asks + plan/plan.md ACs + spec/spec.md R-n scenarios + K-n + PR-n + RISK-n | user ask verbatim + git diff <BASE>..HEAD>.
Surfaces/roles/viewports: <…>. Project rules that matter: <3–5 from CLAUDE.md>. Stage order: <S1, S2…>.
Write <Q>/test-basis.md + <Q>/testcases.yml; lint to 0 errors. Handoff: <Q>/handoff/td-<slug>.md.` })
Agent({ subagent_type: "qa-engineer", run_in_background: true, description: "Review tests <slug>",
  prompt: `Mission: cases. Review <Q>/testcases.yml round <n> against <test basis paths>. Read <lint and impact evidence> and return the complete Markdown report.` })
Agent({ subagent_type: "test-engineer", run_in_background: true, description: "Run tests <surface>",
  prompt: `Job: run. Test run <slug>, surface <surface>. TCs: <ids | --grep | "stage Sn P0">. App: <urls/ports, running or start cmd>.
Run ids from <next id>. Defects → <W/build/inbox/<owner>.md (W/inbox/ before 5.3) | <Q>/defects only>. Handoff: <Q>/handoff/tx-<surface>.md.` })
```

## Intake

The test basis starts from an approved task brief (`task.md`, task-brief skill): the user's asks verbatim (A-n → basis `ask`), ACs (AC-n → `ac`), quality bar (Q-n → `quality`, text = the measurable check), keep-working (K-n → `keep`), non-goals (out of scope). Wave mode: the wave's `task.md`, `plan/plan.md` (ACs, stages, Risks, Project rules → `rule` PR-n) and `spec/spec.md` (each `### R-n` → `spec` R-n, every scenario a row of a table or a check in a flow). `wave paths <slug>` prints them. Standalone without `--brief` and with a vague request → `Skill({ skill: "task-brief", args: "<request> --to acceptance-testing" })` first. UI work: the wave's design (`build/design/design.md`, `design/` before 5.3, or the provided design) is test basis too — every screen it names gets `visual:` expectations at the viewports it names.

## Two modes

- **Inside a feature-wave** (`--wave <slug>`, every wave — 5.3 has no tiers): design the test cases as soon as the plan is final, while the build runs (`wave start` does not wait). `wave verify` refuses a stage until a linked QA has ready cases, a clean `qa.mjs lint --ready`, an independent `reviews/review-r<n>.md` citing the current `Cases:` line with `Verdict: APPROVE`, and a current `testcases.md`. Depth follows risk, not size: a one-rule fix may need three cases, a migration many. Before filing a defect, triage the failure: oracle, environment and harness failures go to the test owner or the lead, not to a builder (one wave's 14 QA failures were all of that kind). Test basis = `task.md` + `plan/plan.md` ACs + `spec/spec.md` scenarios + keep-working list + the stage plan's owned paths (`wave paths <slug>`). Each P0 case names its `stage:`. Automation for a stage starts when that stage's gate is `TREE CLEAN`; that stage's P0 cases are its smoke, and `wave verify` refuses the stage until they pass in a collected run. Defects go to the owner's inbox (`build/inbox/<owner>.md`; `inbox/` before 5.3) as a pointer to the BUG file. Run the final suite against the verified integrated build before close: `wave close` requires it for every wave. Use the binding procedure below.
- **Standalone** (dev finished, no wave): test basis = the user's description/ticket + `git diff <BASE>..HEAD` + impact analysis. Ask the user once (AskUserQuestion) only for what the code cannot answer and that passes the ask test, as decision cards (the ask test in task-brief): BASE commit, which roles/accounts exist, out-of-scope areas. Defects go to `defects/` and the report's "Gửi team thi công" section; the user or dev fixes, then tells you.

## Automatic handoff to Feature Wave

In an authorized build a defect goes to the owner of the file: a pointer in its inbox always (that is what a closed session keeps), and a message as well when both are team members; otherwise the lead passes it on. Reproduce, fix and retest without a user handoff. Honor the wave retry limit first. Standalone testing never grants product write access. Never waive defects, lower expectations or invent acceptance.
For new autonomous waves link `qa.mjs init QA_SLUG --wave WAVE_SLUG`. After all stages verify, capture `bid=$(node ~/.claude/skills/feature-wave/scripts/wave.mjs build-id WAVE_SLUG)`. Register the final run before it executes: `qa.mjs start QA_SLUG --run RUN_ID --build-id "$bid"`. Run the complete suite with `QA_RUN=RUN_ID`, collect with `qa.mjs collect QA_SLUG --run RUN_ID`, then `qa.mjs report QA_SLUG`. `wave close` recomputes the result with `qa.mjs status --json` and refuses a failing, unregistered or other-build run, or a report older than the run. On drift, reopen/reverify affected work, register a new run and rerun on the new build. Never relabel earlier results. Smoke, standalone and legacy runs may omit `--build-id`, but every run is registered with `qa.mjs start` first.

## Wave levers (speed · accuracy · coverage) — mandatory

Testing must not add a serial phase after the build. In wave mode the timeline is:

```
plan checked ─┬─ build S1 ──gate──┬─ build S2 ──gate──┬─ … ── step 6 final run ── report
               └─ T1 design + T2 review (parallel)      │                   │
                  regression TCs automated + baseline ──┘ S1 smoke (its P0) └ S2 smoke …
```

- **Shift left:** design and review finish while S1 is being built; regression TCs for existing screens are automated and run first (baseline) before the stage touching them lands.
- **Per-stage smoke = the stage's P0 TCs**, run right after its gate. Defects found there are fixed inside the stage, while the builder still has the context — the cheapest fix there is.
- **Fail fast, file early:** smoke before full; `--max-failures`; each defect filed the moment it reproduces twice, so fixing starts while the run continues.
- **Builders self-verify:** every BUG file carries the exact re-run command; a builder runs it before claiming fixed. This removes most reopen rounds.
- **Selective re-runs:** `qa.mjs select` (confirmation + impact-based regression) after each fix batch; the full suite runs once, on the hand-over build.
- **Accuracy gates:** independent reviewer for the cases; reproduce-twice for defects; the lead looks at P0 evidence; no healing of expected results.
- **Coverage gate:** `qa.mjs lint` — every basis item covered, changed files without an impact item flagged, number of cases and share of P0 printed, a reason asked for above 12 (test-design.md §7).

## Workflow (copy into STATUS and tick)

```
- [ ] T0 Init       qa.mjs init <slug> [--wave <slug>]; profile ok; exit criteria written; BASE recorded
- [ ] T1 Design     test-engineer: test-basis.md + testcases.yml (qa.mjs writes testcases.md); qa.mjs lint → 0 errors
- [ ] T2 Review     qa-engineer → APPROVE (≤2 rounds; then the lead rules); cases status=ready
- [ ] T3 Implement  test-engineer: specs tagged @TC-id; dry run on what exists (per stage in wave mode)
- [ ] T4 Execute    qa.mjs start → smoke (all P0) → qa.mjs start → full run → qa.mjs collect; failures → BUG-n (reproduced twice)
- [ ] T5 Fix loop   fix lands → qa.mjs select → qa.mjs start → confirmation + regression run → collect; repeat
- [ ] T6 Complete   exit criteria met (or user-accepted deviations) → qa.mjs report → stop all agents
```

**T0 Init.** `qa.mjs init <slug>` creates `.qa/<slug>/` (git-excluded) and, once per repo, `.qa/profile.yml` + `.qa/playwright.config.ts`. Fill the profile from the project (CLAUDE.md, Makefile, `.env.example`): base URLs, start commands, health URLs, how to get a logged-in session per role, DB access, test-data prefix, cleanup. Then `bash ${CLAUDE_SKILL_DIR}/scripts/pw-setup.sh` (pinned Playwright into `.qa/node_modules`, never into the workspace or a scratchpad that disappears). Record in STATUS: mode, BASE, surfaces, roles, viewports, exit criteria (defaults below, edit only with reason).

**T1 Design** — see `test-design.md`. Every basis item gets an ID (AC-n, A-n, Q-n, K-n, IMP-n, PR-n project rules, RISK-n, R-n rules of spec/spec.md). Impact analysis comes from the real code graph (`codegraph explore` callers of changed symbols → routes/screens/APIs), never from guessing. `qa.mjs lint` must report 0 errors before review.

**T2 Review** — see `test-review.md`. The reviewer did not write the cases. REVISE findings → designer fixes in place → re-review only the delta. Cap 2 rounds. To let the user look at the plan before execution: `qa.mjs report <slug> --plan` (optional; the user did not ask to approve each case).

**T3–T5** — see `test-execution.md`. Smoke before sweep. A test that is green while the screen shows the defect is a FAIL. An executor may repair a locator or a wait ("healing"); it may never change an `expected` to make a test pass — that is a test-case change: designer edits, reviewer approves, change log line.

**T5 fix loop.** For each fix: `qa.mjs select <slug> --since <fix-commit-or-BASE>` prints the TCs to re-run (the defect's TCs = confirmation; TCs whose impact items touch the changed files or that share a basis item = regression) and the `--grep` pattern. Register a new run (`qa.mjs start`), re-run, collect, update the BUG status. A defect reopened 3 times → stop routing it, tell the user with the evidence.

**T6 Complete** — see `test-report.md`. `qa.mjs report <slug>` builds `report.html` (self-contained, evidence linked relatively). In wave mode the report includes the build summary from the wave's STATUS. Tell the user: verdict, counts, open defects, residual risks, report path.

## Exit criteria (defaults — edit in STATUS only with a reason)

1. Every test basis item is covered by ≥1 `ready` TC (`qa.mjs lint` coverage 100%).
2. 100% of P0 TCs PASS on every viewport they list (test point = TC × viewport), each in the latest registered run that covered it, on the final build; ≥95% of P1 PASS, and none of the failing ones covers a P0 criterion. A result for an older version of the case (steps, expected, viewports, data, role or surface changed) is stale: re-run it, never relabel it.
3. 0 open defects of severity S1/S2. S3/S4 may stay open only as `deferred` with the user's verbatim OK in the defect's `user_ok:` field. What a P0 AC must refuse is shown by a passing case: the one its basis row names (`negative: "TC-… row 3"`), else its negative or security case, whatever its own priority.
4. No unexplained console errors or HTTP 5xx during P0 flows.
5. Every PASS has evidence (screenshot and/or DOM/DB/network excerpt) from the run that is reported, and every evidence file it names exists. Every row of a case's `data:` table ran, one `test.step('row 1: …')` each.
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
