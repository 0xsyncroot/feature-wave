# Feature Wave · Solo

**Claude Code skills for an AI-native SDLC, for one developer.** You give the goal and look at the result. The agent agrees on intent and a clickable prototype with itself first, then plans, builds and verifies.

| [Enterprise](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md) | **Solo** (this page) | [Workflow reference](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md) |
|---|---|---|

> Unofficial community project. Not affiliated with or endorsed by Anthropic.

**Change an existing product and check what must keep working.** Feature Wave is a set of three Claude Code skills. A *wave* is one scoped change, with a brief, a plan, checks on the working build and a record of the result.

> Give new orders free shipping from ₫500,000 in items. Keep the original fee on every finalized invoice.

That request creates two checks. A new cart at the threshold must qualify. An invoice issued yesterday must still show the fee the customer paid.

[Evidence, failures and exceptions in depth](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md) · [View the other edition](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md)

Feature Wave is an independent community project. The stages follow [Anthropic’s AI-native SDLC playbook](https://assets.claude.com/5f640b0ae71b855ddd9989d43952da707f62866f.pdf#page=9).

## How a wave runs

A wave goes through four parts. Before any code: settle the problem (intent), then what the product will do (requirement and clickable prototype). After that, the build runs on its own, and the wave ends by writing its lessons back to the product. Each step reads named sources, writes one file and passes a check before the next step starts. The examples use the free-shipping request above.

![Before code: request, intent, Gate 1, requirement and prototype, Gate 2. After Gate 2: behaviour spec, plan and tasks, build, verify and close run automatically. A person then tries the build.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-0-overview-solo.svg)

Nobody waits at the gates: independent agents and scripts pass them, and the agent reports in the conversation. The agent asks you only business decisions that research could not settle, one at a time.


<details>
<summary><strong>The wave folder (5.3)</strong></summary>

```
.wave/<slug>/
  task.md  wave.json  STATUS.md  ASKS.md  BRIEF.md  report.md  LAYOUT
  intent/     raw.md  answers/  discovery.md  decisions.md  intent.md  ref/
  concept/    req.md  canvas/  storyboard.json  places/  prototype.html   Phase A, approved at Gate 2
  spec/       spec.md  checklists/                                  after Gate 2: each rule in build detail
  plan/       plan.md  tasks.md  research/  contracts/  history/
  build/      handoff/  inbox/  tasks/  design/ref/  design/screens/
  evidence/   INDEX.md  trace.md  review/  audit/  compare/  checks/
  work/       scratch/  wt/        notes and worktrees; scratch is deleted at close
.qa/<slug>/
  probes/<owner>/                 Playwright and other one-off scripts; deleted at close
  tests/                          acceptance tests (acceptance-testing)
```

The wave folder keeps documents and evidence only. `wave paths <slug>` prints where each file goes and lists stray files; start, verify and close refuse a stray file, and any script or tool output (`.mjs`, `.py`, a Playwright test, `node_modules`, `test-results`) inside the wave. Waves started before 5.3 keep their flat files.

</details>

### 1. Intent: did we understand the problem?

![Intent: record the request in raw.md, research into discovery.md, ask only what research cannot settle into decisions.md, write intent.md, then Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-1-intent-solo.svg)

The table lists every step with what it reads and writes.

| Step | Reads | Writes |
|---|---|---|
| Read the request | Your words, attachments, earlier messages | `raw.md`: who it is for and at what moment |
| Ask how the job is done today | The team's wiki (a folder of .md files or an MCP server), help sites, earlier requests. The lead writes two to four whole questions, as a person would ask a colleague; each goes to its own agent, all at once, which reads the source by the project's own rules (CLAUDE.md, MCP tools) | One answer with sources per question in `answers/`; a script refuses a wave without them |
| Research today's product | Matching lessons from earlier waves, the product's capability list, the code (CodeGraph when indexed), help pages, the running screen | `discovery.md` (each fact with its source), screenshots in `ref/` |
| Separate the problem from the means | `raw.md`, `discovery.md` | The problem (X) and the means the request names (Y) |
| Rate ten areas | `discovery.md` | A coverage table: scope, data, flow, non-functional, integrations, edge cases, constraints, terms, completion, placeholders; each clear, partial or missing, with evidence |
| Settle unknowns | `discovery.md`, the code, the web, the running product | Researchable: back to research. Reversible: the agent decides and gives a reason. Business, only after the search is written down (code searched, web queries and what they found): one question at a time, recommended option first, at most 5. Recorded in `decisions.md` |
| Write the intent | The template and the files above | `intent.md`, at most 60 lines, every fact with its source |
| Check, then Gate 1 | `intent.md` and its sources | `evidence/review/intent-r<n>.md`, the gate record |
| Freeze | `intent.md` | Its fingerprint in the `Built from:` line of `req.md` |

Example facts in `discovery.md`:

> The shipping fee is a flat ₫15,000 · `checkout/fees.py:22`
> An invoice stores the fee at the time it is issued · `billing/invoice.py:48`

A script checks the form of both files: the person and moment, the entry point, the lessons that apply, five research steps per unknown, options for every question. An independent agent checks each fact against its source and tries to answer open questions itself. Answers given before Gate 1 update every file they touch. After Gate 1 the intent does not change; a new goal becomes a new request.

### 2. Requirement and prototype: is this what the product should do?

![Requirement and prototype: req.md, storyboard.json, a generated prototype.html, two independent reviews, then Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-2-concept-solo.svg)

The table lists every step with what it reads and writes.

| Step | Reads | Writes |
|---|---|---|
| Write the requirement | `intent.md`, `discovery.md`, the living spec, the code that applies today's rules, help pages, the product's UX patterns and terms, `decisions.md` | `req.md`: options, screens and links, rules, states, affected systems, each with its source |
| Look up missing facts | Code, help pages, running product | New facts at the end of `discovery.md` |
| Study the screen today | Its code (CodeGraph) or wiki and help pages, screenshots | More facts in `discovery.md` |
| Collect the real controls, once per product | The product's own component source | A kit in the product pack: the real components, fonts and styles in one file, and a catalog with two real usages of each (React; other products: markup and styles captured from the running product) |
| No controls yet (a new product) | The product's colours and font, if any | The built-in control set, on a written [standard](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/core/skills/feature-wave/default-ui/STANDARD.md) for type, sizes, spacing and contrast. A product with its own look sets its measured values on top and redraws only what differs |
| Draw the screens with Claude Design, when the account has it | A drawing brief a script writes from `req.md` and `intent.md`; the product's design system | One private canvas with an artboard per screen and state. You can change it by hand. A script reads it back into `canvas/`, `places/` and `storyboard.json`, and stops when a screen is missing or a word differs from the requirement |
| Without Claude Design: draft by script, then lay out | `req.md`, `intent.md`, the catalog of controls | `storyboard.json` and one file per screen in `places/`: every screen, link, rule and state of the requirement, clickable at once, then with the real order, wording and mock data |
| Generate the prototype | `storyboard.json` | `prototype.html` (by script, never by hand), a click-through report and screenshots |
| Review, then Gate 2 | All of the above | `evidence/review/design-r<n>.md`, `evidence/review/concept-r<n>.md`, the gate record |

The intent says what problem; the requirement says what the product will do and how it is used, never how it is built. Rules are one testable sentence each:

> R-2 · When the item subtotal reaches ₫500,000, the system shall show a shipping fee of ₫0. · source: intent.md:14
> R-4 · If an invoice was issued before the change, then the system shall show the fee it stored. · source: discovery.md:9

A rule with a formula gets a small calculation in the storyboard, so the prototype computes from what the reviewer types: three items at ₫150,000 show ₫450,000.

Scripts check that every option, rule and state names a source, and that cited lines of the wave's own files, decisions and UX patterns exist (code paths and URLs are checked by form); that a rule the agent decided alone sets no number; that the storyboard has the requirement's screens, links and rules per screen; that the prototype is exactly the generator's output; and that every rule appears on a reachable screen. Two independent agents review design and content; each review carries fingerprints of `req.md` and `prototype.html`, so a later change needs a new round.

Feedback on the prototype goes down the chain from the highest file it touches: `req.md` first, then the canvas or the storyboard, then a generated prototype and a new review round. Fixing the prototype alone fails the checks.

<details>
<summary><strong>The prompts the agent answers (shortened)</strong></summary>

Intent: "Read the request in raw.md. Before asking anything, find out how the product works today where this request lands. First give each source one whole question through its own agent. Separate the real problem from any means the request names. Settle every unknown you can by research; ask only what changes the build, with options. Write intent.md, every fact with its source."

Requirement: "Read the approved intent.md and write the requirement for adding it to the existing product. Ground every part in how the product works today. End every option, rule and state with its source. Describe any concern, especially where policies contradict each other."

Storyboard: "Turn this draft into the screens a user of this product would recognise: keep its places, links, rules and states; the first place as the screen is today; real controls; mock data from each rule's example; a source for each place."

The full prompts are in `front.md` and `prototype.md` of the skill.

</details>

### 3. Automatic build

![Build: spec.md details every approved rule, then plan.md, tasks.md, the build, review and audit on the real build, retro and close.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-3-build-solo.svg)

The table lists every step with what it reads and writes.

| Step | Who | Writes | Checked by |
|---|---|---|---|
| Compile the brief | Lead | `task.md`: one acceptance criterion per rule, decisions, non-goals | `brief.mjs lint` |
| Behaviour spec | Lead | `spec/spec.md` (5.3 waves with Phase A): each approved rule with scenarios on concrete data (the limit and just past it for a number), data, exact messages, permissions and its check; `spec/checklists/requirements.md` | `phase-a.mjs lint spec` in `wave check-spec`: a section for every rule of `req.md` and no new one, still built from the approved `req.md` and prototype |
| Plan | Lead, researchers | `plan/plan.md` (`spec.md` in older waves), on Spec Kit's plan: summary, technical context, reuse, contracts and data model, project rules check, stages with owners, Verification rows (IDs only), technical decisions, risks and rollback; `plan/research/` | `wave check-spec`: every criterion and K-n has a Verification row with a test command and a priority |
| Intent check | `intent-reviewer` (mission fidelity) | `evidence/review/fidelity-r<n>.md`: each ask and rule `same`, `narrowed`, `widened`, `changed` or `missing` in spec and plan; each invented behaviour; gaps (a wrong build a planned check would let pass), hints for the test cases | start, verify and close refuse until the newest round cites the current files, every row is `same` and no finding is a blocker |
| Tasks | Lead | `plan/tasks.md`: `- [ ] T001 [P] [S1] <action> in \`path\``, setup → foundation → one phase per stage → polish | `wave check-spec`: every stage has tasks, every task names files its stage owns, a `[P]` task shares no file |
| Plan check | `wave-critic` | `evidence/review/plan-r<n>.md` or `critic-*.md` | when the plan has shared contracts, a data model or migration, a destructive step or more than one owner; `wave start` refuses without its APPROVE |
| Test cases, while the build runs | `test-designer`, `test-reviewer` (acceptance-testing) | `.qa/<slug>/testcases.yml` from `task.md`, the plan's Verification rows, every scenario of `spec/spec.md` and every screen of the approved prototype, `walks.json` (one walk per screen and state, drafted by script, taken on prototype and build); `testcases.md`, the generated map a person reads | `qa.mjs lint`: a case per scenario, no vague or unrunnable case; the review cites the `Cases:` line; `wave verify` refuses a stage until they are reviewed on the current set |
| Changes during the build | Lead | The changed file, top down: `spec.md` → `plan.md` → `tasks.md` → test cases; `evidence/trace.md`: what changed, after which source, why, IDs | `wave trace`: from the first `wave start`, start, verify and close refuse a file that changed, or whose source changed, without a stamp |
| Build in stages | One builder per `[P]` group, no fixed number; one writer per file. Two or more are an agent team and settle interfaces with each other directly. Backend, frontend and AI build at the same time against a locked contract; `wave check-spec` refuses a stage that waits for another without a shared file or a reason | Code, progress in `build/tasks/`, the handoff saved after every task, a `RED:` line per P0 criterion | `wave start`; the task list and `RED:` lines at `wave verify`. Unit tests stay in the product repo |
| Review and audit | One workflow per stage (`wave stage-check`): `code-reviewer`, `wave-auditor`, and `security-engineer` when the plan names the risk, on the same build; one more agent tries to refute the findings. Performance is measured when the plan names the risk | `evidence/review/`, `evidence/audit/`, each bound to the build it checked; a checker without a result is named; the stage's P0 test cases run as its smoke | `wave verify` refuses the stage until its smoke run passes |
| Review index | `wave` (script) | `evidence/INDEX.md`, rewritten at every wave command: for each check the number of rounds (`-r1`, `-r2`, …), the round that counts, whether it covers the files as they are now, and what each refused round asked to fix | generated from the reports; `STATUS.md` and `report.md` point to it |
| Repair | The owner of the failing part | — | `wave retry`: at the round limit the stage is held. The lead releases it once, with a fresh diagnosis and another approach (`wave unblock --lead`); held again, a person decides |
| Stuck, or a choice to make | Lead | `evidence/asks.md`: each question put to a person, and where the answer was looked for first | A hook. The lead looks it up (CodeGraph, the wave's files, the wiki through its own agent, the running product) and decides what can be undone. A question card needs a record (`wave ask`): access, cost, irreversible, scope, a business rule the sources do not settle, a new visual direction, leaving a test out |
| Tests held back | Lead | `Tests run by: <who> → <result file>` in the mission | The same hook refuses a mission that forbids tests without that line. `wave verify` refuses a test task marked `skipped:` without a person's words |
| Final test run | `acceptance-testing` | `.qa/<slug>/` (lasting tests in `tests/`, throwaway scripts in `probes/`), `report.html` | `qa.mjs`; `wave close` needs a passing run registered for the final build, in every wave |
| Retro | Lead | `retro.md`: events, causes, lessons | `wave retro`, `phase-a.mjs lessons apply` |
| Close | Lead | `report.md`; the approved rules merged into the product's living spec | `wave close`: every criterion met, keep-working checks met, no undeclared file, no stray file in the wave folder |
| Hand-off | A person | Their verbatim reply | `wave accept` or `wave return` |

### 4. Lessons: what a wave learns and how the next one uses it

![At the start a wave reads the product pack lessons that apply. At the end the retro turns the events of the wave into lessons and writes them back to the pack.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-4-lessons.svg)

Lessons live with the product, not in the skill: in its pack (`~/.claude/packs/<product>/`, or the pack discovery.md names). They are drawn from what happened in the wave, never written from memory.

| File | Written when | Read when |
|---|---|---|
| `<pack>/lessons.md` | Close: `phase-a.mjs lessons apply` applies the retro rows as small edits (add, sharpen, confirm, mark outdated) | Start: `phase-a.mjs lessons <pack> --request raw.md` prints the groups and the lessons that share terms with the request; discovery.md marks each `applies` or `outdated` |
| `<pack>/lessons-archive.md` | Close: outdated lessons, and those unconfirmed for 180 days | Never by a wave; a row comes back with a fresh source |
| `<pack>/capabilities.md`, `ux.md`, `glossary.md` | By hand or a maintenance wave, each line with its source | Research, req.md, the prototype check (`proto-check --ux`) and the reviews |
| `specs/<domain>/spec.md` (living spec) | Close: `living-spec.mjs merge` adds, changes or removes rules from spec.md | Research before code (`living-spec.mjs show`) |
| `W/retro.md` | End of the wave: `wave retro` lists the events (repairs, returns, blocks, extra review rounds, a person's decisions); the lead fills cause, evidence and the lesson | Close refuses until it is done |

A lesson passes three tests: its event cost a repair, a block, a return or a correction; its source file shows it; a later wave on this product can act on it. A defect of the skill itself goes to report.md and changes the skill only when it shows on two products.

## Install

Requirements: [Claude Code](https://claude.com/claude-code), Node.js 20+. `proto-check`, `design-compare` and `acceptance-testing` also need Playwright.

```bash
npx feature-wave --dry-run                  # show the plan first
npx feature-wave                            # install or upgrade the solo edition
npx feature-wave check                      # read-only health check
npx feature-wave restore                    # undo the last install, upgrade or uninstall
npx feature-wave uninstall                  # remove everything it installed: skills, agents, the CLAUDE.md block
```

Deleting a skill folder by hand breaks nothing: Feature Wave 5.x writes no hook into `settings.json`. Its one hook, in the skill and agent files, refuses a script written into a wave folder and passes when its script is gone. `check` then lists the missing files, and `uninstall` removes the rest and returns your folder to how it was before the install.

It installs into `~/.claude` (or `$CLAUDE_CONFIG_DIR`) for all your projects. Restart Claude Code after installing. What the installer changes and how to undo it: [Install](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md#install).

## Use

```text
/task-brief <what you want, in your own words>
```

`task-brief` picks one of two routes. **direct**: a small, reversible fix with a known cause; a failing test, then the fix. **feature-wave**: everything else; each step runs on its own condition, and the test cases are designed and reviewed before any code is built.

Files go to `.wave/<slug>/` in your project, in the folders `intent/`, `concept/`, `spec/`, `plan/`, `build/`, `evidence/` and `work/` (`wave paths <slug>` prints each path), plus `task.md` and `wave.json` (the build ledger). Test cases and test runs go to `.qa/<slug>/`: `testcases.yml`, the generated map `testcases.md`, `tests/`, `runs/` and `report.html`.

What's inside, design choices, known limits and development: see the [main page](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md#whats-inside).

## License

MIT, see [LICENSE](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/LICENSE).
