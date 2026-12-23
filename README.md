# sdlc-native-wave

**Enterprise** (this page) · [Tiếng Việt](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.vi.md) · [Solo](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md)

**Claude Code skills for teams that want to agree on a change before anyone builds it.** A product owner approves the goal and a clickable prototype. The agents then plan, build and check the change, and deliver draft pull requests.

[![npm](https://img.shields.io/npm/v/feature-wave)](https://www.npmjs.com/package/feature-wave) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/LICENSE) ![Claude Code](https://img.shields.io/badge/Claude%20Code-skills-d97706)

> Unofficial community project, not affiliated with or endorsed by Anthropic. The stages follow Anthropic's [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook).

## Start

You need [Claude Code](https://claude.com/claude-code) and Node.js 20 or newer. On Windows also [Git for Windows](https://git-scm.com/downloads/win): without its Bash the hooks of the skills fail, and Claude Code then stops every edit. The npm package and the skill are named `feature-wave`.

**1. Install.** The first line only shows what would change.

```bash
npx feature-wave --edition enterprise --dry-run
npx feature-wave --edition enterprise
```

**2. Say who decides.** The installer prints a configuration block ([see it](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/editions/enterprise/CLAUDE-snippet.md)). Paste it into your product's `CLAUDE.md` and fill in the product owner, the policy owners, the repo for intents, and what the agent may do on its own. A missing line never stops a wave: the agent asks who approves.

**3. Restart Claude Code and describe a change.**

```text
/task-brief Give new orders free shipping from ₫500,000 in items.
Keep the original fee on every finalized invoice.
```

`task-brief` picks the route. A small fix with a known cause is done directly, with a failing test first. Everything else becomes a **wave**: one scoped change with a brief, a plan, checks on the working build and a record of the result.

### Icons

![Icons: a robot with a crown is the lead, one robot is a subagent, three robots are an agent team, boxes in a row are a workflow, a command window is a script, a figure is a person, a dashed line marks what the plan decides. Every job title has a coloured badge.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/key.svg)

## How a wave runs

![Before code: request, intent, Gate 1, requirement and prototype, Gate 2. After Gate 2: behaviour spec, plan and tasks, build, verify and close run automatically. Under each step stand the agents that work in it: the build team of five kinds of engineer, the stage check, the reviewers. A person then tries the build.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-0-overview-enterprise.svg)

| Part | What happens | What you can open | Who passes it |
|---|---|---|---|
| **1. Intent** | The agent finds out how the product works today and what the real problem is | `intent.md` | Product owner, Gate 1 |
| **2. Requirement and prototype** | It writes the rules and builds a clickable prototype from your product's own controls | `req.md`, `prototype.html` | Product owner, Gate 2 |
| **3. Build** | It plans, builds in stages and checks each stage on the running product | the working build | Scripts and checker agents |
| **4. Test** | It designs test cases while the build runs, then runs them and repairs what fails | `testcases.md`, `report.html` | A script, from the results |
| **5. Lessons** | It writes what it learned into the product's notes for the next wave | `lessons.md` | A script |

**Jump to a flow:** [1 Intent](#flow-1--settle-the-intent) · [2 Requirement and prototype](#flow-2--settle-the-requirement-and-the-prototype) · [3 Build](#flow-3--build-and-check) · [4 Test](#flow-4--test-the-result) · [5 Lessons](#flow-5--keep-the-lessons)

For the shipping example, the wave ends with two checked facts: a new cart at the threshold ships free, and an invoice issued yesterday still shows the fee the customer paid.

## What people decide

| Moment | Who | What they do |
|---|---|---|
| Gate 1 | Product owner | Reads a one-page intent and merges its pull request |
| Gate 2 | Product owner, and policy owners for their rules | Clicks through the prototype, reads the rules and merges the pull request |
| After the build | Whoever tries it | Accepts or returns it in their own words |

Everything between Gate 2 and the finished build is automatic. Without an intents repo, the product owner approves by replying in the session, and the reply is recorded word for word.

The agent delivers draft pull requests. It never merges, approves, deploys, or edits CI/CD or secrets.

## How the files hold each other

![raw.md, discovery.md and decisions.md feed intent.md. Gate 1 freezes it. req.md is built from the frozen intent, storyboard.json from req.md, and a script generates prototype.html. Gate 2 approves req.md and prototype.html together. task.md and spec.md are built from those two.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/chain.svg)

The agent may not work from memory. Everything it claims sits in a file, and each file rests on the one above.

A **fingerprint** is a short code computed from a file's content. `req.md` carries the fingerprint of the approved `intent.md`. If someone changes the intent later, the codes differ and the script stops the work.

## How work is challenged

Every flow below uses the same mechanism:

1. **A script refuses first.** It checks form, sources and links between files. The same input always gives the same answer.
2. **An agent that did not write the work tries to prove it wrong.** It gets the files, not the conversation. Each finding needs evidence and the smallest fix.
3. **The author repairs, the reviewer checks the change.** The rounds are limited, so it cannot go on for ever.
4. **A pass counts for one exact version.** Change the file and the review no longer counts.

This is review, not a debate: reviewers report separately and do not talk to each other. Only in the build are the findings themselves challenged by one more agent.

Why a separate agent: [Anthropic found](https://www.anthropic.com/engineering/harness-design-long-running-apps) that a separate, sceptical judge is easier to get right than an author who is critical of its own work. In our own past waves, an independent QA engineer found a serious defect in about 50 of 60 waves that the author had already marked as passed.

## Flow 1 · Settle the intent

**The question at Gate 1: did we understand the problem and the goal?** No solution is discussed yet.

![Intent: record the request in raw.md, research into discovery.md, ask only what research cannot settle into decisions.md, write intent.md, then Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-1-intent-enterprise.svg)

### The files

| File | What it holds | Rule |
|---|---|---|
| `raw.md` | Your request as you gave it, who it is for and at what moment | Never reworded |
| `answers/` | How the job is done today, from the team's wiki, help pages and earlier requests | One whole question per agent, each answer with sources |
| `discovery.md` | Facts about today's product, ten areas rated clear, partial or missing, and what is still unknown | Every fact names a source, such as `checkout/fees.ts:22` |
| `decisions.md` | Every answer and every choice, with who made it | Rows are added, never changed |
| `intent.md` | The conclusion, at most 60 lines | Only cites the files above |

### How the agent gets there

1. **Research first.** It reads the wiki, the code, the help pages and the running screen before it asks anything.
2. **Separate the problem from the means.** "Free shipping from ₫500,000" is a means. The problem behind it may be that buyers leave when they see the fee.
3. **Send every unknown to the right place.** A fact goes back to research. A choice that is easy to undo is made by the agent, with a reason. A business decision becomes a question.
4. **Ask only what is left.** A business question becomes an open question with an owner, usually the product owner. It shows what was searched and offers options with their consequences, the recommended one first. Answers given in the session are proposals until the product owner confirms them.
5. **Write `intent.md`.** A shortened, invented example:

```text
Problem (X)      Buyers with large carts leave when the fee appears.      D-1
Means named (Y)  Free shipping from ₫500,000 · fixed by the requester     raw.md:5
Could still fail An old invoice recalculated with the new fee             discovery.md:9
Entry point      The cart, before checkout                                discovery.md:14
Result           The buyer sees a shipping fee of ₫0                      D-2
Open question    Does the limit count before or after a discount?         U-1 · owner: product owner
                 (recommended) before → simple to explain · costs more
                 after → protects margin · harder to explain
```

### The method behind it

The order of thinking is: **person and moment → problem → what exists today → what is unknown → goal.**

| Method | What it does here | From |
|---|---|---|
| Intent before specification | The goal is agreed on its own, before any solution | [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook) |
| Problem and means apart | The request often names a solution. The agent looks for the problem behind it, and names a case where the solution is built and the problem is still there. The requirement must answer that case | [XY problem](https://xyproblem.info/) |
| Coverage scan | Ten areas are rated, so a gap shows before the build and not after | [Spec Kit](https://github.com/github/spec-kit), `clarify` |
| Try to refute | The reviewer searches for an answer to each open question itself | Our own rule |

### How it is challenged

![The lead writes intent.md, scripts check research and form, an independent reviewer tries to prove it wrong, blockers go back, then Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/challenge-1-intent-enterprise.svg)

**Gate 1.** The agent opens a pull request with a five-line summary, the review and each open question as checkboxes. Then it stops and waits. The product owner picks the answers, asks for changes or merges. **Only the merge approves.** `GATES.md` records who, when and which commit.

Without an intents repo, the product owner approves by a reply in the session, recorded word for word. Silence never approves.

**After Gate 1 the intent is frozen.** An answer or correction before the gate updates every file it touches. A new goal after the gate becomes a new request, so this one can finish.

## Flow 2 · Settle the requirement and the prototype

**The question at Gate 2: is this what the product should do, and would people really use it this way?** `req.md` says it in rules, `prototype.html` lets you click it. They are approved together.

`req.md` is a business requirement, not a design document:

| File | Answers | When |
|---|---|---|
| `req.md` | What must the product do? Rules, limits, rights, errors, who is affected, what is left out | Before Gate 2 |
| `prototype.html` | What does it look like and how is it used? | Before Gate 2 |
| `spec/spec.md` | What exactly must a builder build? Data, exact messages, every scenario | After Gate 2 |

![Requirement and prototype: req.md, storyboard.json, a generated prototype.html, two independent reviews, then Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-2-concept-enterprise.svg)

### The files

| File | What it holds | Rule |
|---|---|---|
| `req.md` | The chosen option, screens and where each button leads, rules, empty and error states, what will not be done | Says what the product does, never how it is built |
| `canvas/`, `places/` | The drawing of each screen | From your product's own controls and styles |
| `storyboard.json` | The screens in order, with links, rules and mock data | Must match `req.md` screen by screen |
| `prototype.html` | The clickable page the product owner tries | Generated by a script, never edited by hand |
| `evidence/review/` | The two reviews | Count only for the exact files they read |

### How `req.md` is written

1. **Start from the frozen intent** and compare two or three ways to reach the goal. One is chosen, with the reason.
2. **List the screens in words:** what is on each one and where each button leads. No layout yet.
3. **Write each rule as one sentence that can be tested,** with its source and an example:

```text
R-2 · When the item subtotal reaches ₫500,000, the system shall show a shipping fee of ₫0.
      e.g. ₫499,999 → ₫15,000 · ₫500,000 → ₫0                              source: intent.md:14
R-4 · If an invoice was issued before the change, then the system shall
      show the fee it stored.                                              source: discovery.md:9
```

4. **Never invent a number, a limit, a permission or product wording.** The agent looks it up or asks. A script refuses a rule that the agent decided alone and that sets a number.

### The method behind `req.md`

The order of thinking is: **options → screens → rules → states → what we will not do.** Each step limits the next one, and none of them says how to build it.

| Method | What it does here | From |
|---|---|---|
| Compare several solutions | Two or three real options, so the first idea is not the only one | [Opportunity solution trees](https://www.producttalk.org/opportunity-solution-trees/) |
| Breadboard | Screens, buttons and where they lead, in words. The flow is settled before the look | [Shape Up](https://basecamp.com/shapeup/1.3-chapter-04) |
| EARS sentences | "When…", "If…", "While…, the system shall…". One reading, one test | [Alistair Mavin](https://alistairmavin.com/ears/) |
| An example for each calculated rule | ₫499,999 and ₫500,000 show where the limit lies. The tests use the same numbers | [Example Mapping](https://cucumber.io/blog/bdd/example-mapping-introduction/) |
| A source for every rule | Nobody can add a rule without saying where it comes from | Our own rule |

### How `req.md` is challenged

![The lead writes req.md, a script checks sources, an independent reviewer tries to prove each rule wrong, blockers go back to req.md.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/challenge-2-req-enterprise.svg)

### How `prototype.html` is made

1. **Draw the screens.** With Claude Design when your account has it: one canvas with every screen and state, which you can change by hand. Otherwise a script drafts them from `req.md` and the agent lays them out.
2. **Use real controls.** They come from your product's own code or design system. A product without any gets a built-in set.
3. **Generate the page.** A script turns the storyboard into `prototype.html`. Rules with a formula really calculate: three items at ₫150,000 show ₫450,000.
4. **Click through everything.** A script visits every state on desktop and phone width and fails when a screen, link, rule or state of `req.md` is missing.

### The method behind `prototype.html`

The order of thinking is: **same rules → real controls → every state → click before you build.** People judge a screen better than a sentence, and changing a page costs less than changing a product.

| Method | What it does here | From |
|---|---|---|
| Realistic prototype before the build | People react to something they can use | [Design Sprint](https://www.gv.com/sprint/) |
| The product's own patterns | The change looks and works like the rest of the product | Your design system or product notes |
| One source, one generator | The page is made from the storyboard, so it cannot say something else than the rules | Our own rule |
| Explore every state | A program finds dead ends that a demo of the happy path hides | Our own rule |

### How `prototype.html` is challenged

![A script generates the prototype and another clicks every state. A UX designer and the business analyst challenge it separately, blockers go back, then Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/challenge-3-prototype-enterprise.svg)

**Gate 2.** The agent opens a pull request with the requirement, the prototype, screenshots and both reviews. Owners of a policy, such as security or brand, answer their own concerns there. The product owner clicks through the prototype and merges. **A merge does not wave through an open blocker:** that needs a written reason.

### When someone asks for a change

Say the product owner wants the cart to show how much is missing until shipping is free. The change goes down from the highest file it touches:

1. `decisions.md` gets the words as they were said.
2. `req.md` gets a new rule and the text on the cart screen.
3. The drawing and `storyboard.json` follow.
4. `prototype.html` is generated again and the changed screens are reviewed again.

Fixing only the prototype fails the check, because the requirement would then say something else than what was approved.

## Flow 3 · Build and check

**From here it runs on its own.** Each approved rule becomes a criterion in `task.md`, and `spec/spec.md` adds the detail a builder needs: scenarios, data, exact messages.

![Build: spec.md details every approved rule, then plan.md, tasks.md, the build, review and audit on the real build, retro and close.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-3-build-enterprise.svg)

1. **Plan.** `plan.md` and `tasks.md` split the work into stages and give every file one owner.
2. **Compare with what was approved.** Nothing may be lost, added or changed.
3. **Build each stage,** with a check that fails first for the most important criteria.
4. **Check the stage** on the running product. A failure goes back to the owner of that part. A test this computer cannot run does not stop the wave: it is listed as not run, with what it needs.
5. **Close** after a final test run on the finished build. `report.md` answers every point of your request.

**Lessons are collected on the way.** Each repair, return or limit is written down with its cause when it happens, before the work goes on. The next builders read it, and at the end it becomes a lesson for the next wave.

[Every step, with the files it reads and writes](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md)

### The method behind it

The order of thinking is: **approved rule → criterion → task → failing check → code → evidence.** Every piece of code can be traced back to a rule that was approved.

| Method | What it does here | From |
|---|---|---|
| Specification, plan, tasks | Builders receive a task with its files, not the whole request | [Spec Kit](https://github.com/github/spec-kit) |
| Failing check first | Proves that the test can fail before the code makes it pass | [Test-driven development](https://martinfowler.com/bliki/TestDrivenDevelopment.html) |
| One owner per file | Builders work at the same time without overwriting each other | Our own rule |
| A limit on repairs | Work that does not improve stops, and the approach changes | [Shape Up](https://basecamp.com/shapeup/2.2-chapter-08), circuit breaker |

### How it is challenged

![Three challenges: the plan before any code, the plan against what was approved, and every built stage. A second agent tries to refute each blocking finding. A program decides. Failures go back to the owner of the files.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/challenge-4-build-enterprise.svg)

Every plan is challenged. The comparison with what was approved and the check of every stage always run.

### Who does the work

![The lead chooses how to run each group of tasks: alone for coupled files, an agent team for two or more builders, a subagent for one builder or a review, a workflow for the check of a stage. Under each way stand the job titles that work in it.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/orchestration.svg)

- **The lead** is the agent you talk to. It plans, assigns the work and settles technical questions itself.
- **Builders** each own their files. Two or more at work form the build team and settle interfaces with each other.
- **Whoever checks** never wrote the code they judge. A script, not the agent, decides whether a stage may pass.

In Claude Code the agents carry the same names in small letters, such as `backend-engineer`. The Researcher is Claude Code's own `general-purpose` agent.

[Every check and what it catches](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md)

### If you close the session

![A closed session ends the agent team. Code, ticked tasks, handoffs, reviews and the ledger stay on disk; the memory of each member and unwritten agreements are lost. wave resume sorts the builders into done, unfinished, waiting and to repair, and prints the next command.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/resume.svg)

Start the `feature-wave` skill again and ask it to continue. It lists the open waves and picks up from the files.

### Several sessions at once

Open one session per problem, in the CLI or in the desktop app, in the same project folder. The sessions share the folder and the branch that is checked out, and none of them switches it. Every wave knows its own files:

- `wave list --open` shows all open waves and names the files that two of them plan to change.
- A session tells the other one by message before it touches a file that one works on (Claude Code passes messages between your sessions).
- Closing a wave leaves the changes of the other waves alone and lists them.

A wave of this edition is delivered as a draft pull request from `feature/<slug>`. That takes a branch of its own, so the wave builds in a git worktree unless your folder is already on that branch; the folder you opened stays as it is, and conflicts are solved in the worktree first. The commit comes when the wave is closed and tested, not after each stage.

Sessions share the database and the ports in both cases. Two waves that change the same database go one after the other.

## Flow 4 · Test the result

**The question: does the finished product do what was approved, and does everything else still work?** The test cases are designed while the build runs. They come from the approved rules, not from the code.

### The files

| File | What it holds | Rule |
|---|---|---|
| `testcases.yml` | Every case: steps, data and the expected result | The expected result is fixed before the run |
| `testcases.md` | The same cases for people to read | Generated, never edited by hand |
| `runs/` | Results and evidence of each run | An older run cannot hide a newer failure |
| `report.html` | The verdict and what is still open | Computed by a script |

They sit in `.qa/<wave>/`, next to the wave.

### The method behind it

The order of thinking is: **what must be true → what could break → which cases show it → what is the evidence.**

| Method | What it does here | From |
|---|---|---|
| Acceptance tests before the code | The rule decides what is right, not the code | [ATDD](https://www.agilealliance.org/glossary/atdd/) |
| Test process | Analyse, design, prepare, run, complete | [ISTQB](https://istqb.org/certifications/certified-tester-foundation-level-ctfl-v4-0/) |
| Test design techniques | See the table below | ISTQB |
| Impact analysis | Looks for every screen that uses the changed code, so old behaviour is tested too | ISTQB, with the code graph |

How the techniques look on the shipping example:

| Technique | Cases |
|---|---|
| Boundary values | ₫499,999 · ₫500,000 · ₫500,001 |
| Decision table | Above or below the limit × order new or already invoiced |
| State transition | A cart passes the limit, then an item is removed |
| Old data | An invoice issued before the change |

### How it is challenged

![A test engineer writes cases from the approved rules, a script checks coverage, a separate reviewer tries to prove the cases weak, then they run on the real app. Defects are repaired and tested again.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/challenge-5-qa.svg)

**When a case fails,** the tester reproduces it twice and writes a defect report with the steps and the evidence. The builder repairs it. Then the failed case runs again, together with the cases the repair could affect. The tester never changes the product and never softens an expected result.

## Flow 5 · Keep the lessons

At the end a script lists what went wrong or was corrected in the wave. The agent turns each event into one line, "in this situation, do this", with its source, and saves it in the product's `lessons.md`. The approved rules join the product's living spec. The next wave reads both before it starts. [How lessons are written and retired](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md#4-lessons-what-a-wave-learns-and-how-the-next-one-uses-it)

## Good to know

- **Scripts check form and sources, not truth.** Independent reviewers judge the content, and a person tries the result.
- **Agent teams are experimental in Claude Code.** Set `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` to use them. Without them the builders are plain subagents.
- **Approval is as strong as your Git server.** Turn on branch protection for the intents repo; the skill cannot enforce it.
- **The evidence is still small.** What was measured, and what was not: [known limits](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md#known-limits).

Working alone? The [solo edition](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md) runs the same steps without approval by a product owner. A machine holds one edition at a time.

## Read more

| You want to | Open |
|---|---|
| Follow one step and its files | [Steps](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md) |
| Know what is checked and how | [Checks](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md) |
| Upgrade, undo or build from source | [Install](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/install.md) |
| See limits, sources and development notes | [Background](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md) |
| Study failures, repairs and exceptions | [Workflow reference](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md) |

## License

MIT, see [LICENSE](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/LICENSE). The default control set carries the Geist font (SIL OFL 1.1) and icons from Lucide (ISC); their licences sit next to the files.
