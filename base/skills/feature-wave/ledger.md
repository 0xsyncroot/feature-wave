# Lead-only ledger

Run from the repo root, or from the parent folder of a wave that spans several repos (see Multi-repo waves); the CLI also finds the wave from a child repo. Define `wave() { python3 -I "$HOME/.claude/skills/feature-wave/scripts/wave" "$@"; }` in the same shell as each example, or invoke the script by absolute path. Use `wave <command> --help`. W is .wave/<slug>. Use one writer. Only the CLI updates wave.json and the marked block of STATUS. Preserve narrative decisions and the baseline in STATUS, ownership rules in BRIEF, verbatim requests in ASKS and the AC text in spec.md. No secrets in CLI arguments or evidence. The CLI checks structure, paths and hashes. It cannot attest a human decision, test truth or access to an agent.

## Review policy and runtime

New ledgers default to auto. Pass `wave init SLUG --manual` with a user-approved brief for stage-by-stage review. Existing ledgers without review_mode remain manual. `wave status` shows the effective policy. `wave next SLUG` emits actions as JSON. Follow [autonomous.md](autonomous.md) for routing and repair. Record the actual user reply only for a user decision.
Auto verification releases its files and unlocks dependents immediately. Manual mode requires `wave accept SLUG S1 --quote "$reply"` after verification. Auto mode can record actual acceptance later, including after close. No acceptance is inferred from a successful test.

## Plan and assign

For one Standard lead-owned change with no UI or sample use `wave init SLUG --solo FILE ...` to start S1 with all brief ACs in a single call. List checks and dependencies among the files or use the separate plan flow when ownership differs.

Example for a multi-screen UI with an established system and no explicit sample gate. Replace names and numeric estimates with actual values. Omit unknown estimates or an unset budget.

```sh
wave init inbox-ui --estimate 12 --budget 20
wave plan inbox-ui S1 --ac AC-1 --inputs package.json src/tokens.ts --screens inbox-390 inbox-1440 --pilot
wave assign inbox-ui S1 frontend-inbox src/inbox.tsx tests/inbox.test.ts --role frontend-engineer
wave plan inbox-ui S2 --ac AC-2 --screens detail-390 --after S1
wave assign inbox-ui S2 lead src/detail.tsx
```

- Init runs final brief lint, wave-init and seed. Add --release at init for release or hand-over. Quick runs outside the ledger. For pre-upgrade waves without wave.json use legacy STATUS, ASKS and handoffs through close. Never initialize over an existing active wave.
- Plan stages in dependency order. Use concrete repo-relative files, including new and deleted paths. Each assign replaces that owner's list. Include dependency, contract, test, lock, config and dataset inputs. Never assume a partial fingerprint covers all of CI. Check for unlisted changed files and update the plan. Replanning an unstarted stage resets its owners. Use `wave reopen inbox-ui S1 --reason '...'` before changing active or accepted scope. It invalidates dependent stages too. Reconcile active agents first. Keep approved task.md immutable. Rebrief changed scope.
- For a standard non-UI change omit --screens and --pilot. For a sensitive destructive action use `wave consent SLUG --quote '...'` only after authorization of this exact spec. For a sample gate use `wave approve SLUG S1 --sample evidence/sample.md --quote '...'`. All evidence paths except final QA are relative to W. For an explicit user decision only, record the original quote once per covered stage. For auto UI with provided/system sources, record `wave design-check SLUG S1 --review reviews/design-S1.md` instead. Use --design-review at plan time for significant single-screen UI changes. Such stages and pilots require --review reviews/design.md at approval. Recheck refs after edits. For non-UI work without a sample, skip both commands.
- Call `wave start SLUG S1` before building. For a blocker inspect `wave status SLUG`, resolve its cause and retry. For recovery use `wave resume SLUG` and recovery.md. Only remove a stale empty .wave-lock directory after confirming no writer exists. Reconcile wave.json with the STATUS block after interruption.

## Assigning engineers

Run `wave roles` for the registry. The owner is a stable label such as frontend-inbox or backend-export. Put options after the file list. `wave assign SLUG S1 backend-export src/export.ts --role backend-engineer` registers an ordinary subagent. Omission of --role selects the Software Engineer fallback. Include --team only for necessary direct communication. Repeat the intended flags on reassignment. A lead assignment takes neither flag. Advisory and review roles have no builder ownership.
After start, `wave mission SLUG S1 backend-export` prints a partial Agent call. Append the real size, code map, ACs and commands from prompts.md before dispatch. Preserve the Owner and Assigned files lines verbatim. The CLI maintains the wave:owners block in BRIEF §2. Keep handwritten grants outside that block. Reconcile any conflicting legacy rows before dispatch. Use actual runtime IDs for ordinary subagents. Older active ledgers without dispatch metadata keep their named wave-builder launch convention until replanned. No migration of prior accepted stages. `wave cost` records by-role usage where transcripts identify the type. Do not attribute a whole stage return to an individual engineer without evidence.

## Proof and user decisions

```sh
wave design-check inbox-ui S1 --review reviews/design-S1.md
wave start inbox-ui S1
env_id='node22-linux/chromium-1248/seed-v7'
before=$(wave snapshot inbox-ui S1 --env "$env_id")
# Run actual merged CI and independent audit now. Stop on errors.
wave verify inbox-ui S1 --snapshot "$before" --env "$env_id" --ci evidence/ci-S1.md --p0 evidence/p0-S1.md --audit audit/S1-r1.md
wave next inbox-ui
```

