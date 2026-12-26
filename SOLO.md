# sdlc-native-wave · Solo

[Enterprise](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md) · **Solo** (this page)

**Claude Code skills for one developer.** You describe a change to your product. The agent researches it, builds a clickable prototype and has both checked, then plans, builds and tests the result on its own.

[![npm](https://img.shields.io/npm/v/feature-wave)](https://www.npmjs.com/package/feature-wave) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/LICENSE) ![Claude Code](https://img.shields.io/badge/Claude%20Code-skills-d97706)

> Unofficial community project, not affiliated with or endorsed by Anthropic. The stages follow Anthropic's [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook).

## Start

You need [Claude Code](https://claude.com/claude-code) and Node.js 20 or newer. On Windows also [Git for Windows](https://git-scm.com/downloads/win): without its Bash the hooks of the skills fail, and Claude Code then stops every edit. The npm package and the skill are named `feature-wave`. The first line only shows what would change.

```bash
npx feature-wave --dry-run
npx feature-wave
```

Restart Claude Code, then describe a change in your own words:

```text
/task-brief Give new orders free shipping from ₫500,000 in items.
Keep the original fee on every finalized invoice.
```

You do not have to type the command. The agent starts it on its own when building the wrong thing would be expensive: an unclear request, a changed way of working, several programs at once, or money, data or access at stake. Everything else it just does.

Work that starts here goes one way: **intent → prototype → plan → build → test → hand over**. How much each step needs follows from how big the feature is. `task-brief` makes the request clear first, then counts from the code and shows you the numbers:

- **Adds:** how many new screens, steps, tables and rules?
- **Changes:** how many flows and rules that run today will run differently?
- **Reaches:** how many screens, programs and people use what is touched?
- **Hurts when wrong:** who loses money, data, access or privacy?

![Every request goes through intent, prototype, plan, build, test and hand-over. Four counts from the code say how deep each step goes: what the feature adds, what it changes, how many places it reaches, and who loses what when it is wrong.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/routes-solo.svg)

**All four small** (a search box, a new column, a fault whose cause is known): it is done directly. You read a few lines and see the screen before and after. The agent stops only for a real question. The agent writes a plan of ten lines, builds, tries it on the real program and hands over.

**One of them big:** the work becomes a **wave**, one scoped change with its files in one folder. Only the steps that count asks for get more. Small work that grows on the way moves on to a wave, and what was answered is not asked again.

### Icons

**Every robot in the pictures is an agent.** The sign on its chest tells the job.

![Icons: a robot with a crown is the lead, one robot is a subagent, three robots are an agent team, boxes in a row are a workflow, a command window is a script, a figure is a person, a dashed line marks what the plan decides. Every job title is a small robot with its own coloured sign on the chest.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/key.svg)

## Who does the work

![You talk to the lead. For each piece of work it picks one of four ways: alone, a subagent, an agent team or a workflow. Under each way stand the job titles that work in it. Progress is written to files, so a new session goes on from there.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/orchestration.svg)

The agent you talk to is the **lead**. It plans, settles technical questions itself, and picks one of four ways for each piece of work:

- **Alone,** when the files hang together.
- **A subagent,** for one thing nobody needs to talk about: a single lookup or a review. It hands back a result. Whoever reviews is always a subagent, apart from the team whose work it judges.
- **An agent team,** whose members write to each other directly. For whoever builds or tests: each builder owns their files, they settle how the parts fit, and the test engineer asks them directly. And for finding out, when one source needs what another knows: one reads the wiki, one the code, one the help pages; the first knows what a screen is called, the second needs that name to search.
- **A workflow,** to check each finished part, called a **stage**. A script starts the reviewers, then another agent tries to refute what they found.

Whoever checks never wrote the work they judge. A script, not an agent, decides whether a stage may pass.

## How a wave runs

![Before code: request, intent (the request made clear first), Gate 1, requirement and prototype, Gate 2. After Gate 2: behaviour spec, plan and tasks, build, verify and close run automatically. Under each step stand the agents that work in it: the build team of five kinds of engineer, the stage check, the reviewers. A person then tries the build.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-0-overview-solo.svg)

| Part | What happens | What you can open | Who passes it |
|---|---|---|---|
| **1. Intent** | The agent finds out how the product works today and what the real problem is | `intent.md` | A reviewer agent |
| **2. Requirement and prototype** | It writes the rules, and builds a clickable prototype of the screens your product has no example of | `req.md`, `prototype.html` | Two reviewer agents |
| **3. Build** | It plans, builds and checks the result on the running product, in more than one stage when the work is large | the working build | Scripts and checker agents |
| **4. Test** | It designs test cases while the build runs, then runs them and repairs what fails | `testcases.md`, `report.html` | A script, from the results |
| **5. Lessons** | It writes what it learned into the product's notes for the next wave | `lessons.md` | A script |

**Jump to a flow:** [1 Intent](#flow-1--settle-the-intent) · [2 Requirement and prototype](#flow-2--settle-the-requirement-and-the-prototype) · [3 Build](#flow-3--build-and-check) · [4 Test](#flow-4--test-the-result) · [5 Lessons](#flow-5--keep-the-lessons)

For the shipping example, the wave ends with two checked facts: a new cart at the threshold ships free, and an invoice issued yesterday still shows the fee the customer paid.

## What you decide

- **The few business questions that nothing answers:** no source, no earlier decision and nothing similar in the product points to an answer, and a wrong guess would be expensive. They stand in `intent.md` with a proposal and options, and the agent stops once for all of them.
- **During the build,** only what a person must decide, such as access, cost, a step that cannot be undone, or a looser version of a rule your documents state.
- **At the end,** you try the result. Only your own words accept or return it.

Nobody waits at the two gates unless `intent.md` has a question for you: independent agents and scripts pass them. The agent does not commit, push or release unless you say so.

## How the files hold each other

![raw.md, needs.md and decisions.md feed intent.md. Gate 1 freezes it. req.md is built from the frozen intent, storyboard.json from req.md, and a script generates prototype.html. Gate 2 approves req.md and prototype.html together. task.md and spec.md are built from those two.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/chain.svg)

The agent may not work from memory. Everything it claims sits in a file, and each file rests on the one above.

A **fingerprint** is a short code computed from a file's content. `req.md` carries the fingerprint of the approved `intent.md`. If someone changes the intent later, the codes differ and the script stops the work.

## Which files stay, and which do not

A wave writes many files, and not all of them are worth keeping. A file stays when somebody will read it later. A file that only helps the agents while they work can go when the work is done.

| After | Stays | Used during the wave only |
|---|---|---|
| **Gate 1** | `intent.md`: the problem to solve<br>`raw.md`: the request as it was given<br>`needs.md`: the request made clear, with everything that was found<br>`decisions.md`: who decided what, and why | `discovery.md`, `answers/`: research notes<br>`review/`: the reviews |
| **Gate 2** | `req.md`: what the product must do<br>`prototype.html`: the version you can click through<br>`ref/`: the pictures these files point to | `storyboard.json`, `places/`: what the script builds the prototype from |
| **Build** | Code and unit tests, in the product repo | `spec.md`, `plan.md`, `tasks.md`, hand-over notes, evidence of the checks |
| **Test** | Test cases and automated tests in `.qa/`, for later waves to run again | Screenshots and results of each run |
| **Close** | `specs/`: the rules the product follows now<br>`lessons.md`: lessons for the next wave<br>The next wave reads both before it starts | `report.md`, `retro.md`. Drafts and one-off scripts are deleted at once |

**Why does `discovery.md` not stay?** It describes the product on the day of the research, and the next code change makes it old. What still matters is in `intent.md` and `decisions.md`. The notes at the end of `intent.md` name the code line, the page or the words themselves, so a fact can be checked without it.

**Where they are.** Everything is in `.wave/<name>/` on your machine, and git ignores that folder. To keep the files that stay, copy them to a place of your own. Nothing deletes `.wave/` for you: once you have accepted the result, the files in the right column can go.

## How work is challenged

Every flow below uses the same mechanism:

1. **A script refuses first.** It checks form, sources and links between files. The same input always gives the same answer.
2. **An agent that did not write the work tries to prove it wrong.** It gets the files, not the conversation. Each finding needs evidence and the smallest fix.
3. **The author repairs, the reviewer checks the change.** The rounds are limited, so it cannot go on for ever.
4. **A pass counts for what it looked at.** Change that and it is checked again, but only the change is read. A review stays valid when another part of the work moved.

This is review, not a debate: reviewers report separately and do not talk to each other. Only in the build are the findings themselves challenged by one more agent.

Why a separate agent: [Anthropic found](https://www.anthropic.com/engineering/harness-design-long-running-apps) that a separate, sceptical judge is easier to get right than an author who is critical of its own work. In our own past waves, an independent QA engineer found a serious defect in about 50 of 60 waves that the author had already marked as passed.

## Flow 1 · Settle the intent

**The question at Gate 1: did we understand the problem and the goal?** No solution is discussed yet.

![Intent: record the request in raw.md, make it clear in needs.md, look for gaps into discovery.md, answer the open points into decisions.md, write intent.md, stop once when questions are left, then Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-1-intent-solo.svg)

### The files

| File | What it holds | Rule |
|---|---|---|
| `raw.md` | Your request as you gave it, who it is for and at what moment | Never reworded |
| `needs.md` | The request made clear: each ask as one real case, the rules that hold already, what breaks when it meets today's program, what the agent chose, how you see that it works | Everything that was found stands here, with its source |
| `answers/` | Only when the sources are many: what each agent found in the wiki, the code or the help pages | One whole question per agent, each answer with sources |
| `discovery.md` | The check for gaps: ten areas rated clear, partial or missing, where the change could live, and what is still unknown | Every fact names a source, such as `checkout/fees.ts:22` |
| `decisions.md` | Every answer and every choice, with who made it | Rows are added, never changed |
| `intent.md` | The problem and the wanted result, on one page | Plain words, no solution; the notes at its end cite the files above |

### How the agent gets there

**First: make the request clear.** Before any form is filled in, the agent answers one plain question: what does this request mean, seen from the wiki, the code, the running program and what was decided before? How good everything after it gets is decided here.

- **It finds out what each ask really is.** A customer's ticket often says "the total is still wrong" and nothing more. That may be a fault, a setting nobody switched on, something new, or only a question. So each ask is told as one real case: "An order of ₫520,000 with ₫15,000 shipping, paid, then cancelled: the July report should show ₫0 shipping." What it had to guess is marked as a guess. Who, what, when, where, why and how ([5W1H](https://accedia.com/insights/blog/using-the-5w-1h-method-for-software-business-analysis)) show what the case still lacks.
- **It puts the request into today's program and walks through it,** with real data ([fit–gap](https://learn.microsoft.com/en-us/training/modules/fit-gap-analysis/4-analysis)). What breaks? Which number comes out wrong? What would a screen say that is not true?
- **It decides each ask:** explain, set, fix, add, or ask. Only what the software cannot do yet gets an intent. An ask nobody understands becomes a question, and the others go on.
- **It keeps nothing back.** Rules, traps and faults go into `needs.md` with their source. You get that file together with the intent, and the next steps are built from it.

The lead does this itself when it can read the sources itself. When they are many, an agent team reads them, one agent for each, and they compare what they find.

**Then, for the intent:**

1. **Look for gaps.** Ten areas, the lessons of earlier waves, the help pages and the real screen: what does `needs.md` not say yet?
2. **Separate the problem from the means.** "Free shipping from ₫500,000" is a means. The problem behind it may be that buyers leave when they see the fee.
3. **Answer the open points itself.** It reads what it found once more and asks the same researchers again. When no source says it, something often points to it: what you decided before, how the product treats the nearest similar thing, a law. The agent takes that answer, and the page shows it as an assumption with its reason, so you can change it with one word. When two of your earlier decisions pull apart, nothing points to an answer: it asks, also when one of them looks stronger.
4. **Keep the few that are left for one stop.** A question is left only when nothing points to an answer and a wrong pick would cost money, data or a rebuild. The agent does not interrupt you while it works. It writes these questions into `intent.md` and stops once, with all of them, so you can run several sessions and answer when you come back. More than three usually means the need is not understood yet, and it goes back to research. Nothing is asked twice: it looks first at what you answered in this wave and in the others. No question left means no stop.
5. **Write `intent.md`.** You must be able to read this file and say "yes, that is it". So it states the problem and the wanted result in plain words, and no solution. Ideas for a solution that come up on the way go into `decisions.md` and wait there for `req.md`.

   The lead writes the page as the answer to a [fixed prompt](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md). It asks five things: what does it cost whom today, what will they be able to do, where does the request still fail when it is built as asked, what did we assume, what must be decided. What explains none of the five answers is cut. A shortened, invented example:

> **We need you to** answer 1 question and check 1 assumption.
>
> #### Problem
> Lan puts goods for ₫520,000 in her cart. At checkout **she sees ₫15,000 for shipping on top, and leaves**.¹<br>
> Nam, who leads sales, asks for *"free shipping on orders from ₫500,000"*.²<br>
> Built exactly like that, old invoices are calculated again too. **A buyer who opens last month's invoice finds another amount.**³
>
> #### Outcome
> With the same cart, Lan **places the order without a shipping fee**. Old invoices keep what the buyer paid.
>
> #### Constraints
> Settled: shipping is free on orders from ₫500,000.²<br>
> We assume, and you can change: **shipping is free only within the country**, because the shop does not sell abroad today.⁴
>
> #### Open question
> **An order falls to ₫480,000 after a discount. Is its shipping still free?**⁵
> - (Recommended) Yes: buyers with a code do not leave over the fee, but the shop pays for some orders below ₫500,000. Today's sales report also counts an order before its discount.
> - No: the shop pays only from ₫500,000, but buyers with a code may leave.

Each mark on the page has one meaning, and there are few of them, because the more is marked, the less stands out:

| Mark | Means |
|---|---|
| **bold** | One of the five answers, in words that make sense alone. Whoever reads only the bold words knows what the page wants |
| *"italic in quotes"* | Somebody's own words |
| 🔴 | If this line is wrong, somebody loses money, data or a right, or it cannot be undone. The words right after it say what is lost and whether that is prevented. At most two a page, often none, as here |

There is no red text: Markdown has none, GitHub removes it, and a mark with words can be read without seeing the colour.

The small numbers point to a table of notes at the end of the file. You can skip it; the agents of the next steps work from it:

| No. | What the sentence is | Where it comes from |
|---|---|---|
| 1 | The real problem (X) | `raw.md:1`, `checkout/fees.ts:22` |
| 2 | The means the request names and wants kept (Y) | `raw.md:1` |
| 3 | A case where the request is built and still fails | `checkout/invoice.ts:40` |
| 4 | A choice of the agent that you can change | `D-2` in `decisions.md`: the address form knows no other country |
| 5 | A question only you can answer | `U-2` in `discovery.md`: searched in code and help pages, two readings, nothing settles it |

### The method behind it

The order of thinking is: **person and moment → problem → what exists today → what is unknown → goal.**

| Method | What it does here | From |
|---|---|---|
| Intent before specification | The goal is agreed on its own, before any solution | [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook) |
| Problem and means apart | The request often names a solution. The agent looks for the problem behind it, and names a case where the solution is built and the problem is still there. The requirement must answer that case | [XY problem](https://xyproblem.info/) |
| When, not why | To find the problem, the agent looks for the last time it really happened: what was the person doing at that moment? | [Shape Up](https://basecamp.com/shapeup/1.2-chapter-03) |
| No solution in the intent | Every sentence is asked: would it still be true with a completely different solution? If not, it moves to `req.md`, unless the person settled it or a law or contract forces it | [NASA](https://www.nasa.gov/reference/appendix-c-how-to-write-a-good-requirement/): "state the problem not the solution"; the question is ours |
| Coverage scan | Ten areas are rated, so a gap shows before the build and not after | [Spec Kit](https://github.com/github/spec-kit), `clarify` |
| Best answer first | A gap with a reasonable answer becomes an assumption that says what it rests on. Only a gap without one becomes a question | [Spec Kit](https://github.com/github/spec-kit), `specify`: ask only when "no reasonable default exists", at most three |
| Try to refute | The reviewer searches itself whether something answers a question, or speaks against an assumption | Our own rule |

### How it is challenged

![The lead writes intent.md, scripts check research and form, an independent reviewer tries to prove it wrong, blockers go back, then Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/challenge-1-intent-solo.svg)

**Gate 1.** When the script and the reviewer pass and no question is left for you, the gate is recorded in `decisions.md` and the work goes on. With questions left, the agent stops here, once, and goes on as soon as you answered. You can step in while it works: say what is wrong, and every file it touches is corrected before the gate.

**After Gate 1 the intent is frozen.** An answer or correction before the gate updates every file it touches. A new goal after the gate becomes a new request, so this one can finish.

## Flow 2 · Settle the requirement and the prototype

**The question at Gate 2: is this what the product should do, and would people really use it this way?** `req.md` says it in rules, `prototype.html` lets you click it. They are approved together.

`req.md` is a business requirement, not a design document:

| File | Answers | When |
|---|---|---|
| `req.md` | What must the product do? Rules, limits, rights, errors, who is affected, what is left out | Before Gate 2 |
| `prototype.html` | What does it look like and how is it used? | Before Gate 2 |
| `spec/spec.md` | What exactly must a builder build? Data, exact messages, every scenario | After Gate 2 |

![Requirement and prototype: req.md, storyboard.json, a generated prototype.html, two independent reviews, then Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-2-concept-solo.svg)

### The files

| File | What it holds | Rule |
|---|---|---|
| `req.md` | The chosen option, screens and where each button leads, rules, empty and error states, what will not be done | Says what the product does, never how it is built |
| `canvas/`, `places/` | The drawing of each screen | From your product's own controls and styles |
| `storyboard.json` | The screens in order, with links, rules and mock data | Must match `req.md` screen by screen |
| `prototype.html` | The clickable page you try | Generated by a script, never edited by hand |
| `evidence/review/` | The two reviews | Count only for the exact files they read |

### How `req.md` is written

1. **Start from the frozen intent** and compare two or three ways to reach the goal. One is chosen, with the reason.
2. **List the screens in words:** what is on each one and where each button leads. No layout yet.
3. **Write each rule as one sentence that can be tested,** with its source and an example:

```text
R-2 · When the item subtotal reaches ₫500,000, the system shall show a shipping fee of ₫0.
      e.g. ₫499,999 → ₫15,000 · ₫500,000 → ₫0                              source: intent.md:14
R-4 · If an invoice was issued before the change, then the system shall
      show the fee it stored.                                              source: needs.md:24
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

![The lead writes req.md, a script checks sources, an independent reviewer tries to prove each rule wrong, blockers go back to req.md.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/challenge-2-req-solo.svg)

### Which screens get a prototype

![For each screen of req.md the lead asks whether the product has its layout, controls, way of working, way in, out and back, and states already. All five found: the screen is built directly. One missing: that screen is drawn first. Both ways meet at Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/draw-or-build.svg)

Only the ones nobody can picture yet. A new screen needs no drawing when the product already has that layout, those controls and that way of working somewhere: then the parts only have to be put together. The agent looks for each part in the help pages, then in the code, then in the running program, and writes down the exact place. A script checks that each place is really there, and a UX designer opens them to see whether they do the same job.

- **All five parts found:** the screen is built directly. At Gate 2 you see the real screen it follows and one sentence on what is different. You can still ask to see it drawn.
- **One part missing:** that screen is drawn, the others are not.
- **The builder does not go by taste.** It gets the places and fixed instructions: open each of them, write down how the product does labels, errors, buttons, tables and empty screens, use the same components, make up nothing, and hand over both screens side by side. When a part turns out to be missing, it says so and that part is drawn.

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

![A script generates the prototype and another clicks every state. A UX designer and the business analyst challenge it separately, blockers go back, then Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/challenge-3-prototype-solo.svg)

**Gate 2.** When the scripts and both reviewers pass, the gate is recorded in `decisions.md` and the build starts. The agent reports the choices it made for you.

### When someone asks for a change

Say you want the cart to show how much is missing until shipping is free. The change goes down from the highest file it touches:

1. `decisions.md` gets the words as they were said.
2. `req.md` gets a new rule and the text on the cart screen.
3. The drawing and `storyboard.json` follow.
4. `prototype.html` is generated again and the changed screens are reviewed again.

Fixing only the prototype fails the check, because the requirement would then say something else than what was approved.

## Flow 3 · Build and check

**From here it runs on its own.** Each approved rule becomes a criterion in `task.md`, and `spec/spec.md` adds the detail a builder needs: scenarios, data, exact messages.

![Build: spec.md details every approved rule, then plan.md, tasks.md, the build, review and audit on the real build, retro and close.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/files-3-build-solo.svg)

1. **Plan.** `plan.md` and `tasks.md` split the work into tasks and give every file one owner. What is built and checked together is a stage. Most waves need one; a second is split off when a later part rests on an earlier one, or when the work is large.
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

![Three challenges: the plan before any code, the plan against what was approved, and every built stage. A second agent tries to refute each blocking finding. A program decides. Failures go back to the owner of the files.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/challenge-4-build-solo.svg)

The plan is challenged when it carries risk: a shared interface, a data change, a step that cannot be undone or more than one builder. The comparison with what was approved and the check of every stage always run.

**Repairs are collected.** While the reviewers read, the test engineer runs the rest of the cases. What all of them found on one build is repaired in one go, and the full check runs once after the last repair, not after each.

Which builders join is up to the plan: see [who does the work](#who-does-the-work). In Claude Code the agents carry the same names in small letters, such as `backend-engineer`. The Researcher is Claude Code's own `general-purpose` agent.

[Every check and what it catches](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md)

### If you close the session

![A closed session ends the agent team. Code, ticked tasks, handoffs, reviews and the ledger stay on disk; the memory of each member and unwritten agreements are lost. wave resume sorts the builders into done, unfinished, waiting and to repair, and prints the next command.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/resume.svg)

Start the `feature-wave` skill again and ask it to continue. It lists the open waves and picks up from the files.

### Several sessions at once

Open one session per problem, in the CLI or in the desktop app, in the same project folder. The sessions share the folder and the branch that is checked out, and none of them switches it. Every wave knows its own files:

- `wave list --open` shows all open waves and names the files that two of them plan to change.
- A session tells the other one by message before it touches a file that one works on (Claude Code passes messages between your sessions).
- Closing a wave leaves the changes of the other waves alone and lists them. A file its own session changed outside the plan is not passed over, even when another wave owns it: the close check asks about it, and the reviewers see it.

Nothing is committed while a wave runs. When it is closed, tested and open for you to look at, the lead offers the commit; it holds only the files of that wave, also when other sessions have changes in the folder.

A git worktree is an option, not a rule: for two sessions that need the same files at the same time, for a result that needs its own branch, or when you ask for one. Sessions share the database and the ports in both cases; two waves that change the same database go one after the other.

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

**Few cases, each with a job.** One feature mostly needs three to ten. They follow the way the feature is used, not the list of criteria: a **flow** from start to end that checks everything on its way, one **table** for a rule with values, and the **old flows** the change can reach. A case stays only if somebody can name the wrong build that it alone would catch. When a defect is found, the agent first corrects the test that should have caught it. A new test is allowed only when none covers the behaviour, and it must fail on the broken build and pass on the fixed one. After a fix, only the failed cases and their neighbours run; the whole set runs once more on the final build.

### How it is challenged

![One test engineer writes cases from the approved rules, a script checks coverage, then the same agent uses the running app freely and runs the cases. Defects are repaired and tested again.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/challenge-5-qa.svg)

**One test engineer does all of it,** and starts together with the builders: the script prints its call beside theirs. The agent that writes the cases also uses the app freely, the way people would, and then runs them. A QA engineer reads the cases first only when a wrong one would cost money, data or access. Whatever the cases say, a QA engineer tries every built stage on the real app.

**When a case fails,** the tester reproduces it twice and writes a defect report with the steps and the evidence. Every reported defect has a check of its own, which turns green when the defect is gone. The builder repairs it. Then the failed case runs again, together with the cases the repair could affect. The final run repeats the most important cases (P0) on the build that is handed over. It takes over the others when they passed before and nothing they depend on has changed. The tester never changes the product and never softens an expected result.

### Test something that is already built

No wave is needed for this. Say what to test:

```text
/acceptance-testing the refund page, before Friday's release
```

One agent reads what the feature should do and first uses it freely, the way people would. Then it writes a table of checks with real values: at each limit, as another person, after a second change, after a refusal. It ends with a numbered list of faults. The table and one test file stay in `.qa/`, and you can run the file again after every fix. Ask for written test cases, defect files or an HTML report when somebody needs them.

## Flow 5 · Keep the lessons

At the end a script lists what went wrong or was corrected in the wave. The agent turns each event into one line, "in this situation, do this", with its source, and saves it in the product's `lessons.md`. The approved rules join the product's living spec. The next wave reads both before it starts. [How lessons are written and retired](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md#4-lessons-what-a-wave-learns-and-how-the-next-one-uses-it)

## Good to know

- **Scripts check form and sources, not truth.** Independent reviewers judge the content, and a person tries the result.
- **Agent teams are experimental in Claude Code.** The installer asks once whether to switch them on (`npx feature-wave --teams` does it without asking); `npx feature-wave check` says whether they are on. Without them the same agents run as plain subagents and the lead passes messages on.
- **The evidence is still small.** What was measured, and what was not: [known limits](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md#known-limits).

Working with a product owner? The [enterprise edition](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md) puts the intent and the prototype on pull requests for approval. A machine holds one edition at a time.

## Read more

| You want to | Open |
|---|---|
| Follow one step and its files | [Steps](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md) |
| Know what is checked and how | [Checks](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md) |
| Upgrade, undo or build from source | [Install](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/install.md) |
| See limits, sources and development notes | [Background](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md) |
| Study failures, repairs and exceptions | [Workflow reference](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md) |
| Report a problem or send a change | [Contributing](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/CONTRIBUTING.md) |

## License

MIT, see [LICENSE](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/LICENSE). The default control set carries the Geist font (SIL OFL 1.1) and icons from Lucide (ISC); their licences sit next to the files.
