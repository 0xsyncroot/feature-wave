# Feature Wave

**Claude Code skills for an AI-native SDLC.** The agent agrees on intent and a clickable prototype first, then plans, builds and verifies on its own. Built on Anthropic's [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook). Ships as a **solo** edition for one developer and an **enterprise** edition with PO gates on pull requests.

[![npm](https://img.shields.io/npm/v/feature-wave)](https://www.npmjs.com/package/feature-wave) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/0xsyncroot/feature-wave/blob/main/LICENSE) [![GitHub](https://img.shields.io/badge/GitHub-0xsyncroot%2Ffeature--wave-181717?logo=github)](https://github.com/0xsyncroot/feature-wave) ![Claude Code](https://img.shields.io/badge/Claude%20Code-skills-d97706)

> Unofficial community project. Not affiliated with or endorsed by Anthropic.

| **Enterprise** (this page) | [Solo](https://github.com/0xsyncroot/feature-wave/blob/main/SOLO.md) | [Workflow reference](https://github.com/0xsyncroot/feature-wave/blob/main/REFERENCE.md) |
|---|---|---|

**Change an existing product and check what must keep working.** Feature Wave is a set of three Claude Code skills. A *wave* is one scoped change, with a brief, a plan, checks on the working build and a record of the result.

> Give new orders free shipping from ₫500,000 in items. Keep the original fee on every finalized invoice.

That request creates two checks. A new cart at the threshold must qualify. An invoice issued yesterday must still show the fee the customer paid.

![A new rule requires two product owner merges. A scoped non-UI fix skips both. The automated loop plans, builds, checks, repairs and closes the work. A person can then accept or return a build.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/0-enterprise.svg)

## When does the product owner step in?

For a new business rule, the product owner merges two pull requests. The first settles the goal. The second settles the rule and the clickable prototype. The team delivers a draft pull request for each affected repository.

A documented fix can skip both decisions if it restores existing behavior and has no UI change. In Enterprise, a build brief marked `UI: yes` requires the product review path. The lead checks the actual merge on the Git server.

<details>
<summary><strong>Where AUTO starts and stops</strong></summary>

![Enterprise requires two product decisions for changed behavior. An eligible non-UI fix skips them. Solo has independent checks throughout. The human trial comes after technical close in all three routes.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/auto-boundary.svg)

</details>

## What happens automatically?

The lead records what has to change and what must stay the same. Agents split the work into stages, assign one writer per file and run the checks. A separate auditor tests the result. A failed check goes back to the responsible owner. Repeated failures, missing authority or a spent budget can stop work.

| Work | What starts it | What you can inspect |
| --- | --- | --- |
| `task-brief` | Your request, examples and constraints | The original asks, scope and the checks for existing behavior |
| `feature-wave` | A change needing a plan or a product decision | Intent and prototype when needed, the spec, code changes, reviews and stage audits |
| `acceptance-testing` | A test-only request or an acceptance suite | Test cases, viewports, defects, evidence and a report for the tested build |

A small, reversible local edit can go directly to a focused check. A test-only request produces findings without changing the product. Tier L requires a full suite. For a handover, the lead must flag the wave for full QA. On smaller waves, a linked suite that has run can still block close.

<details>
<summary><strong>Inside AUTO</strong></summary>

![After a scoped brief the lead plans the change, assigns separate owners, builds it, checks the exact revision and closes only when evidence holds. A failed check returns to its owner.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/auto.svg)

</details>

## What would you test?

| Try this on the delivered build | Expected result |
| --- | --- |
| Add ₫499,000 of items to a new cart | The example store charges ₫15,000 for shipping. |
| Bring the subtotal to exactly ₫500,000 | The shipping fee drops to zero. |
| Reopen yesterday’s invoice for ₫500,000 of items plus delivery | The stored ₫15,000 fee remains. The total stays ₫515,000. |

These amounts illustrate a store policy. Use your own data and examples when you run the skill.

<details>
<summary><strong>Follow one rule from request to evidence</strong></summary>

![A new spending threshold and an existing invoice rule are tracked separately from the brief through the plan, tests, independent audit and trial.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/trace.svg)

</details>

## How do you know a check ran?

**Inspect the evidence for the build you received.** Each code review and audit references a stage snapshot. The final QA run is registered against the build before execution. The close command recalculates linked results. A passing desktop test cannot fill in a missing mobile result when both were required.

<details>
<summary><strong>Desktop passed. Can the wave close?</strong></summary>

![A controlled Chromium test passes desktop but fails on mobile in run 002. Run 001 is collected late and does not hide the failure. A new complete run passes both sizes.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/qa.svg)

</details>

**Inspect what was on screen.** In a controlled Chromium test, the prototype checker caught a blank mobile page. When the page displayed only its shared header, the check passed even though the invoice total was still missing. A reviewer needs to check the expected value itself.

<details>
<summary><strong>A visible header can hide a missing result</strong></summary>

![In a local Chromium example, the invoice body is hidden on mobile. The default text check flags a blank page but allows the same missing result if a shared header remains visible.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/prototype-proof.svg)

</details>

## What do you receive?

For a build ready to try, look in the draft pull request for the build ID, opening instructions, the test role, three to five scenarios and any limits. Try the working application, including one old-data scenario.

- **It works.** Confirm the build you tried. The lead records your reply for that delivery.
- **It still fails.** Describe what you did, what you expected and what happened. The lead reopens the same wave, preserves the earlier delivery and invites you to retry the affected scenarios.
- **I cannot try it.** Say what access or data is missing. Acceptance stays open.

Technical close can happen before you reply. Human acceptance is recorded separately. The CLI stores a quote and trusts the lead to verify its author and the build. This workflow ends at the human trial.

<details>
<summary><strong>Technical close and human acceptance</strong></summary>

![Technical close can leave limitations, exempt an internal change or make a build ready to try. A genuine user response records acceptance. A rejection returns the wave for repair and retest.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/uat.svg)

</details>

## Try a request

```text
/task-brief Change the free-shipping threshold for new orders to ₫500,000.
Use the item subtotal. Keep finalized invoices unchanged.
Show me the boundary tests and one original invoice on the build I can try.
```

[Explore all six stages, evidence and exceptions](https://github.com/0xsyncroot/feature-wave/blob/main/REFERENCE.md) · [View the other edition](https://github.com/0xsyncroot/feature-wave/blob/main/SOLO.md)

Feature Wave is an independent community project. The diagrams use the stage and dependency conventions in [Anthropic’s AI-native SDLC playbook](https://assets.claude.com/5f640b0ae71b855ddd9989d43952da707f62866f.pdf#page=9). The workflow, approval rules and check results are specific to Feature Wave 5.2.

## Why

Coding agents rarely fail because they write bad code. They fail because they build the wrong thing: they guess what the request means, forget a business rule or invent a screen nobody uses. Feature Wave settles the cheap decisions first, before any code (who settles them depends on the edition):

1. **Intent.** Did the agent understand the problem and the goal?
2. **Concept and prototype.** Is the proposal right, and does the scenario work on the product's real screens?

Everything after that runs autonomously: plan, build, verify, repair and hand-off.

**One rule holds every stage together: each stage writes a file, and the next stage starts only after a gate on that file.** Where a script can decide, the gate is a script and it blocks. Where only judgment can decide, the gate is an independent reviewer in a fresh context, given the script output so it does not re-check it. The agent that wrote a file never grades it.

## How a wave runs

A wave goes through three parts. Before any code: settle the problem (intent), then what the product will do (requirement and clickable prototype). After that, the build runs on its own. Each step reads named sources, writes one file and passes a check before the next step starts. The examples use the free-shipping request above.

![Before code: request, intent, Gate 1, requirement and prototype, Gate 2. After Gate 2: behaviour spec, plan and tasks, build, verify and close run automatically. A person then tries the build.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/files-0-overview-enterprise.svg)

The product owner approves Gate 1 and Gate 2. Everything after Gate 2 is automatic.


<details>
<summary><strong>The wave folder (5.3)</strong></summary>

```
.wave/<slug>/
  task.md  wave.json  STATUS.md  ASKS.md  BRIEF.md  report.md  LAYOUT
  intent/     raw.md  discovery.md  decisions.md  intent.md  ref/
  concept/    req.md  storyboard.json  places/  prototype.html      Phase A, approved at Gate 2
  spec/       spec.md  checklists/                                  after Gate 2: each rule in build detail
  plan/       plan.md  tasks.md  research/  contracts/  history/
  build/      handoff/  inbox/  tasks/  design/ref/  design/screens/
  evidence/   review/  audit/  compare/  checks/
  work/       scratch/  wt/        notes and worktrees; scratch is deleted at close
.qa/<slug>/
  probes/<owner>/                 Playwright and other one-off scripts; deleted at close
  tests/                          acceptance tests (acceptance-testing)
```

The wave folder keeps documents and evidence only. `wave paths <slug>` prints where each file goes and lists stray files; start, verify and close refuse a stray file, and any script or tool output (`.mjs`, `.py`, a Playwright test, `node_modules`, `test-results`) inside the wave. Waves started before 5.3 keep their flat files.

</details>

### 1. Intent: did we understand the problem?

![Intent: record the request in raw.md, research into discovery.md, ask only what research cannot settle into decisions.md, write intent.md, then Gate 1.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/files-1-intent-enterprise.svg)

The table lists every step with what it reads and writes.

| Step | Reads | Writes |
|---|---|---|
| Read the request | Your words, attachments, earlier messages | `raw.md`: who it is for and at what moment |
| Research today's product | Matching lessons from earlier waves, the product's capability list, the code (CodeGraph when indexed), help pages, the running screen | `discovery.md` (each fact with its source), `discovery-web.md`, screenshots in `ref/` |
| Separate the problem from the means | `raw.md`, `discovery.md` | The problem (X) and the means the request names (Y) |
| Rate ten areas | `discovery.md` | A coverage table: scope, data, flow, non-functional, integrations, edge cases, constraints, terms, completion, placeholders; each clear, partial or missing, with evidence |
| Settle unknowns | `discovery.md`, the code, the web, the running product | Researchable: back to research. Reversible: the agent decides and gives a reason. Business, only after the search is written down (code searched, web queries and what they found): one question at a time, recommended option first, at most 5. Recorded in `decisions.md` |
| Write the intent | The template and the files above | `intent.md`, at most 60 lines, every fact with its source |
| Check, then Gate 1 | `intent.md` and its sources | `review/intent-r<n>.md`, the gate record |
| Freeze | `intent.md` | Its fingerprint in the `Built from:` line of `req.md` |

Example facts in `discovery.md`:

> The shipping fee is a flat ₫15,000 · `checkout/fees.py:22`
> An invoice stores the fee at the time it is issued · `billing/invoice.py:48`

A script checks the form of both files: the person and moment, the entry point, the lessons that apply, five research steps per unknown, options for every question. An independent agent checks each fact against its source and tries to answer open questions itself. Answers given before Gate 1 update every file they touch. After Gate 1 the intent does not change; a new goal becomes a new request.

### 2. Requirement and prototype: is this what the product should do?

![Requirement and prototype: req.md, storyboard.json, a generated prototype.html, two independent reviews, then Gate 2.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/files-2-concept-enterprise.svg)

The table lists every step with what it reads and writes.

| Step | Reads | Writes |
|---|---|---|
| Write the requirement | `intent.md`, `discovery.md`, the living spec, the code that applies today's rules, help pages, the product's UX patterns and terms, `decisions.md` | `req.md`: options, screens and links, rules, states, affected systems, each with its source |
| Look up missing facts | Code, help pages, running product | New facts at the end of `discovery.md` |
| Study the screen today | Its code (CodeGraph) or wiki and help pages, screenshots | More facts in `discovery.md` |
| Write the storyboard | `req.md`, the product's control catalog | `storyboard.json`: one place per screen, real controls, the rules it shows, its source, an optional calculation |
| Generate the prototype | `storyboard.json` | `prototype.html` (by script, never by hand), a click-through report and screenshots |
| Review, then Gate 2 | All of the above | `review/design-r<n>.md`, `review/concept-r<n>.md`, the gate record |

The intent says what problem; the requirement says what the product will do and how it is used, never how it is built. Rules are one testable sentence each:

> R-2 · When the item subtotal reaches ₫500,000, the system shall show a shipping fee of ₫0. · source: intent.md:14
> R-4 · If an invoice was issued before the change, then the system shall show the fee it stored. · source: discovery.md:9

A rule with a formula gets a small calculation in the storyboard, so the prototype computes from what the reviewer types: three items at ₫150,000 show ₫450,000.

Scripts check that every option, rule and state names a source, and that cited lines of the wave's own files, decisions and UX patterns exist (code paths and URLs are checked by form); that a rule the agent decided alone sets no number; that the storyboard has the requirement's screens, links and rules per screen; that the prototype is exactly the generator's output; and that every rule appears on a reachable screen. Two independent agents review design and content; each review carries fingerprints of `req.md` and `prototype.html`, so a later change needs a new round.

Feedback on the prototype goes down the chain from the highest file it touches: `req.md` first, then the storyboard, then a generated prototype and a new review round. Fixing the prototype alone fails the checks.

<details>
<summary><strong>The prompts the agent answers (shortened)</strong></summary>

Intent: "Read the request in raw.md. Before asking anything, find out how the product works today where this request lands. Separate the real problem from any means the request names. Settle every unknown you can by research; ask only what changes the build, with options. Write intent.md, every fact with its source."

Requirement: "Read the approved intent.md and write the requirement for adding it to the existing product. Ground every part in how the product works today. End every option, rule and state with its source. Describe any concern, especially where policies contradict each other."

Storyboard: "Turn the approved req.md into a storyboard on the product's real controls: one place per breadboard place, the same links and rules, the first place as the screen is today, every state, mock data from each rule's example, and a source for each place."

The full prompts are in `front.md` and `prototype.md` of the skill.

</details>

### 3. Automatic build

![Build: spec.md details every approved rule, then plan.md, tasks.md, the build, review and audit on the real build, retro and close.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/files-3-build-enterprise.svg)

The table lists every step with what it reads and writes.

| Step | Who | Writes | Checked by |
|---|---|---|---|
| Compile the brief | Lead | `task.md`: one acceptance criterion per rule, decisions, non-goals | `brief.py lint` |
| Behaviour spec | Lead | `spec/spec.md` (5.3 waves with Phase A): each approved rule with scenarios on concrete data (the limit and just past it for a number), data, exact messages, permissions and its check; `spec/checklists/requirements.md` | `phase-a.py lint spec` in `wave check-spec`: a section for every rule of `req.md` and no new one, still built from the approved `req.md` and prototype |
| Plan | Lead, researchers | `plan/plan.md` (`spec.md` in older waves): approach, contracts, data model, stages; `plan/research/` | `wave check-spec`: every criterion has a test command and a priority |
| Tasks | Lead | `plan/tasks.md`: `- [ ] T001 [P] [S1] <action> in \`path\``, setup → foundation → one phase per stage → polish | `wave check-spec`: every stage has tasks, every task names files its stage owns, a `[P]` task shares no file |
| Plan check | `wave-critic` | `review/plan-r<n>.md` | every tier; recorded in `GATES.md`; a later spec change needs a dated Change log line |
| Build in stages | One builder per `[P]` group, no fixed number; one writer per file | Code, progress in `build/tasks/`, the handoff saved after every task, a `RED:` line per P0 criterion | `wave start`; the task list and `RED:` lines at `wave verify` |
| Review and audit | `code-reviewer`, `wave-auditor`, security or performance when the plan names the risk | `review/`, `audit/`, each bound to the build it checked | `wave verify` |
| Repair | The owner of the failing part | — | `wave retry`: round limits, then the wave stops |
| QA | `acceptance-testing` | `.qa/<slug>/` | `qa.py`; required for tier L or a release |
| Retro | Lead | `retro.md`: events, causes, lessons | `wave retro`, `phase-a.py lessons apply` |
| Close | Lead | `report.md`; the approved rules merged into the product's living spec | `wave close`: every criterion met, keep-working checks met, no undeclared file, no stray file in the wave folder |
| Hand-off | A person | Their verbatim reply | `wave accept` or `wave return` |

## What is checked, and by whom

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
| Prototype not hand-made | A prototype edited by hand to look right | `lint concept` rebuilds it from the storyboard and compares the bytes |
| Code quality | Bugs and regressions in the diff | `code-reviewer` reviews each M/L stage; `wave verify` refuses the stage without its PASS |
| Security | A change to login, tokens, permissions, payments, uploads or migrations that nobody reviewed for security | The script sees those file names and refuses the plan until it names the risk; then `security-engineer` must write a PASS before verify |
| Performance | A slow query or job that nobody measured | The script sees queries, jobs, imports or a time/volume limit and requires a budget line; verify needs a file with `Budget:`, `Measured:` and `Result: PASS` |
| Test first | A fix with no proof that the test could fail | Each P0 task records a `RED:` line, the failing check before the fix. The script checks that the line exists; the run itself is in the test transcript the auditor reads |
| Works on real data | Code that passes tests but not the real flow | `wave verify` needs real-data evidence (E3) and one MET row per criterion; `wave-auditor` checks each one |
| Review matches the build | A review of old code used for new code, or a later failing round ignored | Each review and audit cites `Snapshot: <sig>` from `wave snapshot`; `wave verify` counts only rounds for the current build, and all must pass |
| Test result is current | An older passing run collected late over a newer failure; desktop passed but mobile never ran; a test case edited after its run | `qa.py start` fixes run order before the run; a test case passes only when every listed viewport (test point) passed; an edited case makes old results stale; `wave close` recomputes the result for this build |
| Approved plan is the built plan | A spec changed after the plan review | Enterprise: the plan review cites `Spec: <sha256>`; init, start, verify and close refuse a later spec without a new Change log line |
| No change outside the plan | A file changed that no stage declared and nobody checked | `wave close` lists every file changed since BASE; each must be declared or explained with `wave scope --reason`, bound to the file's hash |
| Old behaviour still works | A fix that breaks a flow users already rely on | Each keep-working item (K-n) is a spec row with a check; close needs the auditor to mark it MET |
| A person tried it | Software that passes every check but is not what was wanted | After close, an invitation to try the build; only a person's verbatim reply is recorded as acceptance, for that build |

For security and performance, the script only decides **when** a review is required, from file names and criteria. Whether the change is safe or fast enough is still decided by the reviewer or by the measurement.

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
<intents repo>/<slug>/          reviewed on PRs (flat files)
  raw.md, discovery.md, decisions.md
  intent.md                     Gate 1 PR
  req.md, prototype.html        Gate 2 PR
  ref/, review/, GATES.md       PR links and merge commits
.wave/<slug>/                   build ledger, git-excluded (folders: see "The wave folder")
  task.md, wave.json, GATES.md
  spec/spec.md                  each approved rule in build detail (after Gate 2)
  plan/plan.md, plan/tasks.md   plan and tasks
  evidence/review/plan-r<n>.md  plan check, cites Spec: <sha256>
  evidence/review/code-<stage>.md, evidence/audit/  each cites Snapshot: <sig>
  report.md                     close report with the UAT state
<pack or repo>/specs/<domain>/spec.md   living spec: rules and scenarios of spec/spec.md, merged at close
```

## Install

Requirements: [Claude Code](https://claude.com/claude-code), Node.js 20+ and Python 3.9+. Tested on Windows 10/11 (Git Bash), macOS and Linux (including WSL). `proto-check`, `design-compare` and `acceptance-testing` also need Playwright.

```bash
npx feature-wave --dry-run                  # show the plan: files added, updated, removed; CLAUDE.md change
npx feature-wave                            # install or upgrade the solo edition into $CLAUDE_CONFIG_DIR or ~/.claude
npx feature-wave --edition enterprise       # enterprise edition
npx feature-wave check                      # read-only health check
npx feature-wave restore                    # undo the last install, upgrade or uninstall
npx feature-wave uninstall                  # remove everything it installed: skills, agents, the CLAUDE.md block
```

Deleting a skill folder by hand breaks nothing: Feature Wave 5.x registers no hooks, and the installer removes 4.x hooks that point at deleted files. `check` then lists the missing files, and `uninstall` removes the rest and returns your folder to how it was before the install.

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

Product knowledge (UI controls, CSS, settled UX patterns, help-site facts with sources) belongs in a per-product **pack**, never in the shared skill. `phase-a.py lint pack` checks that every fact cites a primary source or says `unverified`. Lessons are kept short: one line `situation → what to do` per lesson, a summary per group, at most 40. A wave reads the summaries and only the lessons that share terms with the request. At close, a retro (an after-action review) turns the wave's recorded events into lessons, confirms the ones the wave used and moves outdated ones to an archive file. See `skills/feature-wave/packs.md`.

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
| Machine-checked traceability | AI-DLC, Spec Kit `/analyze` | `proto-check --req --ux`, `wave check-spec`, `phase-a.py lint` |
| Fixed budgets, circuit breakers | Shape Up | Review, critic and repair round limits |
| A result per test case and configuration | Azure Test Plans (test points) | A test case passes only when every listed viewport passed |
| An approval is void when the approved content changes | GitHub protected branches (dismiss stale reviews) | `Snapshot:` on reviews, `Spec:` on the plan review |
| A person accepts what they tried | ISTQB user acceptance testing | UAT after close, bound to the build ID; never recorded by an agent |

Full mapping and sources: [docs/playbook-mapping.md](https://github.com/0xsyncroot/feature-wave/blob/main/docs/playbook-mapping.md) and [docs/research-enterprise-processes.md](https://github.com/0xsyncroot/feature-wave/blob/main/docs/research-enterprise-processes.md) (both in Vietnamese).

Why scripts and not more review, from our own waves: an independent auditor found a real P0/P1 defect in about 50 of 60 audited waves where the author had already marked PASS; checklists written as prose were filled in 0 of 10 sampled waves; and in two runs of the same request the reviewer passed an entry point that the product's help pages contradict. The stage layout follows GitHub Spec Kit; its analyze and checklists are run by the agent itself, so here they became scripts.

Spec Kit names map to Feature Wave like this: specify and clarify → Phase A: `intent.md`, then `req.md` and the prototype · spec in build detail → `spec/spec.md` · plan → `plan/plan.md` · tasks → `plan/tasks.md` · analyze → `wave check-spec` (four severity levels) · implement → one builder per `[P]` group, failing check first for P0 · verify → `wave verify` with an independent auditor. OpenSpec's living spec → `specs/<domain>/spec.md`, merged at close. `wave status` prints the same phases on one line.

Measured on a real customer request (not published) with two independent runs to Gate 2: rule coverage on the prototype went from 26/33 to 29/29, for about 7% more output tokens.

## Known limits

- **Measured once, on a small sample.** A blind replay (2026-12-21) ran 3 requests on a synthetic shop app, each with Spec Kit's commands and with Feature Wave 5.2 solo, scored against hidden answers. Research was even (21 vs 20 of 22 existing rules kept). The no-question rule lost: it guessed 4 of 8 owner-only decisions wrong, Spec Kit asked and got 7 of 8. 5.3 asks those decisions. The prototype and independent reviewers were not part of that replay, and the build-phase gates have not yet run on a real wave.
- Scripts check structure and sources, not truth. A well-formed file can still be wrong; that is what the independent reviewers and the auditor are for.

- `proto-check` explores every state. A prototype with many state keys can take about 15 minutes; keep keys small with `data-enter`.
- The prototype is only as faithful as the product pack. Without real controls and screenshots the agent marks elements as approximations (`≈`).
- Enterprise approval relies on your Git server's branch protection. The example hooks and managed settings are not enforcement on their own.
- The CLI cannot tell a person from an agent. UAT acceptance is a recorded verbatim quote, and the rule that only a person's reply is recorded is a rule, not a guarantee.
- Without git, the changed-file check cannot run. The wave shows it as a limit, not as a pass.

## Development

`base/` holds the build machinery carried from 3.x, `core/` the shared Phase A overlay and the `wave` CLI, and `editions/` the per-edition files. A file lives in base or core, never both: the build fails on a duplicate. Editions may override.

```bash
python3 tools/build.py
python3 tools/lint.py dist/solo/.claude solo
python3 tools/lint.py dist/enterprise/.claude enterprise
node tools/test_prototype_shell.mjs core/skills/feature-wave/templates/prototype-shell.html
python3 -I base/skills/feature-wave/evals/test_wave.py   # wave CLI, run against the built solo payload
python3 tools/test_install.py               # installer scenarios: upgrade from 4.x, rollback, restore, CLAUDE.md block
node tools/skill_page.cjs                   # regenerates the 28 diagrams in docs/images/skill-page/ (README, SOLO, REFERENCE)
```

`README.md` is the enterprise page, `SOLO.md` the solo page and `REFERENCE.md` the workflow reference for both. A change to a stage updates all three and the diagrams. The editions share all code. The build sets an edition constant in `brief.py` and `wave` and filters the package; the files that differ are `skills/feature-wave/gates.md`, plus `CLAUDE-snippet.md` and `managed-settings.example.json` in the enterprise edition.

Put private product or project names that must never appear in the shared skill in `tools/private-terms.txt`, one per line. The file is git-ignored; lint fails when any name appears.

`npm pack` runs build, lint and both test suites first (`prepack`).

Rule for changes: a lesson about one product goes into that product's pack. Change the shared skill only when a defect reproduces on two products. How the automation loops were tuned, with evidence from 70 real waves: [docs/automation-audit.md](https://github.com/0xsyncroot/feature-wave/blob/main/docs/automation-audit.md). When to re-check the package against Claude Code: [MAINTENANCE.md](https://github.com/0xsyncroot/feature-wave/blob/main/MAINTENANCE.md).

## License

MIT, see [LICENSE](https://github.com/0xsyncroot/feature-wave/blob/main/LICENSE).
