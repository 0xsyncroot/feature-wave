# Lead-only ledger

Run from the repo root, or from the parent folder of a wave that spans several repos (see Multi-repo waves); the CLI also finds the wave from a child repo. Define `wave() { node "$HOME/.claude/skills/feature-wave/scripts/wave.mjs" "$@"; }` in the same shell as each example, or invoke the script by absolute path. Use `wave <command> --help`. W is .wave/<slug>. Wave paths follow `wave paths SLUG` (team-protocol.md "Durable state"): examples use the layout of waves started with 5.3, with the flat path of an older wave in parentheses. Use one writer. Only the CLI updates wave.json and the marked block of STATUS. Preserve narrative decisions and the baseline in STATUS, ownership rules in BRIEF, verbatim requests in ASKS and the AC text in the technical spec `plan/plan.md` (`spec.md`). No secrets in CLI arguments or evidence. The CLI checks structure, paths and hashes. It cannot attest a human decision, test truth or access to an agent.

## Review policy and runtime

New ledgers default to auto. Pass `wave init SLUG --manual` with a user-approved brief for stage-by-stage review. Existing ledgers without review_mode remain manual. `wave status` shows the effective policy. `wave next SLUG` emits actions as JSON. Follow [autonomous.md](autonomous.md) for routing and repair. Record the actual user reply only for a user decision.
Auto verification releases its files and unlocks dependents immediately. Manual mode requires `wave accept SLUG S1 --quote "$reply"` after verification. In auto mode a person's acceptance comes after close, as UAT (below). No acceptance is inferred from a successful test.

## Plan and assign

For one lead-owned stage with no UI, samples or UNKNOWN rows use `wave init SLUG --fast FILE ...` to register S1 with all brief ACs in one call; check the plan, design the test cases, then `wave start SLUG S1`. List checks and dependencies among the files or use the separate plan flow when ownership differs.

Example for a multi-screen UI with an established system and no explicit sample gate. Replace names and numeric estimates with actual values. Omit unknown estimates or an unset budget.

```sh
wave init inbox-ui --estimate 12 --budget 20
wave plan inbox-ui S1 --ac AC-1 --inputs package.json src/tokens.ts --screens inbox-390 inbox-1440 --pilot
wave assign inbox-ui S1 frontend-inbox src/inbox.tsx tests/inbox.test.ts --role frontend-engineer
wave plan inbox-ui S2 --ac AC-2 --screens detail-390 --after S1 --because "S1 is the UI pilot"
wave assign inbox-ui S2 lead src/detail.tsx
wave check-spec inbox-ui                      # then the plan check when its condition holds
wave start inbox-ui S1                        # the build starts; the first start is the trace baseline
qa.mjs init inbox-ui --wave inbox-ui           # meanwhile the test cases: design, qa.mjs lint (T0–T1)
wave trace inbox-ui plan --reason "S2 keeps the old export; the review found a caller" --ids AC-2   # a change during the build
wave trace inbox-ui tasks --reason "no task touches the export" --no-change                         # each file below, in order
wave verify inbox-ui S1 …                     # refuses until the cases are ready and S1's P0 cases pass
```

