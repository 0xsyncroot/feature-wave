# Feature Wave

**Claude Code skills for an AI-native SDLC.** The agent agrees on intent and a clickable prototype first, then plans, builds and verifies on its own. Built on Anthropic's [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook). Ships as a **solo** edition for one developer and an **enterprise** edition with PO gates on pull requests.

![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Version 5.0](https://img.shields.io/badge/version-5.0-informational) ![Claude Code](https://img.shields.io/badge/Claude%20Code-skills-d97706)

> Unofficial community project. Not affiliated with or endorsed by Anthropic.

## Why

Coding agents rarely fail because they write bad code. They fail because they build the wrong thing: they guess what the request means, forget a business rule or invent a screen nobody uses. Feature Wave puts the cheap, human-judged decisions first:

1. **Intent.** Did the agent understand the problem and the goal?
2. **Concept and prototype.** Is the proposal right, and does the scenario work on the product's real screens?

Everything after that runs autonomously, with independent agents and deterministic checks in place of approvals: plan, build, verify, repair and hand-off.

## How it works

![Feature Wave overview: request, task-brief, Phase A with Gate 1 and Gate 2, then the autonomous build](docs/images/overview.svg)

| Step | What happens | Output |
|---|---|---|
| Intake | `task-brief` turns each ask into an acceptance criterion or a non-goal, then picks a route and a size tier | `task.md` |
| Phase A1-A4 | The agent researches before it asks, frames the real problem, writes the intent, and an independent reviewer checks it | `intent.md`, Gate 1 |
| Phase A5-A7 | Rules, states and a clickable prototype built from the product's own controls; checked by `proto-check` and two reviewers | `req.md`, `prototype.html`, Gate 2 |
| Build | Plan, critic review, staged build by specialist agents, audit of every AC, browser acceptance tests | Demo (solo) or draft PRs (enterprise) |

Phase A runs only when a change alters what users see or do. Fixes, refactors and test-only work go straight to the plan.

### 1. Intent: research before asking

![Phase A1-A4: five-rung research ladder, unknown log, classification of unknowns, intent.md and intent-reviewer, Gate 1](docs/images/intent.svg)

- **Research ladder.** Every fact comes from one of five sources, tried in order: the request, the code, docs and the web, the running app, and earlier decisions. Every product name is searched, on every help site.
- **Unknown log.** A gap becomes a question only after the agent has recorded what it searched on all five rungs. This stops "forced" questions whose answer is already in the repo or the help center.
- **Falsify step.** In round 1 the `intent-reviewer` tries to answer each open question itself. An answer it finds is a blocker. Later rounds see the diff only, so reviews converge.

### 2. Concept and prototype: show every rule

![Phase A5-A7: inputs, req.md and prototype.html, proto-check, design-compare and two reviewers, Gate 2, task.md](docs/images/concept.svg)

- **`req.md` is the lightest spec that is enough to design from.** It holds the options, a breadboard, EARS rules (`R-n`) with a worked example for each computing rule, states, affected users and systems, and every open question from the intent, either answered or carried forward.
- **`prototype.html` is one self-contained file built from the product's real controls and CSS.** Its toolbar has a **change marks** switch: *Mới* (added), *Đã đổi* (changed) and *≈* (no matching control). Add `?clean=1` to the URL to see exactly what users will see.
- **`proto-check` clicks every control in every reachable state.** With `--req` it fails when a rule is not shown on a reachable screen.

### 3. Build: autonomous, with exceptions

![After Gate 2: route, plan, wave-critic, build stages, verify with repair loop, acceptance testing, hand-off; stops only for destructive actions, missing permission, scope change or blockers](docs/images/build.svg)

The lead agent routes by risk (S, M, L), locks shared contracts first, gives each file one writer, and runs a separate `wave-auditor` against every acceptance criterion. It repairs within a fixed budget. It stops only for destructive actions, missing permissions, scope changes or a blocker it cannot fix.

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

Agents: `intent-reviewer`, `wave-critic`, `wave-auditor`, `wave-design-reviewer`, `test-designer`, `test-executor` and `test-reviewer`, plus specialist builders (frontend, backend, database, mobile, DevOps, game), advisors (business analyst, solution architect, UI/UX, security, performance) and `brief-judge`.

Scripts: `wave` (ledger CLI), `proto-check.mjs`, `design-compare.mjs`, `brief.py`, `qa.py`.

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

Requirements: [Claude Code](https://claude.com/claude-code) and Python 3. `proto-check`, `design-compare` and `acceptance-testing` also need Node.js and Playwright.

```bash
git clone https://github.com/0xsyncroot/feature-wave.git
cd feature-wave
python3 tools/build.py                      # writes dist/solo, dist/enterprise and zips
python3 dist/solo/install.py --dry-run      # preview
python3 dist/solo/install.py                # installs into $CLAUDE_CONFIG_DIR or ~/.claude, backs up what it overwrites
```

Use `dist/enterprise/install.py` for the enterprise edition. Then paste `CLAUDE-snippet.md` into the project or organisation `CLAUDE.md` and fill in the roles (PO, tech lead, policy owners, intents repo). Restart Claude Code after installing.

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

Product knowledge (UI controls, CSS, help-site facts with sources) belongs in a per-product **pack**, never in the shared skill. See `skills/feature-wave/packs.md`.

## Design choices

| Practice | Source | In Feature Wave |
|---|---|---|
| Intent before spec, spec before code | AI-native SDLC playbook, stages 1-2 | `intent.md` → `req.md` + prototype |
| People approve only what agents cannot judge | Playbook | Gates 1 and 2 only; the plan gate is an agent |
| Research record before asking | GitHub Spec Kit, AWS AI-DLC | Five-rung unknown log |
| Open questions are answered or carried forward | Playbook stage 2 | Section in `req.md`, checked by the concept reviewer |
| Machine-checked traceability | AI-DLC, Spec Kit `/analyze` | `proto-check --req` |
| Fixed budgets, circuit breakers | Shape Up | Review, critic and repair round limits |

Full mapping and sources: [docs/playbook-mapping.md](docs/playbook-mapping.md) and [docs/research-enterprise-processes.md](docs/research-enterprise-processes.md) (both in Vietnamese).

Measured on a real customer request (not published) with two independent runs to Gate 2: rule coverage on the prototype went from 26/33 to 29/29, for about 7% more output tokens.

## Known limits

- `proto-check` explores every state. A prototype with many state keys can take about 15 minutes; keep keys small with `data-enter`.
- The prototype is only as faithful as the product pack. Without real controls and screenshots the agent marks elements as approximations (`≈`).
- Enterprise approval relies on your Git server's branch protection. The example hooks and managed settings are not enforcement on their own.

## Development

`base/` holds the build machinery carried from 3.x, `core/` the shared Phase A overlay, and `editions/` the per-edition files.

```bash
python3 tools/build.py
python3 tools/lint.py dist/solo/.claude solo
python3 tools/lint.py dist/enterprise/.claude enterprise
node tools/test_prototype_shell.mjs core/skills/feature-wave/templates/prototype-shell.html
python3 tools/diagrams.py                   # regenerates docs/images/*.svg
```

Put private product or project names that must never appear in the shared skill in `tools/private-terms.txt`, one per line. The file is git-ignored; lint fails when any name appears.

Rule for changes: a lesson about one product goes into that product's pack. Change the shared skill only when a defect reproduces on two products.

## License

MIT, see [LICENSE](LICENSE).
