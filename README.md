# Feature Wave

**Claude Code skills for an AI-native SDLC.** The agent agrees on intent and a clickable prototype first, then plans, builds and verifies on its own. Built on Anthropic's [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook). Ships as a **solo** edition for one developer and an **enterprise** edition with PO gates on pull requests.

[![npm](https://img.shields.io/npm/v/feature-wave)](https://www.npmjs.com/package/feature-wave) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/0xsyncroot/feature-wave/blob/main/LICENSE) [![GitHub](https://img.shields.io/badge/GitHub-0xsyncroot%2Ffeature--wave-181717?logo=github)](https://github.com/0xsyncroot/feature-wave) ![Claude Code](https://img.shields.io/badge/Claude%20Code-skills-d97706)

> Unofficial community project. Not affiliated with or endorsed by Anthropic.

## Why

Coding agents rarely fail because they write bad code. They fail because they build the wrong thing: they guess what the request means, forget a business rule or invent a screen nobody uses. Feature Wave settles the cheap decisions first, before any code (who settles them depends on the edition):

1. **Intent.** Did the agent understand the problem and the goal?
2. **Concept and prototype.** Is the proposal right, and does the scenario work on the product's real screens?

Everything after that runs autonomously: plan, build, verify, repair and hand-off.

**One rule holds every stage together: each stage writes a file, and the next stage starts only after a gate on that file.** Where a script can decide, the gate is a script and it blocks. Where only judgment can decide, the gate is an independent reviewer in a fresh context, given the script output so it does not re-check it. The agent that wrote a file never grades it.

Why scripts and not more review, from our own waves: an independent auditor found a real P0/P1 defect in about 50 of 60 audited waves where the author had already marked PASS; checklists written as prose were filled in 0 of 10 sampled waves; and in two runs of the same request the reviewer passed an entry point that the product's help pages contradict. The stage layout (spec → plan → analyze → tasks → implement) follows GitHub Spec Kit; Spec Kit's analyze and checklists are run by the agent itself, so here they became scripts. What is not measured yet is listed under [Known limits](#known-limits).

## Two editions, two philosophies

**[Solo](#solo)** · **[Enterprise](#enterprise)** — the installer puts exactly one of them on a machine; they never mix.

<a name="solo"></a>
<details open>
<summary><b>Solo</b>: 100% automatic. You give the goal and look at the result.</summary>

One developer in the Claude app. There is no gate anywhere. The agent researches, decides, checks itself with scripts and independent reviewers, and reports in the conversation. You can watch and correct at any time, but nothing stops to wait for you.

![Solo: Phase A (intake, intent, concept and prototype) with self-checks that never wait; then the automatic part: spec, plan check, build, code review, verify, acceptance tests, hand-off with demo and evidence](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/0-solo.svg)

- **Phase A is self-checked.** The script gates must pass and an independent reviewer must say PASS. Each result is one line in `.wave/<slug>/decisions.md` and one progress line in the chat.
- **Business questions** take the recommended option as a `LEAD assumption`; the concept summary lists the ones a user would notice.
- **Then the automatic part** below.
- **Delivery:** a demo and the evidence. No commit, push or deploy unless you ask.

</details>

<a name="enterprise"></a>
<details>
<summary><b>Enterprise</b>: two PO gates, then automatic.</summary>

Teams with a product owner and a Git server. A person approves exactly two things, the ones an agent cannot judge, and both are PR merges in the intents repo. Everything after Gate 2 is automatic and checked by the agent team.

![Enterprise: Phase A with Gate 1 (the PO merges the intent PR) and Gate 2 (the PO merges the concept PR); then the automatic part: spec, plan check, build, code review, verify, acceptance tests, a draft PR per repo](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/0-enterprise.svg)

- **Gate 1 · PO** merges the intent PR. Open questions go to the requester as cards; the answers stay proposals until the PO merges.
- **Gate 2 · PO** merges the concept PR (req.md and the prototype). Policy owners close their concerns on that PR.
- **Then the automatic part** below. The plan check, destructive-step review and code review are done by agents, never by a person.
- **Delivery:** a draft PR per repo. What merges is decided by your branch protection, outside this flow. The agent never merges or deploys.
- **Records:** `GATES.md` in the intents repo, with PR links and merge commits. Missing configuration stops at `waiting (config)` and prints the exact lines to add to the project CLAUDE.md.

</details>

### The automatic part (both editions)

After Phase A, both editions run the same steps with no person in the loop: spec, plan check, build, code review, verify, acceptance tests, hand-off. Each step writes a file, and the next step starts only when its checks pass. It stops only for a missing permission, a destructive step the standing authorization does not cover, or a blocker left after the repair budget. A failed check goes back to the agent that owns it and is checked again.

### What is checked, and by whom

![What is checked and by whom: ten audits; for each, the script that blocks the next step and the independent agent reviewer that judges](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/0-audits.svg)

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

The editions share all code. Only `skills/feature-wave/gates.md` differs, plus `CLAUDE-snippet.md` and `managed-settings.example.json` in the enterprise edition.

## How it works

Both editions run the same six stages with the same script gates. They differ only in Phase A: solo checks it itself, enterprise has the PO approve Gate 1 and Gate 2. See the tabs above.

| Stage | Question it answers | Output file | Script gate (blocks) | Independent judgment |
|---|---|---|---|---|
| 1. Intake | What exactly was asked? | `task.md` | `brief.py lint` | `brief-judge` |
| 2. Intent | Did we understand the problem, for whom and when? | `discovery.md`, `intent.md` | `phase-a.py lint discovery`, `lint intent` | `intent-reviewer` (enterprise: then Gate 1) |
| 3. Concept and prototype | Is the proposal right, real and in the product's UX? | `req.md`, `storyboard.json` → `prototype.html` | `proto-gen`, `proto-check --req --ux`, `phase-a.py lint concept` | concept and UX reviewers (enterprise: then Gate 2) |
| 4. Spec and plan | How will it be built, in which stages? | `spec.md` | `wave check-spec` (on `wave start`) | `wave-critic` |
| 5. Build | Is each stage built by one owner per file, test first? | code, `W/tasks/<stage>-<owner>.md` | `wave start`, owner and file locks | — |
| 6. Verify and hand-off | Does every criterion pass on the real app? | audit, evidence, report | `wave verify` (tasks, `RED:` lines, code review, evidence level) | `code-reviewer`, `wave-auditor`, `acceptance-testing` |

The product pack has its own gate: `phase-a.py lint pack --verify` fails on any fact without a primary source and on any «quote» that its source does not contain.

Stages 2 and 3 (Phase A) run only when a change alters what users see or do. Fixes, refactors and test-only work go from intake straight to the plan.

### 1. Intake

![Stage 1: request, split asks, measure quality; brief.py lint, brief-judge, route to a direct fix, feature-wave or acceptance-testing](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/1-intake.svg)

- Every ask in the request becomes an acceptance criterion or an explicit non-goal. Vague words ("clean", "fast", "nice") get a measurable bar.
- A deterministic lint and an independent judge with fresh context check the brief before anything is built.
- The route follows risk: a direct fix, `feature-wave` at tier S, M or L, or `acceptance-testing` for test-only work.

### 2. Intent

![Stage 2: research ladder from the product pack, discovery.md, frame X and Y, sort unknowns; intent.md, phase-a lint, intent-reviewer, Gate 1 (enterprise: PO; solo: self-check)](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/2-intent.svg)

- **Research ladder.** The product pack is read first: its lessons and capabilities, whole. Then facts come from the request, the code, docs and the web (every product name, every help site the pack lists), the running app, and earlier decisions.
- **Person and moment, then the attach point.** `discovery.md` names who the request is for and at what moment, then lists the attach candidates: C-1 is where that person is at that moment, then one row per system with its owner. The entry point is chosen among them; the nearest feature in the repo you run in is not evidence.
- **Script gate.** `phase-a.py lint discovery` and `lint intent` run before every reviewer round. They fail on a missing person or moment, missing candidates, a pack lesson that shares terms with the request but is not addressed, an unknown without its five rungs, a question without options, or an entry point that is not C-1 without a reason. `phase-a.py card` builds the gate card a person reads, without internal IDs.
- **Unknown log.** A gap may become a question only after all five rungs are recorded for it. This stops "forced" questions whose answer is already in the repo or the help center.
- **Sort unknowns.** Researchable means back to the ladder. A reversible design choice is decided by the lead. A business question goes to whoever owns business decisions in your edition (see the tabs). An item owned by someone else becomes a concern with an owner.
- **Review.** `intent-reviewer` gets the lint output and judges only what a script cannot: whether facts are true and complete. It tries to answer each open question itself in round 1, and tries to find a place the candidate list missed. Later rounds see only the diff, so reviews converge.

### 3. Concept and prototype

![Stage 3: intent, discovery and product pack feed req.md and storyboard.json; proto-gen builds prototype.html; proto-check, design-compare, two reviewers; lint concept, Gate 2, task.md](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/3-concept.svg)

- `req.md` is the lightest spec that is enough to design from. It holds the options, a breadboard, EARS rules (`R-n`) with a worked example for each computing rule, and states. Every open question from the intent is answered or carried forward.
- `prototype.html` is one self-contained file built from the product's real controls and CSS, with mock data taken from the rule examples. Its toolbar switch **Dấu thay đổi** shows or hides the review marks *Mới* (added), *Đã đổi* (changed) and *≈* (no matching control). `?clean=1` shows exactly what users will see.
- `proto-gen` builds `prototype.html` from `storyboard.json` with the pack's own CSS and markup. The same input gives the same bytes. It fails on a link to an unknown place, an uncovered rule, or an entry that differs from intent.md.
- `proto-check` clicks every control in every reachable state. With `--req` it fails when any rule is missing from the screens. With `--ux` it runs the product's UX patterns (the pack's `ux.md`) in every state: for example "Cancel comes before OK in a dialog", "a delete opens a confirmation", "no technical error text". A pattern a script cannot decide is listed for the reviewer, and so is a rule no state exercised.
- The UX patterns themselves are checked: every pattern with a source carries a verbatim «quote», and `phase-a.py lint pack --verify` finds that quote on the cited help page or in the cited lines of code. A pattern taken only from screenshots or a simulation is marked `unverified`; its failures are warnings.
- `phase-a.py lint concept` closes the stage before Gate 2. It regenerates the prototype and fails on any byte of difference (a hand edit), on a failed or stale `proto-check`, and on a UX pattern the concept review does not answer with `ok`, `n/a: <reason>` or `break: <finding>`.

### 4. Spec and plan

![Stage 4: task.md, research, clarify; spec.md, wave check-spec with risk lines, plan check by wave-critic, wave start](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/4-spec-plan.svg)

- Researchers are sent only for real unknowns. The agent asks at most four material questions; everything the approved brief settled is never re-asked.
- `spec.md` holds the contracts, vertical stages, and EARS acceptance criteria. Each criterion has a verify command, a stage and a priority.
- `wave check-spec` is the analyze step, as a script: every brief criterion is in the spec or in its change log, every criterion has a verify command and a priority, no stage is manual-only, no `TBD` or `[NEEDS CLARIFICATION]` is left, the spec fits its size limit, and (M/L) the spec lists the project rules it applies. `wave start` refuses to start a stage until it passes. It also runs before the ledger exists, so the spec is checked before the plan check; a spec changed after the plan check without a change-log line is refused.
- `wave-critic` challenges the spec as the engineer who must build it: round 1 for M/L work with contract, data, destructive or multi-owner risk, round 2 on the diff only, never a round 3.
- The spec starts with a Reuse table (what exists, what to extend, what to create), and stage 1 probes the riskiest real path end to end.

### 5. Build

![Stage 5: wave start, lock contracts, task lists; frontend, backend and database engineers in parallel; test first with a RED line, wave next](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/5-build.svg)

- Shared contracts lock first. Every file has exactly one writer.
- Specialist agents (frontend, backend, database, mobile, DevOps) work in parallel only when their writes do not overlap.
- Each builder writes its task list first, `W/tasks/<stage>-<owner>.md`, one line per edit with the criterion it serves. For a P0 criterion with an automated check, and for every bug fix, the first task adds a failing check and the hand-off records it: `RED: AC-n <command> → exit 1`.
- `wave next` unlocks the stages that depended on a verified one.

### 6. Verify and hand-off

![Stage 6: code review, security and performance review when named, wave-auditor, wave verify; all pass goes to acceptance-testing and hand-off; a gap goes to repair by owner](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/6-verify.svg)

- `wave verify` refuses a stage while a task line is open without `skipped: <reason>`, or a P0 criterion has no `RED:` line.
- CI runs once per build. A separate `wave-auditor` checks every stage that changes code, against every criterion. P0 paths run on the real app with representative data: `wave verify` rejects P0 evidence below level E3, or E3 evidence that names mock or fixture data.
- Each gap goes back by failure class (code, test, solution, requirement, environment, evidence) within a fixed repair budget, and the re-audit re-runs every P0 flow. An open blocker is never turned into a PASS.
- Before close, an outcome check runs the user's goal on real data.
- `acceptance-testing` designs, reviews and runs browser tests, then writes a report with evidence. What happens to the result depends on the edition (see the tabs).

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

Spec Kit names map to Feature Wave like this: specify → `task.md` (Phase A first when behavior changes) · plan → `spec.md` · analyze → `wave check-spec` · tasks → `W/tasks/<stage>-<owner>.md` · implement → builders, failing check first for P0 · verify → `wave verify` with an independent auditor. `wave status` prints the same phases on one line.

### Files a wave writes

```
Solo                                   Enterprise
.wave/<slug>/                          <intents repo>/<slug>/        reviewed on PRs
  raw.md          the request            raw.md, discovery.md, decisions.md
  discovery.md    facts, unknown log     intent.md                    Gate 1 PR
  decisions.md    LEAD/USER, G-1, G-2    req.md, prototype.html       Gate 2 PR
  intent.md                              ref/, review/, GATES.md
  req.md                               .wave/<slug>/                 build ledger, git-excluded
  prototype.html                         task.md, wave.json, GATES.md
  ref/  review/                          review/plan-r<n>.md           plan check
  task.md, wave.json (build ledger)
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

Enterprise: also paste `CLAUDE-snippet.md` (printed by the installer) into the project or organisation `CLAUDE.md` and fill in the PO, policy owners, intents repo, the systems you change and which destructive actions the agent may run.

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
```

The overview and stage diagrams `docs/images/[0-6]-*.svg` are hand-edited SVG files; their content briefs are in `docs/diagrams-src/BRIEFS.md`.

Put private product or project names that must never appear in the shared skill in `tools/private-terms.txt`, one per line. The file is git-ignored; lint fails when any name appears.

`npm pack` runs build, lint and both test suites first (`prepack`).

Rule for changes: a lesson about one product goes into that product's pack. Change the shared skill only when a defect reproduces on two products. When to re-check the package against Claude Code: [MAINTENANCE.md](https://github.com/0xsyncroot/feature-wave/blob/main/MAINTENANCE.md).

## License

MIT, see [LICENSE](https://github.com/0xsyncroot/feature-wave/blob/main/LICENSE).
