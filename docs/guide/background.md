# Background, limits and development

[Enterprise](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md) · [Solo](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md) · [Steps](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md) · [Checks](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md) · [Install](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/install.md) · **Background and limits** · [Workflow reference](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md)

## What is in the package

| Skill | Role |
|---|---|
| `task-brief` | Intake: turns a raw request (multi-ask, vague adjectives, images, links) into a linted brief. An independent judge checks it before it routes the work |
| `feature-wave` | Phase A (intent, concept, prototype) and the autonomous build: plan, stages, audit, repair, hand-off |
| `acceptance-testing` | Browser acceptance and regression tests derived from the ACs (ISTQB process), with evidence and a completion report |

Agents: `intent-reviewer`, `wave-critic`, `wave-auditor`, `wave-design-reviewer`, `test-designer`, `test-executor` and `test-reviewer`, plus builders (`wave-builder`, frontend, backend, database, mobile, DevOps, game), `wave-researcher`, `code-reviewer`, advisors (business analyst, solution architect, UI/UX, security, performance) and `brief-judge`.

Scripts: `wave` (ledger CLI), `phase-a.mjs`, `proto-gen.mjs`, `proto-check.mjs`, `design-compare.mjs`, `brief.mjs`, `qa.mjs`.

Agent sources live in two folders: `core/agents/` holds the Phase A reviewer, `base/agents/` the other 21 roles. The build merges both into `.claude/agents/`.

## Product knowledge

UI controls, CSS, settled UX patterns and help-site facts with sources belong in a **pack** per product (`~/.claude/packs/<product>/`), never in the shared skill. `phase-a.mjs lint pack` checks that every fact cites a primary source or says `unverified`. Format: `skills/feature-wave/packs.md`.

## Known limits