- Init runs final brief lint, wave-init and seed. Add --release at init for a release. The direct route runs outside the ledger. For pre-upgrade waves without wave.json use legacy STATUS, ASKS and handoffs through close. Never initialize over an existing active wave.
- Plan stages in dependency order. Use concrete repo-relative files, including new and deleted paths. Each assign replaces that owner's list. Include dependency, contract, test, lock, config and dataset inputs. Never assume a partial fingerprint covers all of CI. Check for unlisted changed files and update the plan. Replanning an unstarted stage resets its owners. Use `wave reopen inbox-ui S1 --reason '...'` before changing active or accepted scope. It invalidates dependent stages too. Reconcile active agents first. Keep approved task.md immutable. Rebrief changed scope.
- For a non-UI change omit --screens and --pilot. For a sensitive destructive action use `wave consent SLUG --quote '...'` only after authorization of this exact spec (the consent is bound to the spec hash).{{enterprise: The brief needs no approval for it; each step is authorized after the plan check, quoting the standing authorization line (gates.md).}} For a sample gate use `wave approve SLUG S1 --sample evidence/checks/sample.md --quote '...'` (`evidence/sample.md`). All evidence paths except final QA are relative to W. For an explicit user decision only, record the original quote once per covered stage. For auto UI with provided/system sources, record `wave design-check SLUG S1 --review evidence/review/design-S1.md` (`review/`) instead. Use --design-review at plan time for significant single-screen UI changes. Such stages and pilots require --review evidence/review/design.md at approval. Recheck refs after edits. For non-UI work without a sample, skip both commands.
- Call `wave start SLUG S1` before building. For a blocker inspect `wave status SLUG`, resolve its cause and retry. After a closed session or a limit: `wave list --open`, then `wave resume SLUG` (every builder: done, unfinished with its next task, to repair; open findings; next command) and recovery.md. Only remove a stale empty .wave-lock directory after confirming no writer exists. Reconcile wave.json with the STATUS block after interruption.

## Assigning engineers

Run `wave roles` for the registry. The owner is a stable label such as frontend-inbox or backend-export. Put options after the file list. `wave assign SLUG S1 backend-export src/export.ts --role backend-engineer` registers a builder. Omission of --role selects the Software Engineer fallback. Every builder is a member of the agent team when the session has Agent Teams; `wave mission` decides it. `--team` or `--no-team` fixes it by hand; repeat the intended flags on reassignment. A lead assignment takes none. Advisory and review roles have no builder ownership.
After start, `wave mission SLUG S1 backend-export` prints a partial Agent call. Append the real size, code map, ACs and commands from prompts.md before dispatch. Preserve the Owner and Assigned files lines verbatim. The CLI maintains the wave:owners block in BRIEF §2. Keep handwritten grants outside that block. Reconcile any conflicting legacy rows before dispatch. Use actual runtime IDs for ordinary subagents. Older active ledgers without dispatch metadata keep their named software-engineer launch convention until replanned. No migration of prior accepted stages. `wave cost` records by-role usage where transcripts identify the type. Do not attribute a whole stage return to an individual engineer without evidence.

## Proof and user decisions

```sh
wave design-check inbox-ui S1 --review evidence/review/design-S1.md
wave start inbox-ui S1
env_id='node22-linux/chromium-1248/seed-v7'
before=$(wave snapshot inbox-ui S1 --env "$env_id")
# Run actual merged CI now; it cites `Snapshot: $before`. Stop on errors.
wave stage-check inbox-ui S1 --env "$env_id" --run "npm run dev, http://localhost:4801, account qa-1, seed v7"  # prints the Workflow call: reviews and audit
wave stage-check inbox-ui S1 --save "$result_file"  # writes the review reports, names what is missing
wave verify inbox-ui S1 --snapshot "$before" --env "$env_id" --ci evidence/checks/ci-S1.md --p0 evidence/checks/p0-S1.md --audit evidence/audit/S1-r1.md
wave next inbox-ui
```

Before 5.3 the same files are `review/design-S1.md`, `evidence/ci-S1.md`, `evidence/p0-S1.md` and `audit/S1-r1.md`.

