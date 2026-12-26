# Every step of a wave

[Enterprise](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md) · [Solo](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md) · **Steps** · [Checks](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md) · [Install](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/install.md) · [Background and limits](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md) · [Workflow reference](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md)

What each step reads, what it writes and who checks it. The examples use one request: free shipping from ₫500,000 in items, with the original fee kept on every finalized invoice.

**The two editions run the same steps.** They differ at the gates. Enterprise: the product owner merges a pull request at each gate. Solo: independent agents and scripts pass both gates, and the agent asks you only what research could not settle.

- [1. Intent](#1-intent-did-we-understand-the-problem)
- [2. Requirement and prototype](#2-requirement-and-prototype-is-this-what-the-product-should-do)
- [3. Automatic build](#3-automatic-build)
- [4. Lessons](#4-lessons-what-a-wave-learns-and-how-the-next-one-uses-it)
- [Folders and files](#folders-and-files)

![Icons: a robot with a crown is the lead, one robot is a subagent, three robots are an agent team, boxes in a row are a workflow, a command window is a script, a figure is a person, a dashed line marks what the plan decides. Every job title has a coloured badge.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/key.svg)

## 1. Intent: did we understand the problem?

![Intent: record the request in raw.md, make it clear in needs.md, look for gaps into discovery.md, answer the open points into decisions.md, write intent.md with the few questions that are left, then Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-1-intent-enterprise.svg)

<details>
<summary>The same picture for the solo edition</summary>

![Intent: record the request in raw.md, make it clear in needs.md, look for gaps into discovery.md, answer the open points into decisions.md, write intent.md, stop once when questions are left, then Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-1-intent-solo.svg)

</details>

**1. Read the request**

- Reads: Your words, attachments, earlier messages
- Writes: `raw.md`: who it is for and at what moment

**2. Make the request clear**

- Before any form: the agent answers one plain prompt (`clarify.md`): make this request clear from the wiki, the code, the running program and what was decided before, for the person who asked and for the one who builds it tomorrow. Only a small fix whose cause is known skips this. Then the agent counts how big the feature is, from the code: what it adds, what it changes, how many places it reaches, who loses what when it is wrong. All four small: done directly, with five lines, a picture before and after, a plan of ten lines, build, quick test, hand-over. Otherwise the steps below, each as deep as the counts ask for
- Reads: `raw.md`, the wiki, the decisions, the code; and it runs the program, puts the request into it with real data and tries the case next to it, the moment before and after a limit, and what somebody does next
- Writes: `needs.md`: per ask one real case, labelled clear, guess or not understood; today's result with its source; one decision (explain, set, fix, add, ask). For an ask to build also: how it will feel to use, the rules that hold already, what breaks when it meets today's program, what the agent chose and why, and which case shows that it works. Nothing that was found stays behind in notes: the person gets this file together with the intent, and `req.md` is built from it
- Checked: `lint needs` refuses a decision on an ask nobody understood, and a guess that names neither what points to it nor a question. Only `add`, or a fix that changes behaviour, goes on to the steps below

**3. Send others to read, when the sources are many**

- Reads: A large wiki (a folder of .md files or an MCP server), several repos, help sites, earlier requests. The lead writes two to four whole questions, as a person would ask a colleague, and tells each agent everything it needs: the product and its other names, the repo and what lives where, how CodeGraph answers, where the wiki starts, and which source counts when two disagree. A question one source answers goes to one agent; when one source needs what another knows, one agent per source works as an agent team: they pass on the names of screens and functions, and settle where the sources disagree. A prompt that leaves out the request, a place to look or the index of the repo brings the lead a hint
- Writes: One answer with sources per question in `answers/`; the lead carries every fact, trap and fault into `needs.md`

**4. Look for gaps**

- Reads: `needs.md`, matching lessons from earlier waves, the product's capability list, help pages, the real screen: what is not said yet?
- Writes: What it finds into `needs.md`; `discovery.md` keeps where the change could live and who is affected, `discovery-web.md` the exact words of the help pages, `ref/` the screenshots

**5. Separate the problem from the means**

- Reads: `raw.md`, `needs.md`
- Writes: The problem (X) and the means the request names (Y)

**6. Rate ten areas**

- Reads: `needs.md`, `discovery.md`
- Writes: A coverage table: scope, data, flow, non-functional, integrations, edge cases, constraints, terms, completion, placeholders; each clear, partial or missing, with evidence

**7. Settle unknowns**

- Reads: `discovery.md`, the code, the web, the running product
- Writes: Each open point ends in one of three ways, in `discovery.md` and `decisions.md`. A source states it, after the same researchers were asked again: an answer. Something points to it (an earlier decision, the nearest similar thing in the product, a law): an assumption that says so, names what speaks against it, and stands on the page. Two earlier decisions that pull apart point to nothing. Nothing points to it and a wrong pick is expensive: an open question in `intent.md`, with a proposal and options. Nobody is asked on the way: the wave stops once, at Gate 1, for all of them, and never asks what was answered in this wave or another. More than three questions send the agent back to research

**8. Write the intent**

- Reads: The template and the files above
- Writes: `intent.md`: a page in plain words for the person who approves (problem, outcome, journey, affected users and systems, constraints, open questions), with no solution on it, and a table of notes for the agents: the real problem, the means the request names, a case where they are built and the problem stays, each with its source. `req.md` must answer that case. An idea for a solution goes to `decisions.md` and waits there for `req.md`

**9. Check, then Gate 1**

- Reads: `intent.md` and its sources; two fresh agents read only the page (enterprise)
- Writes: `evidence/review/intent-r<n>.md`, `evidence/review/reader-r<n>.md`, the gate record

**10. Freeze**

- Reads: `intent.md`
- Writes: Its fingerprint in the `Built from:` line of `req.md`

Example facts in `needs.md`:

> The shipping fee is a flat ₫15,000 · `checkout/fees.ts:22`
> An invoice stores the fee at the time it is issued · `billing/invoice.ts:48`

A script checks the form of both files: the person and moment, the entry point, the lessons that apply, five research steps per unknown, options for every question. An independent agent checks each fact against its source and tries to answer open questions itself. Answers given before Gate 1 update every file they touch. After Gate 1 the intent does not change; a new goal becomes a new request.

## 2. Requirement and prototype: is this what the product should do?

![Requirement and prototype: req.md, storyboard.json, a generated prototype.html, two independent reviews, then Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-2-concept-enterprise.svg)

<details>
<summary>The same picture for the solo edition</summary>

![Requirement and prototype: req.md, storyboard.json, a generated prototype.html, two independent reviews, then Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-2-concept-solo.svg)

</details>

**1. Write the requirement**

- Reads: `intent.md`, `needs.md` with every rule and trap found, `discovery.md`, the living spec, the code that applies today's rules, help pages, the product's UX patterns and terms, `decisions.md`
- Writes: `req.md`: options, screens and links, rules, states, affected systems, each with its source

**2. Look up missing facts**

- Reads: Code, help pages, running product
- Writes: New facts at the end of `discovery.md`

**3. Study the screen today**

- Reads: Its code (CodeGraph) or wiki and help pages, screenshots
- Writes: More facts in `discovery.md`

**4. Collect the real controls, once per product**

- Reads: The product's own component source
- Writes: A kit in the product pack: the real components, fonts and styles in one file, and a catalog with two real usages of each (React; other products: markup and styles captured from the running product)

**5. No controls yet (a new product)**

- Reads: The product's colours and font, if any
- Writes: The built-in control set, on a written [standard](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/core/skills/feature-wave/default-ui/STANDARD.md) for type, sizes, spacing and contrast. A product with its own look sets its measured values on top and redraws only what differs

**Before drawing: look up what the product has already**

- Reads: The help pages, the code and the running program, for every screen of `req.md`
- Writes: A table in `req.md`: for each screen where its layout, controls, way of working, way in, out and back, and states exist today, with `file:line`. All five found: the screen is built directly, steps 6 to 8 leave it out. One missing: it is drawn
- Checked by: `phase-a.mjs lint req` (every place cited is there, every named component stands in the file beside it), then the UX Designer, who opens each place. The builder of such a screen gets the places and a fixed prompt with `wave mission`; the QA Engineer compares it with the screen it follows ([from-existing.md](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/core/skills/feature-wave/from-existing.md))

**6. Draw the screens with Claude Design, when the account has it**

- Reads: A drawing brief a script writes from `req.md` and `intent.md`; the product's design system
- Writes: One private canvas with an artboard per screen and state. You can change it by hand. A script reads it back into `canvas/`, `places/` and `storyboard.json`, and stops when a screen is missing or a word differs from the requirement

**7. Without Claude Design: draft by script, then lay out**

- Reads: `req.md`, `intent.md`, the catalog of controls
- Writes: `storyboard.json` and one file per screen in `places/`: every screen, link, rule and state of the requirement, clickable at once, then with the real order, wording and mock data

**8. Generate the prototype**

- Reads: `storyboard.json`
- Writes: `prototype.html` (by script, never by hand), a click-through report and screenshots

**9. Review, then Gate 2**

- Reads: All of the above
- Writes: `evidence/review/design-r<n>.md`, `evidence/review/concept-r<n>.md`, the gate record

The intent says what problem; the requirement says what the product will do and how it is used, never how it is built. Rules are one testable sentence each:

> R-2 · When the item subtotal reaches ₫500,000, the system shall show a shipping fee of ₫0. · source: intent.md:14
> R-4 · If an invoice was issued before the change, then the system shall show the fee it stored. · source: needs.md:24

A rule with a formula gets a small calculation in the storyboard, so the prototype computes from what the reviewer types: three items at ₫150,000 show ₫450,000.

Scripts check that every option, rule and state names a source, and that cited lines of the wave's own files, decisions and UX patterns exist (code paths and URLs are checked by form); that a rule the agent decided alone sets no number; that the storyboard has the requirement's screens, links and rules per screen; that the prototype is exactly the generator's output; and that every rule appears on a reachable screen. Two independent agents review design and content; each review carries fingerprints of `req.md` and `prototype.html`, so a later change needs a new round.

Feedback on the prototype goes down the chain from the highest file it touches: `req.md` first, then the canvas or the storyboard, then a generated prototype and a new review round. Fixing the prototype alone fails the checks.

<details>
<summary><strong>The prompts the agent answers (shortened)</strong></summary>

Intent: "Read the request in raw.md. Before asking anything, find out how the product works today where this request lands. First put whole questions to the sources: yourself when the change is small, else through an agent, or a team that talks when one source needs what another knows. Separate the real problem from any means the request names. Give every open point your own best answer first, and say what it rests on; leave to the person only what nothing points to and a wrong pick makes expensive; those few stand on the page, for one stop. Write intent.md, every fact with its source."

The page of `intent.md`: "You have done the research. The person who decides has not: they know their work, not this project, and they have two minutes between other things: about 450 words in Vietnamese, 340 in English, the open questions not counted. Write what they need to say 'yes, that is it' or 'no, this line is wrong'. First answer five questions, one sentence each. What does it cost whom today? What will they be able to do? Where does it still go wrong if we build exactly what was asked? What did we assume that only this person can confirm? What must they decide? Open with what you need from them. Say each thing once. Take out what they would not miss when deciding; cut repetition, never meaning. Mark last: bold for the five answers, italic in quotes for somebody's own words, 🔴 for a line where being wrong costs money, data, health or a right."

Requirement: "Read the approved intent.md and write the requirement for adding it to the existing product. Ground every part in how the product works today. End every option, rule and state with its source. Describe any concern, especially where policies contradict each other."

Storyboard: "Turn this draft into the screens a user of this product would recognise: keep its places, links, rules and states; the first place as the screen is today; real controls; mock data from each rule's example; a source for each place."

The full prompts are in `front.md` and `prototype.md` of the skill.

</details>

## 3. Automatic build

![Build: spec.md details every approved rule, then plan.md, tasks.md, the build, review and audit on the real build, retro and close.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-3-build-enterprise.svg)

<details>
<summary>The same picture for the solo edition</summary>

![Build: spec.md details every approved rule, then plan.md, tasks.md, the build, review and audit on the real build, retro and close.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-3-build-solo.svg)

</details>

**1. Compile the brief** · Lead

- Writes: `task.md`: one acceptance criterion per rule, decisions, non-goals
- Checked by: `brief.mjs lint`

**2. Behaviour spec** · Lead

- Writes: `spec/spec.md` (5.3 waves with Phase A): each approved rule with scenarios on concrete data (the limit and just past it for a number), data, exact messages, permissions and its check; `spec/checklists/requirements.md`
- Checked by: `phase-a.mjs lint spec` in `wave check-spec`: a section for every rule of `req.md` and no new one, still built from the approved `req.md` and prototype

**3. Plan** · Lead; a Researcher per open question about the code

- Writes: `plan/plan.md` (`spec.md` in older waves), on Spec Kit's plan: summary, technical context, reuse, contracts and data model, project rules check (a row that changes a written rule names who allowed it), stages with owners, Verification rows (IDs only), technical decisions, risks and rollback; `plan/research/`
- Checked by: `wave check-spec`: every criterion and K-n has a Verification row with a test command and a priority; a `CHANGED:` row without an ask, criterion, approved rule or quoted words is refused; a note names the rule documents this wave is going to edit

**4. Intent check** · Business Analyst (mission fidelity)

- Writes: `evidence/review/fidelity-r<n>.md`: each ask and rule `same`, `narrowed`, `widened`, `changed` or `missing` in spec and plan; each invented behaviour; gaps (a wrong build a planned check would let pass), hints for the test cases
- Checked by: start, verify and close refuse until the newest round cites the current files, every row is `same` and no finding is a blocker

**5. Tasks** · Lead

- Writes: `plan/tasks.md`: `- [ ] T001 [P] [S1] <action> in \`path\``, setup → foundation → one phase per stage → polish
- Checked by: `wave check-spec`: every stage has tasks, every task names files its stage owns, a `[P]` task shares no file

**6. Plan check** · Solution Architect

- Writes: `evidence/review/plan-r<n>.md`
- Checked by: every wave; recorded in `GATES.md`; a later plan change needs a dated Change log line
- Solo: runs when the plan has shared contracts, a data model or migration, a destructive step, a written rule marked CHANGED or more than one owner; `wave start` then refuses without its APPROVE

**7. Test cases, while the build runs** · Test Engineer (acceptance-testing); the same agent uses the app freely and runs the cases later. `wave start` prints its call beside the builders', `wave stage-check` the message to run the cases

- Writes: `.qa/<slug>/testcases.yml` from `task.md`, the plan's Verification rows, every scenario of `spec/spec.md` and every screen of the approved prototype, `walks.json` (one walk per screen and state, drafted by script, taken on prototype and build); `testcases.md`, the generated map a person reads
- How they are cut: by how the feature is used, not by the list of criteria: flows from start to end, one table per rule with values, the old flows the change can reach. Mostly three to ten cases for one feature; each stays only if a wrong build can be named that no other would catch
- Checked by: `qa.mjs lint`: every rule covered, no vague or unrunnable case, a reason asked for above 12 cases; `wave verify` refuses a stage until they are ready. A QA Engineer reviews them only when a wrong expected value would cost money, data or access, or when somebody asks; then a REVISE holds the stage

**8. Changes during the build** · Lead

- Writes: The changed file, top down: `spec.md` → `plan.md` → `tasks.md` → test cases; `evidence/trace.md`: what changed, after which source, why, IDs
- Checked by: `wave trace`: from the first `wave start`, start, verify and close refuse a file that changed, or whose source changed, without a stamp

**9. Build** (one stage; more when a later part rests on an earlier one, or the work is large) · The build team: one builder per `[P]` group, no fixed number; one writer per file. Builders, also one alone, and the test engineers are one agent team: they settle interfaces and test data with each other directly. Backend, frontend and AI build at the same time against a locked contract; `wave check-spec` refuses a stage that waits for another without a shared file or a reason

- Writes: Code, progress in `build/tasks/`, the handoff saved after every task, a `RED:` line per P0 criterion
- Checked by: `wave start`; the task list and `RED:` lines at `wave verify`. Unit tests stay in the product repo

**10. Review and audit** · One workflow per stage (`wave stage-check`): Code Reviewer, QA Engineer, and Security Engineer when the plan names the risk, on the same build; one more agent tries to refute the findings. Performance is measured when the plan names the risk

- Writes: `evidence/review/`, `evidence/audit/`, each bound to the build it checked; a later round reads what changed since the last one; a checker without a result is named; the stage's P0 test cases run as its smoke
- Checked by: `wave verify` refuses the stage until its smoke run passes

**11. Review index** · `wave` (script)

- Writes: `evidence/INDEX.md`, rewritten at every wave command: for each check the number of rounds (`-r1`, `-r2`, …), the round that counts, whether it covers the files as they are now, and what each refused round asked to fix
- Checked by: generated from the reports; `STATUS.md` and `report.md` point to it

**12. Resume** · `wave` (script)

- Writes: `wave resume` and the end of `STATUS.md`: for every builder done, unfinished (with the next task), waiting or to repair; files changed after its last note; agreements made by message; open findings; the command that starts a replacement

**13. Repair** · The owner of the failing part; the findings of one build are one round, and the full check runs once after the last repair

- Checked by: `wave retry`: at the round limit the stage is held. The lead releases it once, with a fresh diagnosis and another approach (`wave unblock --lead`); held again, a person decides

**14. Stuck, or a choice to make** · Lead

- Writes: the decision, with its reason, in the Decisions of `plan/plan.md`; an answer of the person word for word in `STATUS.md`
- Checked by: Nobody. The lead looks it up first (CodeGraph, the wave's files, the wiki and other sources through agents, the running product) and decides what can be undone. What belongs to a person goes out as an AskUserQuestion card with options: access, money, something irreversible, scope, a business rule the sources do not settle, a new visual direction, leaving a test out

**15. The environment cannot run a test** · Lead

- Writes: a `wave limit` with what was tried, what is needed and a log; a `blocked` row for each test case that cannot run
- Checked by: `wave verify` accepts those cases only with that limit. A failed test is never covered by it. The wave goes on; the hand-off names the cases first, and `wave released` refuses until they ran

**16. Tests held back** · Lead

- Writes: `Tests run by: <who> → <result file>` in the mission
- Checked by: A hook warns the lead when a mission seems to forbid tests without that line; the mission still goes out. `wave verify` refuses a test task marked `skipped:` without a person's words

**17. Final test run** · `acceptance-testing`

- Writes: `.qa/<slug>/` (lasting tests in `tests/`, throwaway scripts in `probes/`), `report.html`
- Checked by: `qa.mjs`; `wave close` needs a passing run registered for the final build, in every wave. P0 cases always run again on that build; another case is taken over when it passed before and its files, test, helpers and environment are the same

**18. Retro** · Lead

- Writes: `retro.md`: events, causes, lessons. The events and causes are already there: each was added when it happened
- Checked by: `wave start` (events before the build) and `wave verify` (events of the stage) wait for the causes, `wave close` for the lessons; `phase-a.mjs lessons apply`

**19. Close** · Lead

- Writes: `report.md`; the approved rules merged into the product's living spec
- Checked by: `wave close`: every criterion met, keep-working checks met, no undeclared file, no stray file in the wave folder

**20. Hand-off** · A person

- Writes: Their verbatim reply
- Checked by: `wave accept` or `wave return`

### When a session closes

![A closed session ends the agent team. Code, ticked tasks, handoffs, reviews and the ledger stay on disk; the memory of each member and unwritten agreements are lost. wave resume sorts the builders into done, unfinished, waiting and to repair, and prints the next command.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/resume.svg)

## 4. Lessons: what a wave learns and how the next one uses it

![At the start a wave reads the product pack lessons that apply. During the wave each event is written down and explained when it happens. At the end the retro turns the events into lessons and writes them back to the pack.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-4-lessons.svg)

Lessons live with the product, not in the skill: in its pack (`~/.claude/packs/<product>/`, or the pack discovery.md names). They are drawn from what happened in the wave, never written from memory.

| File | Written when | Read when |
|---|---|---|
| `<pack>/lessons.md` | Close: `phase-a.mjs lessons apply` applies the retro rows as small edits (add, sharpen, confirm, mark outdated) | Start: `phase-a.mjs lessons <pack> --request raw.md` prints the groups and the lessons that share terms with the request; discovery.md marks each `applies` or `outdated` |
| `<pack>/lessons-archive.md` | Close: outdated lessons, and those unconfirmed for 180 days | Never by a wave; a row comes back with a fresh source |
| `<pack>/capabilities.md`, `ux.md`, `glossary.md` | By hand or a maintenance wave, each line with its source | Research, req.md, the prototype check (`proto-check --ux`) and the reviews |
| `specs/<domain>/spec.md` (living spec) | Close: `living-spec.mjs merge` adds, changes or removes rules from spec.md | Research before code (`living-spec.mjs show`) |
| `W/retro.md` | During the wave: the script adds a row for each event (repairs, environment limits, returns, blocks, extra review rounds, a person's decisions) and the lead fills the cause. At the end: the lesson | The next builders of the same wave, in their mission. Start, verify and close wait until their rows are filled |

A lesson passes three tests: its event cost a repair, a block, a return or a correction; its source file shows it; a later wave on this product can act on it. A defect of the skill itself goes to report.md and changes the skill only when it shows on two products.

## Folders and files

```
.wave/<slug>/
  task.md  wave.json  STATUS.md  ASKS.md  BRIEF.md  report.md  LAYOUT
  intent/     raw.md  needs.md  answers/  discovery.md  decisions.md  intent.md  ref/
  concept/    req.md  canvas/  storyboard.json  places/  prototype.html   Phase A, approved at Gate 2
  spec/       spec.md  checklists/                                  after Gate 2: each rule in build detail
  plan/       plan.md  tasks.md  research/  contracts/  history/
  build/      handoff/  inbox/  tasks/  design/ref/  design/screens/
  evidence/   INDEX.md  trace.md  review/  audit/  compare/  checks/
  work/       scratch/             notes; deleted at close
.qa/<slug>/
  probes/<owner>/                 Playwright and other one-off scripts; deleted at close
  tests/                          acceptance tests (acceptance-testing)
```

The wave folder keeps documents and evidence only. `wave paths <slug>` prints where each file goes and lists stray files; start, verify and close refuse a stray file, and any script or tool output (`.mjs`, `.py`, a Playwright test, `node_modules`, `test-results`) inside the wave. Waves started before 5.3 keep their flat files.

Enterprise keeps the documents that outlive the wave in an intents repo as well. `phase-a.mjs kept I` prints them (the list is `kept` in layout.json); research notes, the storyboard and reviews stay on the machine:

```
<intents repo>/<slug>/          reviewed on PRs (flat files)
  raw.md, decisions.md, intent.md   Gate 1 PR
  req.md, prototype.html, canvas/   Gate 2 PR
  ref/, GATES.md                    pictures; PR links and merge commits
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