- **Measured once, on a small sample.** A blind replay (2026-12-21) ran 3 requests on a synthetic shop app, each with Spec Kit's commands and with Feature Wave 5.2 solo, scored against hidden answers. Research was even (21 vs 20 of 22 existing rules kept). The no-question rule lost: it guessed 4 of 8 owner-only decisions wrong, Spec Kit asked and got 7 of 8. 5.3 asks those decisions. The prototype and independent reviewers were not part of that replay, and the build-phase gates have not yet run on a real wave.
- Scripts check structure and sources, not truth. A well-formed file can still be wrong; that is what the independent reviewers and the auditor are for.
- Agent Teams are an experimental feature of Claude Code (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`, not in print mode, stopped when the session closes). Without them the builders are plain subagents and the lead passes messages on. Members that stopped are replaced from disk (`wave resume`); what they said to each other and did not write down is lost.
- The hook that keeps product code out of workflows recognises a workflow by the builder roles or worktrees it names. A workflow that gives code to an agent without a role passes it; `wave verify` then still needs the handoff and the task list of an assigned builder.
- The question hook runs from the moment the skill starts in a session. After you resume in a new session, start the skill again. It reads what the agent declares: a wrong reason in `wave ask` shows in `evidence/asks.md` and in the report, it is not detected.
- `proto-check` explores every state. A prototype with many state keys can take about 15 minutes; keep keys small with `data-enter`.
- Real controls work for React apps (tried on four: Next.js and Vite, Tailwind 3 and 4). For other products the prototype is only as faithful as the markup and styles captured in the pack; missing controls are marked as approximations (`≈`).
- `proto-walk` compares what a person sees: steps, wording, states and the look of controls. It says nothing about stored data, permissions or speed; the test cases of the rules do. It was tried on changed copies of a prototype and on three separately written builds of one feature (one good, one with other controls, one with defects), not yet on a finished wave.
- Enterprise approval relies on your Git server's branch protection. The example hooks and managed settings are not enforcement on their own.
- The CLI cannot tell a person from an agent. UAT acceptance is a recorded verbatim quote, and the rule that only a person's reply is recorded is a rule, not a guarantee.
- Without git, the changed-file check cannot run. The wave shows it as a limit, not as a pass.

## Where the practices come from

| Practice | Source | In Feature Wave |
|---|---|---|
| Intent before spec, spec before code | AI-native SDLC playbook, stages 1-2 | `intent.md` → `req.md` + prototype |
| People approve only what agents cannot judge | Playbook | Gates 1 and 2 only; the plan gate is an agent |
| Research record before asking | GitHub Spec Kit, AWS AI-DLC | Five-rung unknown log; a question needs the code searched and the web queries with what they found |
| Coverage scan, one question at a time | Spec Kit `clarify` | Ten-area table in `discovery.md`; at most 5 questions, recommended option first |
| Requirements checklist | Spec Kit `checklist` | `spec/checklists/requirements.md` on the behaviour spec, linted |
| Tasks derived from the plan, parallel marks | Spec Kit `tasks` | `plan/tasks.md` with `[P]`; one builder per group |
| Requirement written as testable sentences | [EARS](https://alistairmavin.com/ears/), Alistair Mavin | Rules `R-n` of `req.md` |
| Several solutions compared before one is chosen | [Opportunity solution trees](https://www.producttalk.org/opportunity-solution-trees/), Teresa Torres | Options in `req.md` |
| Flow in words before layout, explicit no-gos | [Shape Up](https://basecamp.com/shapeup/1.3-chapter-04) | Breadboard and no-gos in `req.md` |
| A concrete example for a rule | [Example Mapping](https://cucumber.io/blog/bdd/example-mapping-introduction/) | `e.g.` on a rule that computes; reused as mock data and test data |
| Realistic prototype before the build | [Design Sprint](https://www.gv.com/sprint/), GV | `prototype.html` at Gate 2 |
| Whoever does the work does not judge it | [Anthropic, harness design](https://www.anthropic.com/engineering/harness-design-long-running-apps) | Independent reviewers and auditor; a second look at each blocking finding of a stage |
| Failing check first | [Test-driven development](https://martinfowler.com/bliki/TestDrivenDevelopment.html) | `RED:` line for each P0 criterion |
| Acceptance tests designed before the code is finished | [ATDD](https://www.agilealliance.org/glossary/atdd/), ISTQB | `testcases.yml`, designed while the build runs |
| Living spec with deltas | OpenSpec | `specs/<domain>/spec.md`; ADDED, MODIFIED, REMOVED merged at close |
| Open questions are answered or carried forward | Playbook stage 2 | Section in `req.md`, checked by the concept reviewer |
| Machine-checked traceability | AI-DLC, Spec Kit `/analyze` | `proto-check --req --ux`, `wave check-spec`, `phase-a.mjs lint` |
| Fixed budgets, circuit breakers | Shape Up | Review, critic and repair round limits |
| A result per test case and configuration | Azure Test Plans (test points) | A test case passes only when every listed viewport passed |
| An approval is void when the approved content changes | GitHub protected branches (dismiss stale reviews) | `Snapshot:` on reviews, `Spec:` on the plan review |
| A person accepts what they tried | ISTQB user acceptance testing | UAT after close, bound to the build ID; never recorded by an agent |

Full mapping and sources: [docs/playbook-mapping.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/playbook-mapping.md) and [docs/research-enterprise-processes.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/research-enterprise-processes.md) (both in Vietnamese).

Why scripts and not more review, from our own waves: an independent auditor found a real P0/P1 defect in about 50 of 60 audited waves where the author had already marked PASS; checklists written as prose were filled in 0 of 10 sampled waves; and in two runs of the same request the reviewer passed an entry point that the product's help pages contradict. The stage layout follows GitHub Spec Kit; its analyze and checklists are run by the agent itself, so here they became scripts.

Spec Kit names map to Feature Wave like this: specify and clarify → Phase A: `intent.md`, then `req.md` and the prototype · spec in build detail → `spec/spec.md` · plan → `plan/plan.md` · tasks → `plan/tasks.md` · analyze → `wave check-spec` (four severity levels) · implement → one builder per `[P]` group, failing check first for P0 · verify → `wave verify` with an independent auditor. OpenSpec's living spec → `specs/<domain>/spec.md`, merged at close. `wave status` prints the same phases on one line.

Measured on a real customer request (not published) with two independent runs to Gate 2: rule coverage on the prototype went from 26/33 to 29/29, for about 7% more output tokens.

## Development

`src/` holds the command-line scripts in TypeScript. The build bundles each into one `.mjs` for Node 20, so an installed machine needs neither TypeScript nor any package. `base/` holds the build machinery carried from 3.x, `core/` the shared Phase A overlay, and `editions/` the per-edition files. A file lives in base or core, never both: the build fails on a duplicate. Editions may override.

```bash
npm run build                               # bundles src/ and assembles dist/solo and dist/enterprise
npm run lint                                # types, then both built editions
npm test                                    # everything in tests/, run against the built solo payload
node tools/skill_page.cjs                   # regenerates the 40 diagrams in docs/images/skill-page/, and 12 of them in Vietnamese in vi/
```

`README.md` is the enterprise page, `README.vi.md` its Vietnamese version, and `SOLO.md` the solo page. They stay short, one idea per table cell; the details they share are in `docs/guide/`. `REFERENCE.md` is the workflow reference. A change to a stage updates the guide page it belongs to and the diagrams. The editions share all code. The build sets the edition in the bundled scripts and filters the package; the files that differ are `skills/feature-wave/gates.md`, plus `CLAUDE-snippet.md` and `managed-settings.example.json` in the enterprise edition.

Put private product or project names that must never appear in the shared skill in `tools/private-terms.txt`, one per line. The file is git-ignored; lint fails when any name appears.

`npm pack` runs build, lint and both test suites first (`prepack`).

Rule for changes: a lesson about one product goes into that product's pack. Change the shared skill only when a defect reproduces on two products. How the automation loops were tuned, with evidence from 70 real waves: [docs/automation-audit.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/automation-audit.md). When to re-check the package against Claude Code: [MAINTENANCE.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/MAINTENANCE.md).
