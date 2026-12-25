# Background, limits and development

[Enterprise](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md) · [Solo](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md) · [Steps](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md) · [Checks](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md) · [Install](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/install.md) · **Background and limits** · [Workflow reference](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md)

## What is in the package

| Skill | Role |
|---|---|
| `task-brief` | Intake: turns a raw request (multi-ask, vague adjectives, images, links) into a linted brief. An independent judge checks it before it routes the work |
| `feature-wave` | Phase A (intent, concept, prototype) and the autonomous build: plan, stages, audit, repair, hand-off |
| `acceptance-testing` | Tests a finished feature like a user would and leaves a test file to run again. In a wave: test cases derived from the ACs (ISTQB process), with evidence and a completion report |

Agents, one job each:

| Agent | Job |
|---|---|
| `business-analyst` | checks the requirements at every step: brief, intent, rules with their prototype, spec and plan against what was approved |
| `solution-architect` | challenges the plan before the build; advises on architecture and performance |
| `ux-designer` | reviews screens and flows; proposes them for a new interface |
| `backend-engineer`, `frontend-engineer`, `mobile-engineer`, `devops-engineer`, `software-engineer` | build; the last one takes what the others do not cover |
| `code-reviewer`, `qa-engineer`, `security-engineer` | check a stage; the QA engineer also reviews test cases when somebody asks for it |

The Researcher is Claude Code's own `general-purpose` agent. Whoever reviews is a fresh agent that did not write or propose what it reads, also when both carry the same title.

Scripts: `wave` (ledger CLI), `phase-a.mjs`, `proto-gen.mjs`, `proto-check.mjs`, `design-compare.mjs`, `brief.mjs`, `qa.mjs`.

Agent sources live in two folders: `core/agents/` holds the business analyst (the Phase A checks); `base/agents/` holds the other 10. The build merges both into `.claude/agents/`.

## Product knowledge

UI controls, CSS, settled UX patterns and help-site facts with sources belong in a **pack** per product (`~/.claude/packs/<product>/`), never in the shared skill. `phase-a.mjs lint pack` checks that every fact cites a primary source or says `unverified`. Format: `skills/feature-wave/packs.md`.

## Known limits

