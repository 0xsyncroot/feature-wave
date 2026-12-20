# Feature Wave

**Claude Code skills for an AI-native SDLC.** The agent agrees on intent and a clickable prototype first, then plans, builds and verifies on its own. Built on Anthropic's [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook). Ships as a **solo** edition for one developer and an **enterprise** edition with PO gates on pull requests.

[![npm](https://img.shields.io/npm/v/feature-wave)](https://www.npmjs.com/package/feature-wave) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/0xsyncroot/feature-wave/blob/main/LICENSE) [![GitHub](https://img.shields.io/badge/GitHub-0xsyncroot%2Ffeature--wave-181717?logo=github)](https://github.com/0xsyncroot/feature-wave) ![Claude Code](https://img.shields.io/badge/Claude%20Code-skills-d97706)

> Unofficial community project. Not affiliated with or endorsed by Anthropic.

| **Enterprise** (this page) | [Solo](https://github.com/0xsyncroot/feature-wave/blob/main/SOLO.md) |
|---|---|

## Why

Coding agents rarely fail because they write bad code. They fail because they build the wrong thing: they guess what the request means, forget a business rule or invent a screen nobody uses. Feature Wave settles the cheap decisions first, before any code (who settles them depends on the edition):

1. **Intent.** Did the agent understand the problem and the goal?
2. **Concept and prototype.** Is the proposal right, and does the scenario work on the product's real screens?

Everything after that runs autonomously: plan, build, verify, repair and hand-off.

**One rule holds every stage together: each stage writes a file, and the next stage starts only after a gate on that file.** Where a script can decide, the gate is a script and it blocks. Where only judgment can decide, the gate is an independent reviewer in a fresh context, given the script output so it does not re-check it. The agent that wrote a file never grades it.

## Enterprise: two PO gates, then automatic

Teams with a product owner and a Git server. A person approves exactly two things, the ones an agent cannot judge, and both are PR merges in the intents repo. Everything after Gate 2 is automatic and checked by the agent team.

![Enterprise swimlane. Columns: the agent doing the work, script checks, AI reviewer, product owner. Each stage hands its file to a script check and an AI reviewer; a failure goes back to the agent. After stage 2 and stage 3 the product owner merges a PR (Gate 1, Gate 2). Stages 4 to 6 are automatic. The result is a draft PR per repo](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/0-enterprise.svg)

- **Gate 1 · PO.** The agent opens a PR in the intents repo with a 5-line summary of the problem and each open question with its options as checkboxes. The PO ticks options and either asks for changes (the agent revises the same PR) or merges. The requester may answer the questions in the session first; those answers stay proposals until the PO merges.
- **Gate 2 · PO.** The concept PR holds the rules (`req.md`) and the clickable prototype with screenshots. The PO clicks through it, asks for changes or merges. Policy owners close their concerns on the same PR.
- **After Gate 2, no person is in the loop.** Agents check the plan, each destructive step and the code. A destructive step that your standing authorization does not cover is skipped and reported, not run. The flow stops only for a blocker left after the repair budget.
- **Delivery:** a draft PR per repo. Your branch protection decides what merges. The agent never merges or deploys.

How to read the picture: a right arrow hands the stage's file to the checks; a dashed arrow back means a check failed (or the PO asked for changes) and the agent fixes it; the down arrow means everything passed and the next stage starts. Each loop has a round limit; past it, the work stops and reports what is open.

## How it works

Each stage below has one picture and two lines. The mechanics are folded under **Details**. In the pictures, grey is an agent step, dashed is a file, green is a script check, purple is an independent AI review and amber is the product owner.

| Stage | Question it answers | Output file | Script gate (blocks) | Independent judgment |
|---|---|---|---|---|
| 1. Intake | What exactly was asked? | `task.md` | `brief.py lint` | `brief-judge` |
| 2. Intent | Did we understand the problem, for whom and when? | `discovery.md`, `intent.md` | `phase-a.py lint discovery`, `lint intent` | `intent-reviewer` then Gate 1 (PO) |
| 3. Concept and prototype | Is the proposal right, real and in the product's UX? | `req.md`, `storyboard.json` → `prototype.html` | `proto-gen`, `proto-check --req --ux`, `phase-a.py lint concept` | concept and UX reviewers then Gate 2 (PO) |
| 4. Spec and plan | How will it be built, in which stages? | `spec.md` | `wave check-spec` (on `wave start`) | `wave-critic` |
| 5. Build | Is each stage built by one owner per file, test first? | code, `W/tasks/<stage>-<owner>.md` | `wave start`, owner and file locks | — |
| 6. Verify and hand-off | Does every criterion pass on the real app? | audit, evidence, report | `wave verify` (tasks, `RED:` lines, code review, evidence level) | `code-reviewer`, `wave-auditor`, `acceptance-testing` |

The product pack has its own gate: `phase-a.py lint pack --verify` fails on any fact without a primary source and on any «quote» that its source does not contain.

Stages 2 and 3 (Phase A) run only when a change alters what users see or do. A fix or refactor goes from intake straight to stage 4; test-only work goes to `acceptance-testing`.

### 1. Intake

![Stage 1: request, split asks, measure; brief.py lint (script), brief-judge (agent), route to a direct fix, feature-wave or acceptance-testing](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/1-intake.svg)

Every ask becomes a criterion or a non-goal. A script and an independent judge check the brief, then it is routed by risk.

<details><summary>Details</summary>

- Every ask in the request becomes an acceptance criterion or an explicit non-goal. Vague words ("clean", "fast", "nice") get a measurable bar.
- A deterministic lint and an independent judge with fresh context check the brief before anything is built.
- The route follows risk: a direct fix, `feature-wave` at tier S, M or L, or `acceptance-testing` for test-only work.

</details>

### 2. Intent

![Stage 2: research in order from the product pack, discovery.md, frame, open questions to the requester; intent.md, phase-a lint (script), intent-reviewer (agent), Gate 1: the PO merges the PR](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/2-intent.svg)

The agent researches before it asks, in a fixed order, and writes who has the problem, when, and where the change belongs. A script and `intent-reviewer` check it; then the PO merges the intent PR (Gate 1).

<details><summary>Details</summary>

- **Research ladder.** The product pack is read first: its lessons and capabilities, whole. Then facts come from the request, the code, docs and the web (every product name, every help site the pack lists), the running app, and earlier decisions.
- **Person and moment, then the attach point.** `discovery.md` names who the request is for and at what moment, then lists the attach candidates: C-1 is where that person is at that moment, then one row per system with its owner. The entry point is chosen among them; the nearest feature in the repo you run in is not evidence.
- **Script gate.** `phase-a.py lint discovery` and `lint intent` run before every reviewer round. They fail on a missing person or moment, missing candidates, a pack lesson that shares terms with the request but is not addressed, an unknown without its five rungs, a question without options, or an entry point that is not C-1 without a reason. `phase-a.py card` builds the gate card a person reads, without internal IDs.
- **Unknown log.** A gap may become a question only after all five rungs are recorded for it. This stops "forced" questions whose answer is already in the repo or the help center.
- **Sort unknowns.** Researchable means back to the ladder. A reversible design choice is decided by the lead. A business question goes to the requester as a card, and the PO decides at Gate 1 (solo takes the recommended option as a `LEAD assumption`). An item owned by someone else becomes a concern with an owner.
- **Review.** `intent-reviewer` gets the lint output and judges only what a script cannot: whether facts are true and complete. It tries to answer each open question itself in round 1, and tries to find a place the candidate list missed. Later rounds see only the diff, so reviews converge.

</details>

### 3. Concept and prototype

![Stage 3: intent, discovery and product pack feed req.md, storyboard.json and prototype.html; proto-check (script), two reviewers (agents); lint concept, Gate 2: the PO merges the PR, task.md](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/3-concept.svg)

`req.md` holds the rules. A clickable `prototype.html` is built from them with the product's real controls, never by hand. A script clicks every state; two reviewers judge the concept and the UX; then the PO merges the concept PR (Gate 2).

<details><summary>Details</summary>

- `req.md` is the lightest spec that is enough to design from. It holds the options, a breadboard, EARS rules (`R-n`) with a worked example for each computing rule, and states. Every open question from the intent is answered or carried forward.
- `prototype.html` is one self-contained file built from the product's real controls and CSS, with mock data taken from the rule examples. Its toolbar switch **Dấu thay đổi** shows or hides the review marks *Mới* (added), *Đã đổi* (changed) and *≈* (no matching control). `?clean=1` shows exactly what users will see.
- `proto-gen` builds `prototype.html` from `storyboard.json` with the pack's own CSS and markup. The same input gives the same bytes. It fails on a link to an unknown place, an uncovered rule, or an entry that differs from intent.md.
- `proto-check` clicks every control in every reachable state. With `--req` it fails when any rule is missing from the screens. With `--ux` it runs the product's UX patterns (the pack's `ux.md`) in every state: for example "Cancel comes before OK in a dialog", "a delete opens a confirmation", "no technical error text". A pattern a script cannot decide is listed for the reviewer, and so is a rule no state exercised.
- The UX patterns themselves are checked: every pattern with a source carries a verbatim «quote», and `phase-a.py lint pack --verify` finds that quote on the cited help page or in the cited lines of code. A pattern taken only from screenshots or a simulation is marked `unverified`; its failures are warnings.
- `phase-a.py lint concept` closes the stage before Gate 2. It regenerates the prototype and fails on any byte of difference (a hand edit), on a failed or stale `proto-check`, and on a UX pattern the concept review does not answer with `ok`, `n/a: <reason>` or `break: <finding>`.

</details>

### 4. Spec and plan

![Stage 4: task.md, research, decide; spec.md, wave check-spec (script), wave-critic on every plan (agent), wave start (script)](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/4-spec-plan.svg)

`spec.md` turns the criteria into contracts and stages. `wave check-spec` refuses a lost or untestable criterion, and `wave-critic` reviews every plan before any code.

<details><summary>Details</summary>

- Researchers are sent only for real unknowns. Reversible choices are decided by the agent and logged. Only a consequential choice the code cannot answer is asked, at most four questions in one go; everything the approved brief settled is never re-asked.
- `spec.md` holds the contracts, vertical stages, and EARS acceptance criteria. Each criterion has a verify command, a stage and a priority.
- `wave check-spec` is the analyze step, as a script: every brief criterion is in the spec or in its change log, every criterion has a verify command and a priority, no stage is manual-only, no `TBD` or `[NEEDS CLARIFICATION]` is left, the spec fits its size limit, and (M/L) the spec lists the project rules it applies. `wave start` refuses to start a stage until it passes. It also runs before the ledger exists, so the spec is checked before the plan check; a spec changed after the plan check without a change-log line is refused.
- `wave-critic` challenges the spec as the engineer who must build it, for every plan at tier S, M or L: round 2 sees the diff only, and there is never a round 3. Still REVISE after round 2 stops the wave with the open findings.
- The spec starts with a Reuse table (what exists, what to extend, what to create), and stage 1 probes the riskiest real path end to end.

</details>

### 5. Build

![Stage 5: lock contracts, task lists, a failing test first; frontend, backend and database engineers in parallel; stage done](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/5-build.svg)

Specialist agents build in parallel, one writer per file. A P0 criterion and every bug fix start with a failing test.

<details><summary>Details</summary>

- Shared contracts lock first. Every file has exactly one writer.
- Specialist agents (frontend, backend, database, mobile, DevOps) work in parallel only when their writes do not overlap.
- Each builder writes its task list first, `W/tasks/<stage>-<owner>.md`, one line per edit with the criterion it serves. For a P0 criterion with an automated check, and for every bug fix, the first task adds a failing check and the hand-off records it: `RED: AC-n <command> → exit 1`.
- `wave next` unlocks the stages that depended on a verified one.

</details>

### 6. Verify and hand-off

![Stage 6: code-reviewer, security or speed review if required, wave-auditor (agents); wave verify (script); all pass goes to acceptance-testing and a draft PR per repo; a gap goes back to the builder and is checked again](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/6-verify.svg)

Reviewers and `wave verify` must all pass on the real app. A gap goes back to the builder and is checked again. The result is a draft PR per repo.

<details><summary>Details</summary>

- `wave verify` refuses a stage while a task line is open without `skipped: <reason>`, or a P0 criterion has no `RED:` line.
- CI runs once per build. A separate `wave-auditor` checks every stage that changes code, against every criterion. P0 paths run on the real app with representative data: `wave verify` rejects P0 evidence below level E3, or E3 evidence that names mock or fixture data.
- Each gap goes back by failure class (code, test, solution, requirement, environment, evidence) within a fixed repair budget, and the re-audit re-runs every P0 flow. An open blocker is never turned into a PASS.
- Before close, an outcome check runs the user's goal on real data.
- `acceptance-testing` designs, reviews and runs browser tests, then writes a report with evidence. The result goes into a draft PR per repo.

</details>

### What is checked, and by whom

Two kinds of checker, on purpose:

- **Script.** A program. The same input always gives the same answer, so it cannot be talked into a pass. It blocks the next step.
- **Independent agent.** A separate agent that did not write the work. It judges what a program cannot, such as whether a design is sound. The author never grades its own work.

What each row means, in plain words:

| Audit | What it catches | How |
|---|---|---|
| Requirement traced | A criterion that got lost between the request and the plan, or that nobody can test | `wave check-spec`: every criterion is in the spec with a test command and a priority |
| Plan and architecture | A wrong design, a missing rollback, a risky data change | `wave-critic` reads the plan before any code; destructive steps need target, backup, dry run and rollback |
| Product UX patterns | A screen that breaks how the product already works | `proto-check --ux` clicks through every state of the prototype and runs each rule from the product's `ux.md`; the reviewer judges the rest |
| Sources are real | An agent inventing a fact or a quote | `lint pack --verify` opens each cited page or file and looks for the exact quote |
| Prototype not hand-made | A prototype edited by hand to look right | `lint concept` rebuilds it from the storyboard and compares the bytes |
| Code quality | Bugs and regressions in the diff | `code-reviewer` reviews each M/L stage; `wave verify` refuses the stage without its PASS |
| Security | A change to login, tokens, permissions, payments, uploads or migrations that nobody reviewed for security | The script sees those file names and refuses the plan until it names the risk; then `security-engineer` must write a PASS before verify |
| Performance | A slow query or job that nobody measured | The script sees queries, jobs, imports or a time/volume limit and requires a budget line; verify needs a file with `Budget:`, `Measured:` and `Result: PASS` |
| Test first | A fix with no proof that the test could fail | Each P0 task records a `RED:` line, the failing check before the fix |
| Works on real data | Code that passes tests but not the real flow | `wave verify` needs real-data evidence (E3) and one MET row per criterion; `wave-auditor` checks each one |

For security and performance, the script only decides **when** a review is required, from file names and criteria. Whether the change is safe or fast enough is still decided by the reviewer or by the measurement.

### Automation in detail

<details>
<summary>Three more views: who does what after the concept, how repairs are routed, how work is split between agents.</summary>

The eye marks show where you can look or step in.

![Build flow: brief, spec, three review tracks, locked plan, builders and test automation, independent QC, outcome check and hand-off](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/flow-build.svg)

![Repair flow: a failed check goes back by class: impl, harness, solution, requirement, infra, evidence; budget and stop](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/flow-repair.svg)

![Orchestration: one work group goes to solo, subagents, Agent Teams or a dynamic workflow; the lead stays the single writer](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/flow-orchestration.svg)

How these loops were tuned, with evidence from 70 real waves: [docs/automation-audit.md](https://github.com/0xsyncroot/feature-wave/blob/main/docs/automation-audit.md). How the package is kept current with Claude Code: [MAINTENANCE.md](https://github.com/0xsyncroot/feature-wave/blob/main/MAINTENANCE.md).

</details>

## What's inside

| Skill | Role |
|---|---|
| `task-brief` | Intake: turns a raw request (multi-ask, vague adjectives, images, links) into a linted brief. An independent judge checks it before it routes the work |
| `feature-wave` | Phase A (intent, concept, prototype) and the autonomous build: plan, stages, audit, repair, hand-off |
| `acceptance-testing` | Browser acceptance and regression tests derived from the ACs (ISTQB process), with evidence and a completion report |

Agents: `intent-reviewer`, `wave-critic`, `wave-auditor`, `wave-design-reviewer`, `test-designer`, `test-executor` and `test-reviewer`, plus builders (`wave-builder`, frontend, backend, database, mobile, DevOps, game), `wave-researcher`, `code-reviewer`, advisors (business analyst, solution architect, UI/UX, security, performance) and `brief-judge`.

Scripts: `wave` (ledger CLI), `phase-a.py`, `proto-gen.mjs`, `proto-check.mjs`, `design-compare.mjs`, `brief.py`, `qa.py`.

Agent sources live in two folders: `core/agents/` holds the Phase A reviewer, `base/agents/` the other 21 roles. The build merges both into `.claude/agents/`.

### Files a wave writes

```
<intents repo>/<slug>/          reviewed on PRs
  raw.md, discovery.md, decisions.md
  intent.md                     Gate 1 PR
  req.md, prototype.html        Gate 2 PR
  ref/, review/, GATES.md       PR links and merge commits
.wave/<slug>/                   build ledger, git-excluded
  task.md, wave.json, GATES.md
  review/plan-r<n>.md           plan check
```

## Install

Requirements: [Claude Code](https://claude.com/claude-code), Node.js 20+ and Python 3.9+. Tested on Windows 10/11 (Git Bash), macOS and Linux (including WSL). `proto-check`, `design-compare` and `acceptance-testing` also need Playwright.

```bash
npx feature-wave --dry-run                  # show the plan: files added, updated, removed; CLAUDE.md change
npx feature-wave                            # install or upgrade the solo edition into $CLAUDE_CONFIG_DIR or ~/.claude
npx feature-wave --edition enterprise       # enterprise edition
npx feature-wave check                      # read-only health check
npx feature-wave restore                    # undo the last install, upgrade or uninstall
npx feature-wave uninstall                  # remove the skills and the CLAUDE.md block
```

On Windows, run the same commands in PowerShell, cmd or Git Bash. `npx feature-wave@latest` always fetches the newest version. Restart Claude Code after installing.

### What the installer changes, and how to undo it

| It owns | How it is controlled |
|---|---|
| The skill and agent files it copies | Listed with their SHA-256 in `feature-wave-version.json`. An upgrade adds, updates and removes only these. A file you edited is reported and saved to the backup. |
| One block in your `CLAUDE.md` | Only the text between `<!-- feature-wave:start -->` and `<!-- feature-wave:end -->`. Your own text, BOM and line endings stay as they are. A hand-edited block, broken markers or two blocks stop the installer with nothing written; `--force` replaces a hand-edited block, `--no-claude-md` leaves the file alone. |
| 4.x leftovers | The 4.x `CLAUDE.md` block is replaced. 4.x hooks are removed from `settings.json`; other hooks and keys stay. 4.x launchers and profiles move to the backup (`--keep-legacy` skips this). |

Every run saves what it overwrites or removes in `backups/feature-wave-<time>/` with a journal, and rolls back by itself if any step fails. It never touches `packs/`, `.qa/`, `node_modules/` or your other settings. Upgrading keeps the installed edition; switching editions needs `--force`.

The installer puts exactly one edition on a machine; they never mix. Enterprise: also paste `CLAUDE-snippet.md` (printed by the installer) into the project or organisation `CLAUDE.md` and fill in the PO, policy owners, intents repo, the systems you change and which destructive actions the agent may run. Missing configuration stops at `waiting (config)` and prints the exact lines to add.

From source:

```bash
git clone https://github.com/0xsyncroot/feature-wave.git
cd feature-wave
python3 tools/build.py                      # writes dist/solo, dist/enterprise and zips
node cli.cjs --dry-run                      # same CLI as npx, run from the checkout
```

## Use

Describe the change in Claude Code. `task-brief` runs first and routes it:

```text
/task-brief Customers new to the product should get their monthly report set up from the spreadsheet they already use; they only confirm the final result.
```

Or call a skill directly:

```text
/feature-wave <feature or problem description>
/feature-wave --front .wave/<slug>          # Phase A for a brief marked Front: yes
/acceptance-testing <feature> --wave <slug>
```

Product knowledge (UI controls, CSS, settled UX patterns, help-site facts with sources) belongs in a per-product **pack**, never in the shared skill. `phase-a.py lint pack` checks that every fact cites a primary source or says `unverified`. See `skills/feature-wave/packs.md`.

## Design choices

| Practice | Source | In Feature Wave |
|---|---|---|
| Intent before spec, spec before code | AI-native SDLC playbook, stages 1-2 | `intent.md` → `req.md` + prototype |
| People approve only what agents cannot judge | Playbook | Gates 1 and 2 only; the plan gate is an agent |
| Research record before asking | GitHub Spec Kit, AWS AI-DLC | Five-rung unknown log |
| Open questions are answered or carried forward | Playbook stage 2 | Section in `req.md`, checked by the concept reviewer |
| Machine-checked traceability | AI-DLC, Spec Kit `/analyze` | `proto-check --req --ux`, `wave check-spec`, `phase-a.py lint` |
| Fixed budgets, circuit breakers | Shape Up | Review, critic and repair round limits |

Full mapping and sources: [docs/playbook-mapping.md](https://github.com/0xsyncroot/feature-wave/blob/main/docs/playbook-mapping.md) and [docs/research-enterprise-processes.md](https://github.com/0xsyncroot/feature-wave/blob/main/docs/research-enterprise-processes.md) (both in Vietnamese).

Why scripts and not more review, from our own waves: an independent auditor found a real P0/P1 defect in about 50 of 60 audited waves where the author had already marked PASS; checklists written as prose were filled in 0 of 10 sampled waves; and in two runs of the same request the reviewer passed an entry point that the product's help pages contradict. The stage layout follows GitHub Spec Kit; its analyze and checklists are run by the agent itself, so here they became scripts.

Spec Kit names map to Feature Wave like this: specify → `task.md` (Phase A first when behavior changes) · plan → `spec.md` · analyze → `wave check-spec` · tasks → `W/tasks/<stage>-<owner>.md` · implement → builders, failing check first for P0 · verify → `wave verify` with an independent auditor. `wave status` prints the same phases on one line.

Measured on a real customer request (not published) with two independent runs to Gate 2: rule coverage on the prototype went from 26/33 to 29/29, for about 7% more output tokens.

## Known limits

- **The scripted gates are not measured yet.** They are covered by unit tests, and one blind replay of a real request chose the right entry point, but that product's pack already held the answer. A replay eval (several requests, several runs, pack without the answer) is the next step. The build-phase gates have not yet run on a real wave.
- Scripts check structure and sources, not truth. A well-formed file can still be wrong; that is what the independent reviewers and the auditor are for.

- `proto-check` explores every state. A prototype with many state keys can take about 15 minutes; keep keys small with `data-enter`.
- The prototype is only as faithful as the product pack. Without real controls and screenshots the agent marks elements as approximations (`≈`).
- Enterprise approval relies on your Git server's branch protection. The example hooks and managed settings are not enforcement on their own.

## Development

`base/` holds the build machinery carried from 3.x, `core/` the shared Phase A overlay and the `wave` CLI, and `editions/` the per-edition files. A file lives in base or core, never both: the build fails on a duplicate. Editions may override.

```bash
python3 tools/build.py
python3 tools/lint.py dist/solo/.claude solo
python3 tools/lint.py dist/enterprise/.claude enterprise
node tools/test_prototype_shell.mjs core/skills/feature-wave/templates/prototype-shell.html
python3 -I base/skills/feature-wave/evals/test_wave.py   # wave CLI, run against the built solo payload
python3 tools/test_install.py               # installer scenarios: upgrade from 4.x, rollback, restore, CLAUDE.md block
python3 tools/card_diagrams.py              # regenerates the automation cards docs/images/flow-*.svg from tools/flow_content.py
python3 tools/flow_diagrams.py              # regenerates the overview and stage diagrams docs/images/[0-6]-*.svg (enterprise, and -solo where they differ)
```

`README.md` is the enterprise page and `SOLO.md` the solo page. A change to a stage updates both. The editions share all code; only `skills/feature-wave/gates.md` differs, plus `CLAUDE-snippet.md` and `managed-settings.example.json` in the enterprise edition.

Put private product or project names that must never appear in the shared skill in `tools/private-terms.txt`, one per line. The file is git-ignored; lint fails when any name appears.

`npm pack` runs build, lint and both test suites first (`prepack`).

Rule for changes: a lesson about one product goes into that product's pack. Change the shared skill only when a defect reproduces on two products. When to re-check the package against Claude Code: [MAINTENANCE.md](https://github.com/0xsyncroot/feature-wave/blob/main/MAINTENANCE.md).

## License

MIT, see [LICENSE](https://github.com/0xsyncroot/feature-wave/blob/main/LICENSE).