- Before snapshot ensure the environment key names runtime, flags, browser, CI command revision and dataset revision. Compare with the actual environment again before verify and accept. On drift, restart from snapshot. Preserve CI command, exit and log pointers with a standalone `Result: PASS` only after observed success. For auto waves include exactly one standalone `Result: PASS` in the separate P0 file after a passing run. P0 evidence names each flow, real data state, observed result and trace or log, plus one `Level: E<n>` line and one `Data:` line (data and environment used). `wave verify` requires the stage minimum. At E3 or above it rejects a `Data:` line naming mock, stub, fake, fixture or dummy data (also "giả lập", "dữ liệu giả"); representative synthetic data through the real app is fine. Include any justified n/a. Independent audit needs one line `AC-1 | MET | evidence` per criterion, one `K-n | MET | evidence` row per keep-working item, a line `Snapshot: <sig>` and `## Verdict: PASS`. The CI and P0 evidence files also carry `Snapshot: <sig>`. Final sheets live at W/evidence/compare/S1/<screen>-<width>.png (W/compare/). Preserve metrics alongside. Keep builder sheets under W/work/scratch/<builder>/ (W/scratch/).
- Reviews are bound to the build they checked. `sig` is the output of `wave snapshot SLUG Sn --env <env>`; the lead gives it in each mission. The code review, the security review, the performance evidence (`W/evidence/checks/perf-Sn.md`, before 5.3 `W/evidence/perf-Sn.md`) and the audit each carry the line `Snapshot: <sig>` on its own (no bullet, no backticks). `wave verify` counts only rounds that cite the current sig, and every such round must say PASS: code, security and perf rounds whatever the route or `## Risks`, and every audit file under W/evidence/audit (W/audit) that cites the sig. A round needs exactly one `Snapshot:` line with the full sig; none, an empty one or two different ones are refused. Changing a stage's AC rows in the technical spec after verify makes it stale. A new review or audit file after verify (a new round) makes the stage stale: verify again. Audit files named for the stage (`W/evidence/audit/S1-r2.md`, `W/evidence/audit/S1/…`) count as rounds too and need the line. A failed round on an earlier build is a repair round: log it with `wave retry` (autonomous.md) before the next `wave snapshot`, or snapshot and verify refuse. `wave report` shows `UAT OPEN · not closed` until close. `wave diff SLUG` prints the product diff since BASE for reviewers.
- Record a rejection with `wave return SLUG S1 --quote '...'`, address feedback, start again and reverify. After close, `return` reopens the same wave (UAT below). A new approval is needed only for changed design or sample scope. Reconcile any later edits to accepted paths, including shared inputs, before closing. Review raw evidence even on a green ledger.

## Evidence levels

| Level | Meaning |
| --- | --- |
| E0 | Claim only: an agent says it works |
| E1 | Static: read, typecheck, lint, unit test with mocks or fixtures |
| E2 | Integration: the real handler or service runs on test data; external systems may be doubles |
| E3 | Real app: the running app end to end (browser, API, job) on representative data in a safe environment. Synthetic data is fine when representative; no mocked or faked part |
| E4 | Target: observed in the target environment (production-like staging, or after an authorized release) |

P0 needs E3 by default (`evidence.p0_min_level`). Lower it for one stage only when you tried the real path and it cannot run (a disposable local database or service counts as real). Known at the plan: `wave plan SLUG S1 --ac AC-1 --p0-level 2 --limit 'vendor sandbox unavailable'`. Found while the stage runs: `wave limit`, below. The close report lists each stage's level and limit as residual risk. A limit no longer counts once the stage is verified at E3 or above. A level is a claim about the run, so the QA engineer checks it against the trace.

### When this environment cannot run a test

It is never a reason to stop the wave, and never a pass. In this order:

1. **Repair the environment yourself**: start the service, a disposable local database or container, seed data, another runner or port. Log each failed attempt: `wave retry SLUG Sn --failure ID --class infra` (at most `autonomy.env_retries`).
2. **It still does not run: record it once and go on.** `wave limit SLUG Sn --level 2 --tried "<what you ran and what it answered>" --needs "<what must be there>" --evidence <log>`. It works on a running stage, needs no reopen, and frees a stage that environment retries put on hold. In a destructive wave going on without the real run is the person's decision: add `--quote "<their words>"`.
3. **Run everything else** at the level this environment reaches. Each test case that cannot run gets a `blocked` row with `actual:`, `needs:` and an evidence file (acceptance-testing, test-execution.md §3). The next stages start as usual.
4. **Need access or money for it?** Ask with one card, and work on meanwhile.