- **Measured once, on a small sample.** A blind replay (2026-12-21) ran 3 requests on a synthetic shop app, each with Spec Kit's commands and with Feature Wave 5.2 solo, scored against hidden answers. Research was even (21 vs 20 of 22 existing rules kept). The no-question rule lost: it guessed 4 of 8 owner-only decisions wrong, Spec Kit asked and got 7 of 8. 5.3 asks those decisions. The prototype and independent reviewers were not part of that replay, and the build-phase gates have not yet run on a real wave.
- Scripts check structure and sources, not truth. A well-formed file can still be wrong; that is what the independent reviewers and the QA engineer are for.
- A plan that says it changes a written rule is refused when it names nobody who allowed it. A plan that changes one without saying so is not seen by the script; the reviewers of the stage get every changed line of the documents the plan cites, and of `CLAUDE.md`, and judge it.
- Agent Teams are an experimental feature of Claude Code (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`, not in print mode, stopped when the session closes). Without them researchers, builders and test engineers are plain subagents and the lead passes messages on; `npx feature-wave check` says whether they are on. Members that stopped are replaced from disk (`wave resume`); what they said to each other and did not write down is lost.
- Claude Code features are not held back. A hook only adds a hint: when a workflow writes code (`wave verify` still needs the handoff and task list of an owner), when a mission seems to forbid tests, when a reviewer is called with a name, which would put it in the team it judges, and when the prompt of an agent sent to find something out leaves out the request, a place to look or that the repo is indexed. Whether a question to a person was needed is judged by the lead; no script checks it.
- Sessions in one folder are kept apart by the file lists of their waves and by a record of which session wrote a file (`.wave/touched.log`, filled by the Write and Edit hook). A shell command, an agent type outside this package and a member of an agent team without the hooks of `npx feature-wave --teams` leave no record. For a team the handoffs say who changed what, which is the builder's own word. A changed file that nothing accounts for is asked about at close; only a file another wave has in work, changed by a shell command of a wave without a team, is passed over and named. A test that breaks because of another session's half-done file has to be recognised by the lead.
- Builders have the tools of the session, MCP servers included. That a mail, payment or publishing tool needs the person's word is a rule in their instructions; what enforces it is Claude Code's own permission prompt. In `bypassPermissions` mode that prompt is gone, except for tools under an `ask` rule: put the tools that send, pay or publish there (`permissions.ask` in your settings, `mcp__<server>__<tool>`). [Permission modes](https://code.claude.com/docs/en/permission-modes)
- The three skills pre-approve `Bash`, `Edit` and `Write` (`allowed-tools`). "Commit only on a yes" and "stay on the branch" are therefore rules in the instructions, not prompts. If you want a prompt as well, add `Bash(git commit *)` and `Bash(git push *)` to `permissions.ask`.
- Builders and test automation engineers have no turn limit. A run that lost its way is seen by the lead, not stopped by a counter.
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
| Coverage scan, then questions | Spec Kit `clarify` and `specify` | Ten-area table in `discovery.md`; each gap gets the agent's own best answer first; a question only when nothing points to an answer and a wrong pick is expensive; all of them stand in `intent.md` for one stop |
| What the words leave out, blur or bend is found before anything is built | [IREB, requirements elicitation handbook](https://gasq.org/files/content/gasq/downloads/certification/IREB/advanced_level_elicitation_handbook_en_v2.1.pdf) | An unclear ask is told as one real case in `needs.md`, labelled clear, guess or not understood |
| Who, what, when, where, why, how (5W1H): what does the case still lack? | [Accedia, 5W1H in business analysis](https://accedia.com/insights/blog/using-the-5w-1h-method-for-software-business-analysis) | A check of each case in `needs.md`; a hole becomes a question for the research. It shows what is missing, not what is misunderstood |
| Fit–gap: the need against what the software does today | [Microsoft, fit-gap analysis](https://learn.microsoft.com/en-us/training/modules/fit-gap-analysis/4-analysis) | The same case put through today's software, then one decision per ask: explain, set, fix, add, ask |
| Requirements checklist | Spec Kit `checklist` | `spec/checklists/requirements.md` on the behaviour spec, linted |
| Tasks derived from the plan, parallel marks | Spec Kit `tasks` | `plan/tasks.md` with `[P]`; one builder per group |
| Ask when it happened, not why it is wanted | [Shape Up](https://basecamp.com/shapeup/1.2-chapter-03) | The real moment told in `intent.md` |
| The problem, not the solution | [NASA, how to write a good requirement](https://www.nasa.gov/reference/appendix-c-how-to-write-a-good-requirement/) | Each sentence of `intent.md` is asked whether it would hold with another solution |
| Mark little, and mark what matters | [Digital.gov, plain language](https://digital.gov/guides/plain-language/design), [WCAG 1.4.1, use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) | Bold, italic and 🔴 on `intent.md` have one meaning each, and the words say what the colour says |
| Requirement written as testable sentences | [EARS](https://alistairmavin.com/ears/), Alistair Mavin | Rules `R-n` of `req.md` |
| Several solutions compared before one is chosen | [Opportunity solution trees](https://www.producttalk.org/opportunity-solution-trees/), Teresa Torres | Options in `req.md` |
| Flow in words before layout, explicit no-gos | [Shape Up](https://basecamp.com/shapeup/1.3-chapter-04) | Breadboard and no-gos in `req.md` |
| A concrete example for a rule | [Example Mapping](https://cucumber.io/blog/bdd/example-mapping-introduction/) | `e.g.` on a rule that computes; reused as mock data and test data |
| Realistic prototype before the build | [Design Sprint](https://www.gv.com/sprint/), GV | `prototype.html` at Gate 2 |
| Whoever does the work does not judge it | [Anthropic, harness design](https://www.anthropic.com/engineering/harness-design-long-running-apps) | Independent reviewers and QA engineer; a second look at each blocking finding of a stage |
| Failing check first | [Test-driven development](https://martinfowler.com/bliki/TestDrivenDevelopment.html) | `RED:` line for each P0 criterion |
| Acceptance tests designed before the code is finished | [ATDD](https://www.agilealliance.org/glossary/atdd/), ISTQB | `testcases.yml`, designed while the build runs |
| Living spec with deltas | OpenSpec | `specs/<domain>/spec.md`; ADDED, MODIFIED, REMOVED merged at close |
| Open questions are answered or carried forward | Playbook stage 2 | Section in `req.md`, checked by the concept reviewer |
| Machine-checked traceability | AI-DLC, Spec Kit `/analyze` | `proto-check --req --ux`, `wave check-spec`, `phase-a.mjs lint` |
| Fixed budgets, circuit breakers | Shape Up | Plan review and repair round limits |
| A result per test case and configuration | Azure Test Plans (test points) | A test case passes only when every listed viewport passed |
| An approval is void when the approved content changes | GitHub protected branches (dismiss stale reviews) | `Snapshot:` on reviews, `Spec:` on the plan review |
| A person accepts what they tried | ISTQB user acceptance testing | UAT after close, bound to the build ID; never recorded by an agent |

Full mapping and sources: [docs/playbook-mapping.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/playbook-mapping.md) and [docs/research-enterprise-processes.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/research-enterprise-processes.md) (both in Vietnamese).

Why scripts and not more review, from our own waves: an independent QA engineer found a real P0/P1 defect in about 50 of 60 audited waves where the author had already marked PASS; checklists written as prose were filled in 0 of 10 sampled waves; and in two runs of the same request the reviewer passed an entry point that the product's help pages contradict. The stage layout follows GitHub Spec Kit; its analyze and checklists are run by the agent itself, so here they became scripts.

Spec Kit names map to Feature Wave like this: specify and clarify → Phase A: `intent.md`, then `req.md` and the prototype · spec in build detail → `spec/spec.md` · plan → `plan/plan.md` · tasks → `plan/tasks.md` · analyze → `wave check-spec` (four severity levels) · implement → one builder per `[P]` group, failing check first for P0 · verify → `wave verify` with an independent QA engineer. OpenSpec's living spec → `specs/<domain>/spec.md`, merged at close. `wave status` prints the same phases on one line.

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

Rule for changes: a lesson about one product goes into that product's pack. Change the shared skill only when a defect reproduces on two products. How the automation loops were tuned in 5.1.0, with evidence from 70 real waves (a record; roles and limits have changed since): [docs/automation-audit.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/automation-audit.md). When to re-check the package against Claude Code: [MAINTENANCE.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/MAINTENANCE.md).