- Before snapshot ensure the environment key names runtime, flags, browser, CI command revision and dataset revision. Compare with the actual environment again before verify and accept. On drift, restart from snapshot. Preserve CI command, exit and log pointers with a standalone `Result: PASS` only after observed success. For auto waves include exactly one standalone `Result: PASS` in the separate P0 file after a passing run. P0 evidence names each flow, real data state, observed result and trace or log, plus one `Level: E<n>` line and one `Data:` line (data and environment used). `wave verify` requires the stage minimum and rejects mock, synthetic or fixture data at E3 or above. Include any justified n/a. Independent audit needs one line `AC-1 | MET | evidence` per criterion and `## Verdict: PASS`. Final sheets live at W/compare/S1/<screen>-<width>.png. Preserve metrics alongside. Keep builder sheets under W/scratch/<builder>/.
- Record a rejection with `wave return SLUG S1 --quote '...'`, address feedback, start again and reverify. A new approval is needed only for changed design or sample scope. Reconcile any later edits to accepted paths, including shared inputs, before closing. Review raw evidence even on a green ledger.

## Evidence levels

| Level | Meaning |
| --- | --- |
| E0 | Claim only: an agent says it works |
| E1 | Static: read, typecheck, lint, unit test with mocks or fixtures |
| E2 | Integration: the real handler or service runs on test data; external systems may be doubles |
| E3 | Real app: the running app end to end (browser, API, job) on representative data in a safe environment |
| E4 | Target: observed in the target environment (production-like staging, or after an authorized release) |

P0 needs E3 by default (`evidence.p0_min_level`). Lower it for one stage only when the real path cannot run, and say why: `wave plan SLUG S1 --ac AC-1 --p0-level 2 --limit 'vendor sandbox unavailable'`. The close report lists each stage's level and limit as residual risk. A level is a claim about the run, so the auditor checks it against the trace.

## Repair classes

`wave retry SLUG S1 --failure ID --class impl|harness|solution|requirement|infra|evidence` prints where the failure goes back to. `impl`, `harness`, `solution` and `requirement` count toward `fix_rounds` (up to `autonomy.max_fix_rounds` with measured `--progress`; the same failure twice without progress stops). `infra` and `evidence` count toward `autonomy.env_retries` and stop with an environment blocker. The report counts failures by class.

## Multi-repo waves

When the wave root is a plain folder that holds several git repos (for example `api/`, `web/`, `ai/`), init records each child repo's HEAD and dirty count. `wave status` prints one `git -C <repo> diff <BASE>` per repo; the auditor diffs each one and checks untracked files with `git -C <repo> status --porcelain`. Assign files with their repo prefix (`api/src/x.ts`). Commands run from a child repo find the parent wave.

## Cost and quality

- `wave cost SLUG SESSION_ID ... --remaining 4` takes the complete session set and an optional new estimate for unfinished work in USD. Only use a relevant transcript, deduplicate sessions, disclose mixed-session estimates. API rates in policy.json are local estimates, not billing. Flag budgets at the policy warning fraction. If the user set a hard limit pause before exceeding it. At the limit the CLI blocks starts and dispatch. In-flight spend requires separate runner controls. Without transcript access report cost unavailable.
- `wave miss SLUG layout --quote "$complaint" --test 'tests/long-copy.spec.ts'`. For each complaint reproduce, add a project regression or a precise manual check and rerun. Append a privacy-safe case to evals/quality-misses.md and brief issues to task-brief/evals/retro.md. For recurring issues compare against prior cases and test the proposed rule against both positive and negative examples. Do not silently rewrite shared skills.
- ASKS rows end in `· done · evidence-path` for each original ask. Additional out-of-scope items may use `· parked · reason` with explicit deferral. `wave report SLUG` previews the report. `wave close SLUG` writes W/report.md. Include `--release --qa .qa/SLUG/report.html` for hand-over and release, or `--qa` for Full. Use the actual passing HTML generated by qa.py report. Confirm the run belongs to this build independently. Review recorded approval and return events (not every chat message), elapsed time, estimated cost per accepted ask, verified stages, actual first-pass accepts, user returns and misses across comparable scopes. Use wave policy to inspect ceilings and local rates.

## Full QA and observed releases

For autonomous Full, release or hand-over, initialize the QA run with `qa.py init QA_SLUG --wave SLUG`. Capture `bid=$(wave build-id SLUG)` after every stage verifies and before the final suite. Pass `--build-id "$bid"` to `qa.py collect QA_SLUG --run RUN_ID` for that new run. Generate `qa.py report QA_SLUG`. Close with `wave close SLUG --qa .qa/QA_SLUG/report.html` (add `--release` for release or hand-over). Missing or mismatched build IDs fail closed. Re-run after drift. QA IDs bind declared inputs, not arbitrary files. Keep declared inputs complete.
The release flag requires QA only. After a separately authorized and observed successful deployment, save a single `Target: TARGET` line, revision, build ID, observed checks and a single `Result: PASS` line in W/evidence/deploy.md. Record with `wave released SLUG --target TARGET --evidence evidence/deploy.md --quote "$actual_authorization"`. This records evidence only and never deploys.