What stays strict: a case that ran and failed stays a failure, also when a later run is blocked; at least one P0 case must have passed; a `blocked` row without its reason and file counts as a failure. The hand-off names these cases first ("Not tested here"), the state is `VERIFIED · limits`, never `READY_FOR_UAT`, and `wave released` refuses until they ran on this build.

## Repair classes

`wave retry SLUG S1 --failure ID --class impl|harness|solution|requirement|infra|evidence` prints where the failure goes back to. Several findings of one build are one round: `--failure ID1,ID2`; an ID that comes back in the next round counts as the same failure. `impl`, `harness`, `solution` and `requirement` count toward `fix_rounds` (up to `autonomy.max_fix_rounds` with measured `--progress`; the same failure twice without progress stops). `infra` and `evidence` count toward `autonomy.env_retries` and then lead to `wave limit` (`infra`) or to a diagnosis of what keeps changing the build (`evidence`). A held stage goes on with `wave unblock SLUG Sn --lead "<another approach>" --evidence <diagnosis file in the wave>` (once per stage, automatic mode) or with `--quote "<the person's words>"`. The report counts failures by class.

A `requirement` failure changes what was approved, so the brief changes too. With Phase A: fix the requirement `concept/req.md` (`req.md`), then the behaviour spec `spec/spec.md`, through front.md "Feedback at Gate 2" (storyboard and prototype when the screen is drawn, review round, a new Gate 2 record), compile `task.md` again with the new `Concept:` line and STATUS. Without Phase A: the user's words in STATUS. Then `wave rebrief SLUG --reason "<what changed>"` checks the brief, refuses the old STATUS or a changed Destructive, Front or UI line, and reopens the stages whose criteria changed (with their dependents). `start`, `verify` and `close` refuse a requirement or prototype (`concept/prototype.html`, `prototype.html`) that differs from the `Concept:` line.

## Multi-repo waves

When the wave root is a plain folder that holds several git repos (for example `api/`, `web/`, `ai/`), init records each child repo's HEAD and dirty count. `wave status` prints one `git -C <repo> diff <BASE>` per repo; the QA engineer diffs each one and checks untracked files with `git -C <repo> status --porcelain`. Assign files with their repo prefix (`api/src/x.ts`). Commands run from a child repo find the parent wave. The close check lists changed files per repo against that repo's BASE.

## Cost and quality

- `wave cost SLUG SESSION_ID ... --remaining 4` takes the complete session set and an optional new estimate for unfinished work in USD. Only use a relevant transcript, deduplicate sessions, disclose mixed-session estimates. API rates in policy.json are local estimates, not billing. Flag budgets at the policy warning fraction. If the user set a hard limit pause before exceeding it. At the limit the CLI blocks starts and dispatch. In-flight spend requires separate runner controls. Without transcript access report cost unavailable.
- `wave miss SLUG layout --quote "$complaint" --test 'tests/long-copy.spec.ts'` works before and after close. For each complaint reproduce it, correct the test that should have caught it or add one when none covers it (acceptance-testing test-design.md §9), and rerun. Append a privacy-safe case to evals/quality-misses.md and brief issues to task-brief/evals/retro.md. For recurring issues compare against prior cases and test the proposed rule against both positive and negative examples. Do not silently rewrite shared skills.
- ASKS rows end in `· done · evidence-path` for each original ask. Additional out-of-scope items may use `· parked · reason` with explicit deferral. `wave report SLUG` previews the report. `wave close SLUG` writes W/report.md (Close checks below).
- Reviews keep one file per round (`-r1`, `-r2`, …) and are never overwritten or deleted: the retro cites them. In layout 2 every wave command rewrites `W/evidence/INDEX.md` from them: rounds, the round that counts, whether it covers the files as they are now, and what each refused round asked to fix. Read it first and open only the round it names. It informs; start, verify and close still do the refusing.
- Review recorded approval and return events (not every chat message), elapsed time, estimated cost per accepted ask, verified stages, actual first-pass accepts, user returns and misses across comparable scopes. Use wave policy to inspect slice size, repair rounds and local rates.

