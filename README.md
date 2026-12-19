# Feature Wave

**Claude Code skills for an AI-native SDLC.** The agent agrees on intent and a clickable prototype first, then plans, builds and verifies on its own. Built on Anthropic's [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook). Ships as a **solo** edition for one developer and an **enterprise** edition with PO gates on pull requests.

[![npm](https://img.shields.io/npm/v/feature-wave)](https://www.npmjs.com/package/feature-wave) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/0xsyncroot/feature-wave/blob/main/LICENSE) [![GitHub](https://img.shields.io/badge/GitHub-0xsyncroot%2Ffeature--wave-181717?logo=github)](https://github.com/0xsyncroot/feature-wave) ![Claude Code](https://img.shields.io/badge/Claude%20Code-skills-d97706)

> Unofficial community project. Not affiliated with or endorsed by Anthropic.

## Why

Coding agents rarely fail because they write bad code. They fail because they build the wrong thing: they guess what the request means, forget a business rule or invent a screen nobody uses. Feature Wave puts the cheap, human-judged decisions first:

1. **Intent.** Did the agent understand the problem and the goal?
2. **Concept and prototype.** Is the proposal right, and does the scenario work on the product's real screens?

Everything after that runs autonomously: plan, build, verify, repair and hand-off. Scripts check what can be checked (structure, traceability, entry point, test-first); independent reviewers judge what a script cannot.

## How it works

Start with the map, then open one stage at a time.

![Overview: six stages, Gate 1 and Gate 2 close Phase A, an agent plan check opens the autonomous build](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/0-overview.svg)

| Stage | Question it answers | Output | Who checks |
|---|---|---|---|
| 1. Intake | What exactly was asked? | `task.md` brief | `brief.py lint` and `brief-judge` |
| 2. Intent | Did we understand the problem? | `intent.md` | `intent-reviewer`, then **Gate 1** |
| 3. Concept and prototype | Is the proposal right and the scenario real? | `req.md`, `prototype.html` | `proto-check`, two reviewers, then **Gate 2** |
| 4. Spec and plan | How will it be built, in which stages? | `spec.md`, stage plan | self-check and `wave-critic` (Gate 3 in enterprise) |
| 5. Build | Is each stage built by one owner per file? | code and tests | focused tests per behavior |
| 6. Verify and hand-off | Does every criterion pass on the real app? | report, demo or PR | `wave-auditor`, `acceptance-testing` |

Stages 2 and 3 (Phase A) run only when a change alters what users see or do. Fixes, refactors and test-only work go from intake straight to the plan.

### 1. Intake

![Stage 1: request, split asks, measure quality, lint, judge, route to direct fix, feature-wave or acceptance-testing](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/1-intake.svg)

- Every ask in the request becomes an acceptance criterion or an explicit non-goal. Vague words ("clean", "fast", "nice") get a measurable bar.
- A deterministic lint and an independent judge with fresh context check the brief before anything is built.
- The route follows risk: a direct fix, `feature-wave` at tier S, M or L, or `acceptance-testing` for test-only work.

### 2. Intent

![Stage 2: research ladder, discovery.md, frame X and Y, sort unknowns, intent.md, intent-reviewer, Gate 1](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/2-intent.svg)

- **Research ladder.** Facts come from five sources, tried in order: the request, the code, docs and the web (every product name, every help site), the running app, and earlier decisions or the product pack.
- **Unknown log.** A gap may become a question only after all five rungs are recorded for it. This stops "forced" questions whose answer is already in the repo or the help center.
- **Sort unknowns.** Researchable means back to the ladder. A reversible design choice is decided by the lead. A business question becomes a `LEAD assumption` (solo) or goes to the PO (enterprise). An item owned by someone else becomes a concern with an owner.
- **Review.** `intent-reviewer` tries to answer each open question itself in round 1. Later rounds see only the diff, so reviews converge.

### 3. Concept and prototype

![Stage 3: intent, discovery and pack feed req.md and prototype.html; proto-check, design-compare and two reviewers; Gate 2; task.md](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/3-concept.svg)

- `req.md` is the lightest spec that is enough to design from. It holds the options, a breadboard, EARS rules (`R-n`) with a worked example for each computing rule, and states. Every open question from the intent is answered or carried forward.
- `prototype.html` is one self-contained file built from the product's real controls and CSS, with mock data taken from the rule examples. Its toolbar switch **Dấu thay đổi** shows or hides the review marks *Mới* (added), *Đã đổi* (changed) and *≈* (no matching control). `?clean=1` shows exactly what users will see.
- `phase-a.py lint discovery|intent` runs before every reviewer round. It fails when the person and moment are missing, when the attach candidates are missing, when a pack lesson that shares terms with the request is not addressed, or when the entry point is not where the person is at that moment and no reason is given. `phase-a.py card` builds the gate card without internal IDs.
- `proto-gen` builds `prototype.html` from `storyboard.json` with the pack's own CSS and markup. The same input gives the same bytes. It fails on a link to an unknown place, an uncovered rule, or an entry that differs from intent.md.
- `proto-check` clicks every control in every reachable state. With `--req` it fails when any rule is missing from the screens.

### 4. Spec and plan

![Stage 4: task.md, research, clarify, spec.md, self-check, wave-critic, Gate 3 in enterprise, wave start](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/4-spec-plan.svg)

- Researchers are sent only for real unknowns. The agent asks at most four material questions; everything the approved brief settled is never re-asked.
- `spec.md` holds the contracts, vertical stages, and EARS acceptance criteria. Each criterion has a verify command, a stage and a priority.
- `wave-critic` challenges the spec as the engineer who must build it: round 1 for M/L work with contract, data, destructive or multi-owner risk, round 2 on the diff only, never a round 3. In enterprise, its APPROVE is recorded as Gate 3 before `wave start`.
- The spec starts with a Reuse table (what exists, what to extend, what to create), and stage 1 probes the riskiest real path end to end.

### 5. Build

![Stage 5: wave start, lock contracts, assign owners, specialist builders in parallel, focused tests, wave next](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/5-build.svg)

- Shared contracts lock first. Every file has exactly one writer.
- Specialist agents (frontend, backend, database, mobile, DevOps) work in parallel only when their writes do not overlap.
- A focused test runs as soon as each behavior works. `wave next` unlocks the stages that depended on it.

### 6. Verify and hand-off

![Stage 6: merged CI, wave-auditor, P0 on the real app, repair loop, acceptance-testing, hand-off, delivery per edition](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/6-verify.svg)

- CI runs once per build. A separate `wave-auditor` checks every stage that changes code, against every criterion. P0 paths run on the real app with representative data: `wave verify` rejects P0 evidence below level E3, or E3 evidence that names mock or fixture data.
- Each gap goes back by failure class (code, test, solution, requirement, environment, evidence) within a fixed repair budget, and the re-audit re-runs every P0 flow. An open blocker is never turned into a PASS.
- Before close, an outcome check runs the user's goal on real data.
- `acceptance-testing` designs, reviews and runs browser tests, then writes a report with evidence. Solo stops at a demo. Enterprise opens draft PRs and never merges or deploys.

### Automation in detail

These three views show who does what after the concept is approved, and where you can look or step in (the eye marks).

![Build flow: brief, spec, three review tracks, locked plan, builders and test automation, independent QC, outcome check and hand-off](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/flow-build.svg)

![Repair flow: a failed check goes back by class: impl, harness, solution, requirement, infra, evidence; budget and stop](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/flow-repair.svg)

![Orchestration: one work group goes to solo, subagents, Agent Teams or a dynamic workflow; the lead stays the single writer](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/flow-orchestration.svg)

How these loops were tuned, with evidence from 70 real waves: [docs/automation-audit.md](https://github.com/0xsyncroot/feature-wave/blob/main/docs/automation-audit.md). How the package is kept current with Claude Code: [MAINTENANCE.md](https://github.com/0xsyncroot/feature-wave/blob/main/MAINTENANCE.md).

## Editions

| | Solo | Enterprise |
|---|---|---|
| For | One developer working in the Claude app | Teams with a product owner and a Git server |
| Gate 1 and Gate 2 | Self-check: independent reviewers and `proto-check` must pass. No waiting; you watch and correct | The PO approves and merges the intent PR and then the spec PR. Policy owners close their concerns on the PR |
| Open business questions | Recommended option taken as a `LEAD assumption` and reported | Owned by the PO, decided in the PR review |
| Plan | `wave-critic` for tiers M and L | Gate 3: `wave-critic` APPROVE recorded in `GATES.md` before `wave start`; no human |
| Records | `.wave/<slug>/decisions.md` (G-1, G-2 lines) | Intents repo with `GATES.md`, PR links, merge commits |
| Delivery | Demo and evidence; no commit, push or deploy unless asked | Draft PR per repo; the agent never merges or deploys |

The editions share all code. Only `skills/feature-wave/gates.md` differs, plus `CLAUDE-snippet.md` and `managed-settings.example.json` in the enterprise edition.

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
  ref/  review/                          review/plan-r<n>.md           Gate 3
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

Enterprise: also paste `CLAUDE-snippet.md` (printed by the installer) into the project or organisation `CLAUDE.md` and fill in the roles: PO, tech lead, policy owners, intents repo.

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
| Machine-checked traceability | AI-DLC, Spec Kit `/analyze` | `proto-check --req`, `wave check-spec`, `phase-a.py lint` |
| Fixed budgets, circuit breakers | Shape Up | Review, critic and repair round limits |

Full mapping and sources: [docs/playbook-mapping.md](https://github.com/0xsyncroot/feature-wave/blob/main/docs/playbook-mapping.md) and [docs/research-enterprise-processes.md](https://github.com/0xsyncroot/feature-wave/blob/main/docs/research-enterprise-processes.md) (both in Vietnamese).

Measured on a real customer request (not published) with two independent runs to Gate 2: rule coverage on the prototype went from 26/33 to 29/29, for about 7% more output tokens.

## Known limits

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
python3 tools/flow_diagrams.py              # regenerates the stage diagrams docs/images/[0-6]-*.svg
python3 tools/card_diagrams.py              # regenerates the automation cards docs/images/flow-*.svg from tools/flow_content.py
```

Put private product or project names that must never appear in the shared skill in `tools/private-terms.txt`, one per line. The file is git-ignored; lint fails when any name appears.

`npm pack` runs build, lint and both test suites first (`prepack`).

Rule for changes: a lesson about one product goes into that product's pack. Change the shared skill only when a defect reproduces on two products. When to re-check the package against Claude Code: [MAINTENANCE.md](https://github.com/0xsyncroot/feature-wave/blob/main/MAINTENANCE.md).

## License

MIT, see [LICENSE](https://github.com/0xsyncroot/feature-wave/blob/main/LICENSE).
