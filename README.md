# Feature Wave

**Claude Code skills for an AI-native SDLC.** The agent agrees on intent and a clickable prototype first, then plans, builds and verifies on its own. Built on Anthropic's [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook). Ships as a **solo** edition for one developer and an **enterprise** edition with PO gates on pull requests.

[![npm](https://img.shields.io/npm/v/feature-wave)](https://www.npmjs.com/package/feature-wave) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/LICENSE) [![GitHub](https://img.shields.io/badge/GitHub-0xsyncroot%2Ffeature--wave-181717?logo=github)](https://github.com/0xsyncroot/sdlc-native-wave) ![Claude Code](https://img.shields.io/badge/Claude%20Code-skills-d97706)

> Unofficial community project. Not affiliated with or endorsed by Anthropic.

| **Enterprise** (this page) | [Solo](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md) | [Workflow reference](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md) |
|---|---|---|

**Change an existing product and check what must keep working.** Feature Wave is a set of three Claude Code skills. A *wave* is one scoped change, with a brief, a plan, checks on the working build and a record of the result.

> Give new orders free shipping from ₫500,000 in items. Keep the original fee on every finalized invoice.

That request creates two checks. A new cart at the threshold must qualify. An invoice issued yesterday must still show the fee the customer paid.

[Evidence, failures and exceptions in depth](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md) · [View the other edition](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md)

Feature Wave is an independent community project. The stages follow [Anthropic’s AI-native SDLC playbook](https://assets.claude.com/5f640b0ae71b855ddd9989d43952da707f62866f.pdf#page=9).

## How a wave runs

A wave goes through four parts. Before any code: settle the problem (intent), then what the product will do (requirement and clickable prototype). After that, the build runs on its own, and the wave ends by writing its lessons back to the product. Each step reads named sources, writes one file and passes a check before the next step starts. The examples use the free-shipping request above.

![Before code: request, intent, Gate 1, requirement and prototype, Gate 2. After Gate 2: behaviour spec, plan and tasks, build, verify and close run automatically. A person then tries the build.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-0-overview-enterprise.svg)

The product owner approves Gate 1 and Gate 2. Everything after Gate 2 is automatic.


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

![Intent: record the request in raw.md, research into discovery.md, ask only what research cannot settle into decisions.md, write intent.md, then Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-1-intent-enterprise.svg)

The table lists every step with what it reads and writes.

| Step | Reads | Writes |
|---|---|---|
| Read the request | Your words, attachments, earlier messages | `raw.md`: who it is for and at what moment |
| Ask how the job is done today | The team's wiki (a folder of .md files or an MCP server), help sites, earlier requests. The lead writes two to four whole questions, as a person would ask a colleague; each goes to its own agent, all at once, which reads the source by the project's own rules (CLAUDE.md, MCP tools) | One answer with sources per question in `answers/`; a script refuses a wave without them |
| Research today's product | Matching lessons from earlier waves, the product's capability list, the code (CodeGraph when indexed), help pages, the running screen | `discovery.md` (each fact with its source), `discovery-web.md`, screenshots in `ref/` |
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

![Requirement and prototype: req.md, storyboard.json, a generated prototype.html, two independent reviews, then Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-2-concept-enterprise.svg)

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

![Build: spec.md details every approved rule, then plan.md, tasks.md, the build, review and audit on the real build, retro and close.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-3-build-enterprise.svg)

The table lists every step with what it reads and writes.

| Step | Who | Writes | Checked by |
|---|---|---|---|
| Compile the brief | Lead | `task.md`: one acceptance criterion per rule, decisions, non-goals | `brief.mjs lint` |
| Behaviour spec | Lead | `spec/spec.md` (5.3 waves with Phase A): each approved rule with scenarios on concrete data (the limit and just past it for a number), data, exact messages, permissions and its check; `spec/checklists/requirements.md` | `phase-a.mjs lint spec` in `wave check-spec`: a section for every rule of `req.md` and no new one, still built from the approved `req.md` and prototype |
| Plan | Lead, researchers | `plan/plan.md` (`spec.md` in older waves), on Spec Kit's plan: summary, technical context, reuse, contracts and data model, project rules check, stages with owners, Verification rows (IDs only), technical decisions, risks and rollback; `plan/research/` | `wave check-spec`: every criterion and K-n has a Verification row with a test command and a priority |
| Intent check | `intent-reviewer` (mission fidelity) | `evidence/review/fidelity-r<n>.md`: each ask and rule `same`, `narrowed`, `widened`, `changed` or `missing` in spec and plan; each invented behaviour; gaps (a wrong build a planned check would let pass), hints for the test cases | start, verify and close refuse until the newest round cites the current files, every row is `same` and no finding is a blocker |
| Tasks | Lead | `plan/tasks.md`: `- [ ] T001 [P] [S1] <action> in \`path\``, setup → foundation → one phase per stage → polish | `wave check-spec`: every stage has tasks, every task names files its stage owns, a `[P]` task shares no file |
| Plan check | `wave-critic` | `evidence/review/plan-r<n>.md` | every wave; recorded in `GATES.md`; a later plan change needs a dated Change log line |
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

## What is checked, and by whom

Two kinds of checker: a **script** (same input, same answer; it blocks the next step) and an **independent agent** (judges what a script cannot; never the author).

<details>
<summary><strong>Every check, what it catches and how</strong></summary>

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
| Lessons from every wave | Lessons forgotten, or written from memory | `wave retro` lists the wave's events (repairs, returns, complaints, blocks, extra review rounds); close refuses until each has a lesson or a reason for none. `lessons apply` adds them as small edits and refuses duplicates |
| Lessons stay current | A lesson that no longer holds, or a lessons file too long to read | `lint pack` warns on long or duplicate lessons, missing sources and lessons unconfirmed for 90 days; `lessons apply` confirms the ones a wave used and archives outdated ones |
| Requirements have sources | A rule, limit or message the agent made up | `lint req`: every option, rule and state of `req.md` names a source; cited lines, decisions and UX patterns must exist (code paths and URLs are matched by form only); a rule the agent decided alone may not set a number. The concept reviewer opens each source |
| Questions only after research | A question the code, the help pages or the web could answer | `lint discovery`: each unknown lists the code searched and the web queries with what they found; `lint intent`: a question cites its unknown |
| Build detail for every approved rule | A builder or auditor guessing data, messages or edge cases the prototype did not show | `lint spec` (5.3 waves): `spec/spec.md` has a section per rule of `req.md` with scenarios, a boundary case for a number and a check; no rule `req.md` lacks; a changed `req.md` makes it stale; `spec/checklists/requirements.md` checks the wording |
| Tasks match the plan | Builders splitting work their own way, or two parallel tasks editing one file | `wave check-spec` (5.3 waves): `plan/tasks.md` covers every stage, names owned files, and no `[P]` task shares a file |
| Wave folder stays tidy | Probes, Playwright scripts, copies and stray files spread across the wave | `wave start`, `verify` and `close` refuse a file outside the layout and any script or tool output inside the wave; scripts go to `.qa/<slug>/probes/`, deleted at close; close also refuses loose scripts at the `.qa` root |
| Feedback changes every file | A review comment fixed in the prototype only, so the requirement and the build plan disagree with what was approved | `lint concept`: the storyboard has the requirement's screens, links and rules per screen; the newest reviews carry the fingerprints of the current `req.md` and `prototype.html`; the approved intent has not changed |
| Nothing of the requirement is left out of the prototype | A prototype with only the happy path; a generated draft shown as a design | The draft is made from `req.md` by script; the gate refuses a screen, link, rule or state that is missing, and a screen that is still the draft. The click-through fails on a state no click reaches |
| Real controls, not look-alikes | A pretty screen made of controls the product does not have, or a copy of a screen that has changed since | With a kit, `proto-gen` refuses a hand-drawn button or field and an unknown component, and warns when the kit is older than the code |
| Build keeps what was approved | A build that passes its tests but lost a word, a default, a state or a step people approved; or a team arguing over pixels | One id per screen and state of the prototype runs through spec, plan, build and tests, and each step stops when one is dropped. `proto-walk` takes the same steps on both. A lost step, word or state is a defect; another control, order or look is judged once with its reason; pixels are never compared ([method](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/core/skills/feature-wave/prototype-use.md)) |
| Prototype not hand-made | A prototype edited by hand to look right | `lint concept` rebuilds it from the storyboard and compares the bytes |
| Code quality | Bugs and regressions in the diff | `code-reviewer` reviews every stage; `wave verify` refuses the stage without its PASS |
| Security | A change to login, tokens, permissions, payments, uploads or migrations that nobody reviewed for security | The script sees those file names and refuses the plan until it names the risk; then `security-engineer` must write a PASS before verify |
| Performance | A slow query or job that nobody measured | The script sees queries, jobs, imports or a time/volume limit and requires a budget line; verify needs a file with `Budget:`, `Measured:` and `Result: PASS` |
| Test first | A fix with no proof that the test could fail | Each P0 task records a `RED:` line, the failing check before the fix. The script checks that the line exists; the run itself is in the test transcript the auditor reads |
| Works on real data | Code that passes tests but not the real flow | `wave verify` needs real-data evidence (E3) and one MET row per criterion; `wave-auditor` checks each one |
| Review matches the build | A review of old code used for new code, or a later failing round ignored | Each review and audit cites `Snapshot: <sig>` from `wave snapshot`; `wave verify` counts only rounds for the current build, and all must pass |
| Test result is current | An older passing run collected late over a newer failure; desktop passed but mobile never ran; a test case edited after its run | `qa.mjs start` fixes run order before the run; a test case passes only when every listed viewport (test point) passed; an edited case makes old results stale; `wave close` recomputes the result for this build |
| Approved plan is the built plan | A spec changed after the plan review | Enterprise: the plan review cites `Spec: <sha256>`; init, start, verify and close refuse a later spec without a new Change log line |
| No change outside the plan | A file changed that no stage declared and nobody checked | `wave close` lists every file changed since BASE; each must be declared or explained with `wave scope --reason`, bound to the file's hash |
| Old behaviour still works | A fix that breaks a flow users already rely on | Each keep-working item (K-n) is a spec row with a check; close needs the auditor to mark it MET |
| A person tried it | Software that passes every check but is not what was wanted | After close, an invitation to try the build; only a person's verbatim reply is recorded as acceptance, for that build |

For security and performance, the script only decides **when** a review is required, from file names and criteria. Whether the change is safe or fast enough is still decided by the reviewer or by the measurement.

</details>

## What's inside

| Skill | Role |
|---|---|
| `task-brief` | Intake: turns a raw request (multi-ask, vague adjectives, images, links) into a linted brief. An independent judge checks it before it routes the work |
| `feature-wave` | Phase A (intent, concept, prototype) and the autonomous build: plan, stages, audit, repair, hand-off |
| `acceptance-testing` | Browser acceptance and regression tests derived from the ACs (ISTQB process), with evidence and a completion report |

Agents: `intent-reviewer`, `wave-critic`, `wave-auditor`, `wave-design-reviewer`, `test-designer`, `test-executor` and `test-reviewer`, plus builders (`wave-builder`, frontend, backend, database, mobile, DevOps, game), `wave-researcher`, `code-reviewer`, advisors (business analyst, solution architect, UI/UX, security, performance) and `brief-judge`.

Scripts: `wave` (ledger CLI), `phase-a.mjs`, `proto-gen.mjs`, `proto-check.mjs`, `design-compare.mjs`, `brief.mjs`, `qa.mjs`.

Agent sources live in two folders: `core/agents/` holds the Phase A reviewer, `base/agents/` the other 21 roles. The build merges both into `.claude/agents/`.

### Files a wave writes

```
<intents repo>/<slug>/          reviewed on PRs (flat files)
  raw.md, discovery.md, decisions.md
  intent.md                     Gate 1 PR
  req.md, prototype.html        Gate 2 PR
  ref/, review/, GATES.md       PR links and merge commits
.wave/<slug>/                   build ledger, git-excluded (folders: see "The wave folder")
  task.md, wave.json, GATES.md
  spec/spec.md                  each approved rule in build detail (after Gate 2)
  plan/plan.md, plan/tasks.md   plan and tasks
  evidence/INDEX.md             which review round counts, and why there were others
  evidence/review/plan-r<n>.md  plan check, cites Spec: <sha256>
  evidence/review/code-<stage>.md, evidence/audit/  each cites Snapshot: <sig>
  report.md                     close report with the UAT state
<pack or repo>/specs/<domain>/spec.md   living spec: rules and scenarios of spec/spec.md, merged at close
```

## Install

Requirements: [Claude Code](https://claude.com/claude-code), Node.js 20+. Tested on Windows 10/11 (Git Bash), macOS and Linux (including WSL). `proto-check`, `design-compare` and `acceptance-testing` also need Playwright.

```bash
npx feature-wave --dry-run                  # show the plan: files added, updated, removed; CLAUDE.md change
npx feature-wave                            # install or upgrade the solo edition into $CLAUDE_CONFIG_DIR or ~/.claude
npx feature-wave --edition enterprise       # enterprise edition
npx feature-wave check                      # read-only health check
npx feature-wave restore                    # undo the last install, upgrade or uninstall
npx feature-wave uninstall                  # remove everything it installed: skills, agents, the CLAUDE.md block
```

Deleting a skill folder by hand breaks nothing: Feature Wave 5.x writes no hook into `settings.json`. Its one hook, in the skill and agent files, refuses a script written into a wave folder and passes when its script is gone. The installer also removes 4.x hooks that point at deleted files. `check` then lists the missing files, and `uninstall` removes the rest and returns your folder to how it was before the install.

On Windows, run the same commands in PowerShell, cmd or Git Bash. `npx feature-wave@latest` always fetches the newest version. Restart Claude Code after installing.

### What the installer changes, and how to undo it

| It owns | How it is controlled |
|---|---|
| The skill and agent files it copies | Listed with their SHA-256 in `feature-wave-version.json`. An upgrade adds, updates and removes only these. A file you edited is reported and saved to the backup. |
| One block in your `CLAUDE.md` | Only the text between `<!-- feature-wave:start -->` and `<!-- feature-wave:end -->`. Your own text, BOM and line endings stay as they are. A hand-edited block, broken markers or two blocks stop the installer with nothing written; `--force` replaces a hand-edited block, `--no-claude-md` leaves the file alone. |
| 4.x leftovers | The 4.x `CLAUDE.md` block is replaced. 4.x hooks are removed from `settings.json`; other hooks and keys stay. 4.x launchers and profiles move to the backup (`--keep-legacy` skips this). |

Every run saves what it overwrites or removes in `backups/feature-wave-<time>/` with a journal, and rolls back by itself if any step fails. It never touches `packs/`, `.qa/`, `node_modules/` or your other settings. Upgrading keeps the installed edition; switching editions needs `--force`.

The installer puts exactly one edition on a machine; they never mix. Enterprise: also paste `CLAUDE-snippet.md` (printed by the installer) into the project or organisation `CLAUDE.md` and fill in the PO, policy owners, intents repo, the systems you change and which destructive actions the agent may run. Missing configuration never stops a wave. With no PO named, the agent asks who approves. With no intents repo, the product owner approves each gate by a reply in the session, recorded word for word, instead of a pull request merge.

From source:

```bash
git clone https://github.com/0xsyncroot/sdlc-native-wave.git
cd sdlc-native-wave
npm install                                 # TypeScript and esbuild, for building only
npm run build                               # writes dist/solo, dist/enterprise and zips
node cli.cjs --dry-run                      # same CLI as npx, run from the checkout
```

## Use

Describe the change in Claude Code. `task-brief` runs first and picks one of two routes. **direct**: a small, reversible fix with a known cause; the lead writes a failing test, then the fix. **feature-wave**: everything else; each step runs on its own condition, and the test cases are designed and reviewed before any code is built.

```text
/task-brief Customers new to the product should get their monthly report set up from the spreadsheet they already use; they only confirm the final result.
```

Or call a skill directly:

```text
/feature-wave <feature or problem description>
/feature-wave --front .wave/<slug>          # Phase A for a brief marked Front: yes
/acceptance-testing <feature> --wave <slug>
```

Product knowledge (UI controls, CSS, settled UX patterns, help-site facts with sources) belongs in a per-product **pack**, never in the shared skill. `phase-a.mjs lint pack` checks that every fact cites a primary source or says `unverified`. How lessons are written and reused: part 4 of "How a wave runs" above, and `skills/feature-wave/packs.md`.

## Design choices

| Practice | Source | In Feature Wave |
|---|---|---|
| Intent before spec, spec before code | AI-native SDLC playbook, stages 1-2 | `intent.md` → `req.md` + prototype |
| People approve only what agents cannot judge | Playbook | Gates 1 and 2 only; the plan gate is an agent |
| Research record before asking | GitHub Spec Kit, AWS AI-DLC | Five-rung unknown log; a question needs the code searched and the web queries with what they found |
| Coverage scan, one question at a time | Spec Kit `clarify` | Ten-area table in `discovery.md`; at most 5 questions, recommended option first |
| Requirements checklist | Spec Kit `checklist` | `spec/checklists/requirements.md` on the behaviour spec, linted |
| Tasks derived from the plan, parallel marks | Spec Kit `tasks` | `plan/tasks.md` with `[P]`; one builder per group |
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

## Known limits

- **Measured once, on a small sample.** A blind replay (2026-12-21) ran 3 requests on a synthetic shop app, each with Spec Kit's commands and with Feature Wave 5.2 solo, scored against hidden answers. Research was even (21 vs 20 of 22 existing rules kept). The no-question rule lost: it guessed 4 of 8 owner-only decisions wrong, Spec Kit asked and got 7 of 8. 5.3 asks those decisions. The prototype and independent reviewers were not part of that replay, and the build-phase gates have not yet run on a real wave.
- Scripts check structure and sources, not truth. A well-formed file can still be wrong; that is what the independent reviewers and the auditor are for.

- Agent Teams are an experimental feature of Claude Code (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`, not in print mode, stopped by a resume). Without them the builders are plain subagents and the lead passes messages on.
- The hook that keeps product code out of workflows recognises a workflow by the builder roles or worktrees it names. A workflow that gives code to an agent without a role passes it; `wave verify` then still needs the handoff and the task list of an assigned builder.
- The question hook runs from the moment the skill starts in a session. After you resume in a new session, start the skill again. It reads what the agent declares: a wrong reason in `wave ask` shows in `evidence/asks.md` and in the report, it is not detected.
- `proto-check` explores every state. A prototype with many state keys can take about 15 minutes; keep keys small with `data-enter`.
- Real controls work for React apps (tried on four: Next.js and Vite, Tailwind 3 and 4). For other products the prototype is only as faithful as the markup and styles captured in the pack; missing controls are marked as approximations (`≈`).
- `proto-walk` compares what a person sees: steps, wording, states and the look of controls. It says nothing about stored data, permissions or speed; the test cases of the rules do. It was tried on changed copies of a prototype and on three separately written builds of one feature (one good, one with other controls, one with defects), not yet on a finished wave.
- Enterprise approval relies on your Git server's branch protection. The example hooks and managed settings are not enforcement on their own.
- The CLI cannot tell a person from an agent. UAT acceptance is a recorded verbatim quote, and the rule that only a person's reply is recorded is a rule, not a guarantee.
- Without git, the changed-file check cannot run. The wave shows it as a limit, not as a pass.

## Development

`src/` holds the command-line scripts in TypeScript. The build bundles each into one `.mjs` for Node 20, so an installed machine needs neither TypeScript nor any package. `base/` holds the build machinery carried from 3.x, `core/` the shared Phase A overlay, and `editions/` the per-edition files. A file lives in base or core, never both: the build fails on a duplicate. Editions may override.

```bash
npm run build                               # bundles src/ and assembles dist/solo and dist/enterprise
npm run lint                                # types, then both built editions
npm test                                    # everything in tests/, run against the built solo payload
node tools/skill_page.cjs                   # regenerates the 29 diagrams in docs/images/skill-page/ (README, SOLO, REFERENCE)
```

`README.md` is the enterprise page, `SOLO.md` the solo page and `REFERENCE.md` the workflow reference for both. A change to a stage updates all three and the diagrams. The editions share all code. The build sets the edition in the bundled scripts and filters the package; the files that differ are `skills/feature-wave/gates.md`, plus `CLAUDE-snippet.md` and `managed-settings.example.json` in the enterprise edition.

Put private product or project names that must never appear in the shared skill in `tools/private-terms.txt`, one per line. The file is git-ignored; lint fails when any name appears.

`npm pack` runs build, lint and both test suites first (`prepack`).

Rule for changes: a lesson about one product goes into that product's pack. Change the shared skill only when a defect reproduces on two products. How the automation loops were tuned, with evidence from 70 real waves: [docs/automation-audit.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/automation-audit.md). When to re-check the package against Claude Code: [MAINTENANCE.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/MAINTENANCE.md).

## License

MIT, see [LICENSE](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/LICENSE). The default control set carries the Geist font (SIL OFL 1.1) and icons from Lucide (ISC); their licences sit next to the files.
