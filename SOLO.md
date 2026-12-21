# Feature Wave · Solo

**Claude Code skills for an AI-native SDLC, for one developer.** You give the goal and look at the result. The agent agrees on intent and a clickable prototype with itself first, then plans, builds and verifies.

| [Enterprise](https://github.com/0xsyncroot/feature-wave/blob/main/README.md) | **Solo** (this page) | [Workflow reference](https://github.com/0xsyncroot/feature-wave/blob/main/REFERENCE.md) |
|---|---|---|

> Unofficial community project. Not affiliated with or endorsed by Anthropic.

**Change an existing product and check what must keep working.** Feature Wave is a set of three Claude Code skills. A *wave* is one scoped change, with a brief, a plan, checks on the working build and a record of the result.

> Give new orders free shipping from ₫500,000 in items. Keep the original fee on every finalized invoice.

That request creates two checks. A new cart at the threshold must qualify. An invoice issued yesterday must still show the fee the customer paid.

![The lead routes a request. Agents review new intent and prototypes. A scoped fix can skip those checks. Plan, build and verify run automatically. A demo in chat lets a person accept or return the work.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/0-solo.svg)

## Who checks the design?

Independent agents review the goal and prototype when the change needs them. You can step in at any point. The lead shares the demo and evidence in chat.

The lead records reversible assumptions. If a decision is unsafe to guess, the lead asks or reports a blocker.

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

For a build ready to try, look in the conversation for the build ID, opening instructions, the test role, three to five scenarios and any limits. Try the working application, including one old-data scenario.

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

[Explore all six stages, evidence and exceptions](https://github.com/0xsyncroot/feature-wave/blob/main/REFERENCE.md) · [View the other edition](https://github.com/0xsyncroot/feature-wave/blob/main/README.md)

Feature Wave is an independent community project. The diagrams use the stage and dependency conventions in [Anthropic’s AI-native SDLC playbook](https://assets.claude.com/5f640b0ae71b855ddd9989d43952da707f62866f.pdf#page=9). The workflow, approval rules and check results are specific to Feature Wave 5.2.

## How a wave runs

A wave goes through three parts. Before any code: settle the problem (intent), then what the product will do (requirement and clickable prototype). After that, the build runs on its own. Each step reads named sources, writes one file and passes a check before the next step starts. The examples use the free-shipping request above.

![Before code: request, intent, Gate 1, requirement and prototype, Gate 2. After Gate 2: behaviour spec, plan and tasks, build, verify and close run automatically. A person then tries the build.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/files-0-overview-solo.svg)

Nobody waits at the gates: independent agents and scripts pass them, and the agent reports in the conversation. The agent asks you only business decisions that research could not settle, one at a time.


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

![Intent: record the request in raw.md, research into discovery.md, ask only what research cannot settle into decisions.md, write intent.md, then Gate 1.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/files-1-intent-solo.svg)

The table lists every step with what it reads and writes.

| Step | Reads | Writes |
|---|---|---|
| Read the request | Your words, attachments, earlier messages | `raw.md`: who it is for and at what moment |
| Research today's product | Matching lessons from earlier waves, the product's capability list, the code (CodeGraph when indexed), help pages, the running screen | `discovery.md` (each fact with its source), screenshots in `ref/` |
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

![Requirement and prototype: req.md, storyboard.json, a generated prototype.html, two independent reviews, then Gate 2.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/files-2-concept-solo.svg)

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

![Build: spec.md details every approved rule, then plan.md, tasks.md, the build, review and audit on the real build, retro and close.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/files-3-build-solo.svg)

The table lists every step with what it reads and writes.

| Step | Who | Writes | Checked by |
|---|---|---|---|
| Compile the brief | Lead | `task.md`: one acceptance criterion per rule, decisions, non-goals | `brief.py lint` |
| Behaviour spec | Lead | `spec/spec.md` (5.3 waves with Phase A): each approved rule with scenarios on concrete data (the limit and just past it for a number), data, exact messages, permissions and its check; `spec/checklists/requirements.md` | `phase-a.py lint spec` in `wave check-spec`: a section for every rule of `req.md` and no new one, still built from the approved `req.md` and prototype |
| Plan | Lead, researchers | `plan/plan.md` (`spec.md` in older waves): approach, contracts, data model, stages; `plan/research/` | `wave check-spec`: every criterion has a test command and a priority |
| Tasks | Lead | `plan/tasks.md`: `- [ ] T001 [P] [S1] <action> in \`path\``, setup → foundation → one phase per stage → polish | `wave check-spec`: every stage has tasks, every task names files its stage owns, a `[P]` task shares no file |
| Plan check | `wave-critic` | `review/critic-*.md` | tier L, and tier M with data, contract or destructive changes |
| Build in stages | One builder per `[P]` group, no fixed number; one writer per file | Code, progress in `build/tasks/`, the handoff saved after every task, a `RED:` line per P0 criterion | `wave start`; the task list and `RED:` lines at `wave verify` |
| Review and audit | `code-reviewer`, `wave-auditor`, security or performance when the plan names the risk | `review/`, `audit/`, each bound to the build it checked | `wave verify` |
| Repair | The owner of the failing part | — | `wave retry`: round limits, then the wave stops |
| QA | `acceptance-testing` | `.qa/<slug>/` | `qa.py`; required for tier L or a release |
| Retro | Lead | `retro.md`: events, causes, lessons | `wave retro`, `phase-a.py lessons apply` |
| Close | Lead | `report.md`; the approved rules merged into the product's living spec | `wave close`: every criterion met, keep-working checks met, no undeclared file, no stray file in the wave folder |
| Hand-off | A person | Their verbatim reply | `wave accept` or `wave return` |

## Install

Requirements: [Claude Code](https://claude.com/claude-code), Node.js 20+ and Python 3.9+. `proto-check`, `design-compare` and `acceptance-testing` also need Playwright.

```bash
npx feature-wave --dry-run                  # show the plan first
npx feature-wave                            # install or upgrade the solo edition
npx feature-wave check                      # read-only health check
npx feature-wave restore                    # undo the last install, upgrade or uninstall
npx feature-wave uninstall                  # remove everything it installed: skills, agents, the CLAUDE.md block
```

Deleting a skill folder by hand breaks nothing: Feature Wave 5.x registers no hooks. `check` then lists the missing files, and `uninstall` removes the rest and returns your folder to how it was before the install.

It installs into `~/.claude` (or `$CLAUDE_CONFIG_DIR`) for all your projects. Restart Claude Code after installing. What the installer changes and how to undo it: [Install](https://github.com/0xsyncroot/feature-wave/blob/main/README.md#install).

## Use

```text
/task-brief <what you want, in your own words>
```

Files go to `.wave/<slug>/` in your project: `raw.md` (the request), `discovery.md`, `decisions.md`, `intent.md`, `req.md`, `storyboard.json`, `prototype.html`, `ref/`, `review/`, `task.md`, `spec.md` and `wave.json` (the build ledger).

What's inside, design choices, known limits and development: see the [main page](https://github.com/0xsyncroot/feature-wave/blob/main/README.md#whats-inside).

## License

MIT, see [LICENSE](https://github.com/0xsyncroot/feature-wave/blob/main/LICENSE).