## Final QA and observed releases

QA is bound to the build by registration. Every wave (before 5.3: tier L, release or hand-over). Each stage's P0 cases ran as its smoke before `wave verify`; the final run covers every ready case on the delivered build. Its P0 cases always run again, on the build as it stands. Another case is taken over when it passed before and nothing it depends on has changed since: the wave's files, the environment (`--env`), the case, its test and the helpers. After a repair of a product file everything runs again; after a repair of one test, that case. `qa.mjs start --build-id` names what is left or what changed, `collect` takes the rest over. `wave build-id` names changed files no stage owns: say first whose they are (`wave scope`, or declare them). Start it once, after the last repair of the reviews and the audit:

```sh
qa.mjs init QA_SLUG --wave SLUG                       # links the QA dir to the wave
bid=$(wave build-id SLUG)                            # after every stage verifies
qa.mjs start QA_SLUG --run r05-final --build-id "$bid"  # register BEFORE running: order, build, case versions
# run Playwright with QA_RUN=r05-final and/or write runs/r05-final/manual.yml
qa.mjs collect QA_SLUG --run r05-final                # refuses results produced before registration
qa.mjs report QA_SLUG
wave close SLUG --qa .qa/QA_SLUG/report.html --demo "<how a person opens this build; no secrets>"
```

- A failing registered run is a defect: `wave reopen` the stage that owns the fix, `wave start`, `wave retry SLUG Sn --failure "QA_SLUG RUN <case>" --class impl`, fix, verify, then a new run. `close` refuses a failing run no retry names, so repair limits and the retro see QA defects.
- Run order is registration order, so a late collect of an older run cannot hide a newer failure. A new execution needs a new run ID. A changed build needs a new run.
- `--qa` is recomputed with `qa.mjs status --json` for every wave, never read from the HTML. It must pass, its latest run must be registered and for this build (manual mode too), and report.html must be regenerated after that run (`<meta name="qa-run">`). Every QA dir linked to the wave (`qa.mjs init --wave`, or a registered run that names it) that has any run must have its last run for this build registered, collected and passing, with nothing pending, even without `--qa`. Later runs may only be passing runs for no build (a smoke); the verdict is taken as of the build's own run, so a smoke never fills a test point the build run missed. report.html must come from `qa.mjs report` of that QA dir and build (`qa-slug`, `wave-build` meta).
- The release flag requires QA only. After a separately authorized and observed successful deployment, save a single `Target: TARGET` line, revision, build ID, observed checks and a single `Result: PASS` line in W/evidence/checks/deploy.md (W/evidence/deploy.md). Record with `wave released SLUG --target TARGET --evidence evidence/checks/deploy.md --quote "$actual_authorization"`. This records evidence only and never deploys.

## Close checks

- Keep working: each `K-n` of task.md is a Verification row `K-n | verify: … | stage` in the plan (the behaviour stays in task.md), and a stage audit has a row `K-n | MET | evidence`.
- Changed files: every file changed since BASE in each repo (diff and untracked) must be declared by a stage. If the wave depends on it, `wave reopen`, add it with `wave plan --inputs`, and verify again. If it is unrelated: `wave scope SLUG FILE… --reason "<why unrelated>"`. The reason is bound to the file's hash; if the file changes again, explain it again. Files dirty before init are ignored while unchanged. A file owned by another wave is named, not exempted. Without git the check is unavailable: a limit, not a block.
{{enterprise:- Approved spec: init, start, verify and close refuse a technical spec that differs from the version the plan review cites (`Spec: <sha256>` from `wave check-spec`), unless new dated Change log lines were added.}}
- `--demo "<how to open it>"` or `--uat-none "<why nothing to try>"`, not both.

## Retro

An after-action review of the wave. The events are written down **when they happen**; the lessons are drawn from them before `wave close`. Never from memory.

1. **The script adds the row.** `W/retro.md` gets one row per event at the moment the ledger records it: each repaired failure (a single infra or evidence retry is not one; a repeat is), each environment limit, return, complaint (`wave miss`) and block, each Phase A review round after the first, each later round of the design review, intent check or plan check that followed a refusal (layout 2), each decision a person made. One more round of the same failure updates its row. `wave retro SLUG` lists them at any time.
2. **You explain it while you know it**: expected, actual, why (the contributing cause, never a person or agent to blame) and evidence (a file). Three steps wait for it:

   | Step | Rows it waits for |
   | --- | --- |
   | `wave start` | what happened before the build: intent, requirement, prototype, design and plan rounds, a person's decisions, a rebrief |
   | `wave verify Sn` | repairs, limits, holds and returns of that stage |
   | `wave close` | the rest: QA failures, complaints, and a lesson row for every event |

   `wave mission` gives the explained rows to the next builder, so the same wave does not repeat them. Waves started before 6.3 fill all rows at close.
3. **Draw lessons at close.** A lesson passes three tests: significant (its event cost a repair, a block, a return or a correction), valid (its source file shows it) and applicable (a later wave on this product can act on it). Write it as one line `situation → what to do`, at most 200 characters, without this wave's IDs. Op: `ADD <group>` (a new group: `ADD <group>: <one-line summary>`), `EDIT lessons.md:<n>` when a lesson already says much the same, `CONFIRM lessons.md:<n>`, `OUTDATE lessons.md:<n>` with the evidence, `SKILL` for a defect of the skill itself (listed in report.md for the maintainer; the skill changes only when it reproduces on two products), or `NONE` with the reason (one-off, environment, already covered). Every event has at least one row.
4. Name the product's knowledge folder on the `Pack:` line ([packs.md](packs.md); a product without one gets `~/.claude/packs/<product>`), then run `node ${CLAUDE_SKILL_DIR}/scripts/phase-a.mjs lessons apply W`. It applies the rows as small edits, never a rewrite; it also confirms the lessons discovery marked `applies`, archives those marked `outdated` and those unconfirmed for 180 days, refuses an ADD that repeats an existing lesson, and writes `Applied:` into retro.md.
5. `wave retro SLUG` prints `Retro: done` when nothing is missing.

## UAT after close

Nobody waits for it. After close `wave status` shows one state:
- `READY_FOR_UAT`: every stage at E3 or above, no limit, changed-file check clean, `--demo` given.
- `VERIFIED · limits: …`: what keeps it from READY_FOR_UAT.
- `STALE`: the delivered build changed after close, or a linked QA run after the delivered one failed (accept refuses too). Return, verify and close again; `wave list --awaiting-uat` leaves it out.
- `CLOSED · UAT n/a`: closed with `--uat-none`.

The lead sends one invitation of at most 15 lines (gates.md says where): build ID (12 chars), how to open it, where the role or account is (never a secret), 3–5 plain-language scenarios (one per ask, plus one keep-working flow on old data), limits, and how to answer: "Đạt" / "Chưa đạt: did what, expected what, saw what" / "Không thử được: missing what".

Only a person's reply is recorded, verbatim. No agent records acceptance itself. The CLI cannot tell who typed a quote: like every human decision in the ledger, this is a trust limit the lead keeps.
- "Đạt": `wave accept SLUG all --quote "<verbatim>" [--build <12 chars>]`. A reply about another build is kept as history, not ACCEPTED. It refuses when the files changed after close: verify and close again, then invite again.
- "Chưa đạt": `wave return SLUG Sn --quote "<verbatim>"` reopens the same wave and keeps the delivered round as history. Broken old behaviour also gets `wave miss`. Fix, verify, close, then invite a retest of the affected scenarios only (`qa.mjs select`).
- `wave list --awaiting-uat` prints the waves waiting for a person. The report shows `UAT <state> · UAT rounds · human acceptances · accepted on the first round`.
