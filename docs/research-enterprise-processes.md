# Enterprise processes similar to Feature Wave Phase A: research report

Date: 2026-12-19. Method: web search plus direct fetch of key pages. Every claim has a URL. "Unverified" means I saw it only in a search snippet or a secondary source, not on a primary page I fetched.

## 1. Conclusion (read this first)

- Feature Wave Phase A already covers most of what these processes do: discovery ladder, problem framing, options, breadboard, EARS rules, a clickable prototype, independent reviewers and two human gates. No process I found has all of these.
- The gaps are mostly about **proof** and **links**, not about missing stages:
  1. No machine-checked trace from requirement ID → prototype state → test (AI-DLC, Spec Kit and Kiro all have one).
  2. No record that shows research was done before a question reached a human (Spec Kit's `research.md` and coverage scan, and AI-DLC's question files and verbatim audit, do this).
  3. No rule → concrete example step whose open-question count decides "ready" (Example Mapping).
  4. No automatic ambiguity, contradiction or gap check on the rules (Kiro requirements analysis, Spec Kit `/analyze`).
  5. No fixed budget with a circuit breaker (Shape Up appetite) and no depth that scales with scope (AI-DLC).
  6. No test with real target users before build (GV Sprint, NN/g, Torres). This is the only expensive gap.
- Warning from Thoughtworks: spec-driven workflows can be "overkill for the size of the problem", and their markdown is "tedious to review" ([Böckeler, martinfowler.com](https://www.martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)). Any addition must be small and machine-checkable, not more prose.

## 2. Comparison table

| Process | Stage it covers | Human approval points | How unknowns and questions are handled | Enterprise adoption evidence | URL |
|---|---|---|---|---|---|
| AWS AI-DLC (awslabs aidlc-workflows) | Ideation → Inception → Construction → Operations | Approve / Request Changes gate after every stage except initialization. "A checkpoint or an approval is never left to the agent." Only the human can choose "Accept as-is". | Questions go in a file with `[Answer]:` tags and lettered options. Mandatory ambiguity and contradiction follow-up. The human's words are logged verbatim by tooling. Unresolved items stay labeled assumptions. | re:Invent 2025 talk: "more than 100" customer experiments, Wipro and a fintech named (secondary transcript). Wipro job ads list facilitating Mob Elaboration. | [stage protocol](https://awslabs.github.io/aidlc-workflows/reference/04-stage-protocol/), [inception](https://awslabs.github.io/aidlc-workflows/reference/04-stages/inception/), [ideation](https://awslabs.github.io/aidlc-workflows/reference/04-stages/ideation/), [DVT214 write-up](https://dev.to/kazuya_dev/aws-reinvent-2025-introducing-ai-driven-development-lifecycle-ai-dlc-dvt214-32b) |
| GitHub Spec Kit | constitution → specify → clarify → plan → tasks → analyze → implement | User answers clarify questions. User approves remediation from `/analyze` ("must not be applied automatically"). | `/specify`: at most 3 `[NEEDS CLARIFICATION]` markers, informed guesses for the rest, assumptions recorded. `/clarify`: coverage scan over 10 categories, at most 5 questions, one at a time, recommended option first. `/plan` Phase 0: each unknown becomes a research task, logged as Decision / Rationale / Alternatives. | Microsoft Digital uses Spec Kit internally (Microsoft Inside Track). | [clarify](https://raw.githubusercontent.com/github/spec-kit/main/templates/commands/clarify.md), [specify](https://raw.githubusercontent.com/github/spec-kit/main/templates/commands/specify.md), [plan](https://raw.githubusercontent.com/github/spec-kit/main/templates/commands/plan.md), [analyze](https://raw.githubusercontent.com/github/spec-kit/main/templates/commands/analyze.md), [Microsoft](https://microsoft.com/insidetrack/blog/engineering-the-frontier-firm-sharing-our-ai-native-approach-to-software-development) |
| Amazon Kiro specs | requirements.md (EARS) → design.md → tasks.md | User reviews each phase. "Quick Spec" skips the approval gates. | Optional requirements analysis: an LLM translates rules to SMT logic, and a solver reports ambiguity, contradictions and gaps. The user picks Option A or B for each finding, or lets an LLM critic pick. | Amazon/AWS product. No named customer case was verified. | [specs](https://kiro.dev/docs/specs/feature-specs/), [deep spec analysis](https://kiro.dev/blog/deep-spec-analysis/), [correctness](https://kiro.dev/docs/specs/correctness/) |
| BMAD Method | Analyst → PM → UX → Architect → PO → dev stories | User runs each agent. The PO checks artifacts against a master checklist before sharding. | Research workflows by Analyst. v6 had an implementation-readiness check (PASS/CONCERNS/FAIL). v7.0.0 retired it into the PO agent. | Open-source community. No enterprise case was verified. | [user guide](https://cdn.jsdelivr.net/npm/@ptnglobal/bmad-method@4.43.1/docs/user-guide.md), [releases](https://github.com/bmad-code-org/BMAD-METHOD/releases) |
| Thoughtworks on SDD | Critique and levels: spec-first, spec-anchored, spec-as-source | Not prescriptive. | Notes that agents ignored research notes and over-applied rules. | Radar status "Assess". | [Böckeler](https://www.martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html), [Radar](https://www.thoughtworks.com/radar/techniques/spec-driven-development) |
| Basecamp Shape Up | Shaping (breadboard, fat marker, rabbit holes, no-gos) → betting table → 6-week build | Betting table (CEO, CTO, senior programmer, product strategist). "There's no 'step two'." | Walk the use case slowly. Patch holes with a decided answer. Declare out of bounds. Take the shaped idea to technical experts before the pitch. | Basecamp's own process (book). | [ch.4](https://basecamp.com/shapeup/1.3-chapter-04), [ch.5](https://basecamp.com/shapeup/1.4-chapter-05), [ch.8](https://basecamp.com/shapeup/2.2-chapter-08) |
| Amazon Working Backwards PR/FAQ | Concept, before build | 1-hour review. Silent reading, then line-by-line comments. Revised drafts go to executives. | The FAQ gives "a candid assessment" of cost and difficulty. The "so what?" test. Most PR/FAQs are never built. | Amazon: most major products since 2004. | [aboutamazon](https://www.aboutamazon.com/news/workplace/an-insider-look-at-amazons-culture-and-processes) |
| GV Design Sprint | Map → sketch → decide → prototype → test | The team decides on Wednesday. The "Decider" role is not on GV's page (unverified). | A realistic facade prototype is tested with customers on Friday. | Slack, Blue Bottle, Nest, Flatiron Health, Medium, and others. | [gv.com/sprint](https://www.gv.com/sprint/) |
| NN/g 5-user testing | Prototype usability | Not applicable. | 5 users find about 85% of usability problems. Several small rounds beat one large round. | NN/g research. | [NN/g](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/) |
| Continuous discovery (Torres) | Outcome → opportunities → solutions → assumption tests | Product trio. Stakeholders see the tree. | Weekly customer interviews. Five assumption types. Success criteria are defined before each test. Compare at least 3 solutions. | BBC Maestro, trivago, Grailed and others are linked case studies. | [OST](https://www.producttalk.org/opportunity-solution-trees/), [assumption testing](https://www.producttalk.org/assumption-testing/) |
| Definition of Ready | Backlog item before sprint | Team-agreed checklist. Not required by the Scrum Guide. | INVEST checklist. | Common practice. Also in Microsoft's engineering playbook. | [Scrum.org](https://www.scrum.org/resources/blog/ready-or-not-demystifying-definition-ready-scrum), [Microsoft playbook](https://playbook.microsoft.com/code-with-engineering/agile-development/advanced-topics/team-agreements/definition-of-ready/) |
| Example Mapping / Three Amigos | Story refinement | Business, dev and test together, about 25 min. | Red cards hold the questions. Many red cards mean the story is not ready: answer them outside the workshop. | Cucumber/BDD community. | [Cucumber](https://cucumber.io/blog/example-mapping-introduction) (404 when fetched; details from secondary sources = unverified), [Automation Panda](https://automationpanda.com/2018/02/27/bdd-example-mapping/) |
| Named AI-agent cases | Delivery with agents | Thoughtworks AU: humans validate intent, review code and check health between features. arXiv case: a single engineer with 4 agents under SDD. | Thoughtworks: "The agent executes specifications; it does not originate them." arXiv: specification quality and institutional knowledge were the binding constraints. | Thoughtworks AU client (unnamed). A regulated enterprise (arXiv 2605.18461). | [Thoughtworks](https://www.thoughtworks.com/en-au/insights/blog/generative-ai/from-specification-to-production-building-enterprise-software-with-agentic-ai), [arXiv](https://arxiv.org/abs/2605.18461) |

## 3. Findings by focus area

### 3.1 Researching unknowns before asking humans, and proving the effort

- **Spec Kit `/specify`** limits open questions to 3 `[NEEDS CLARIFICATION]` markers. Priority order: "scope > security/privacy > user experience > technical details". Everything else gets an informed guess, recorded in an Assumptions section ([specify.md](https://raw.githubusercontent.com/github/spec-kit/main/templates/commands/specify.md)).
- **Spec Kit `/clarify`** first scans the spec against 10 categories and marks each Clear / Partial / Missing:
  - Functional Scope
  - Domain & Data
  - Interaction & UX
  - Non-Functional
  - Integration
  - Edge Cases
  - Constraints & Tradeoffs
  - Terminology
  - Completion Signals
  - Placeholders

  It then asks at most 5 questions in the session, one at a time. Each question has 2–5 options with the recommended one first. Answers are logged under `## Clarifications / ### Session YYYY-MM-DD` as "Q → A". Each answer is merged into the matching section, and contradictory text is replaced. A final coverage table marks each category Resolved / Deferred / Clear / Outstanding ([clarify.md](https://raw.githubusercontent.com/github/spec-kit/main/templates/commands/clarify.md)).
- **Spec Kit `/plan` Phase 0** turns each remaining unknown into a research task for a research agent. Results go to `research.md` as "Decision / Rationale / Alternatives considered". The step ends with "ERROR on gate failures or unresolved clarifications" ([plan.md](https://raw.githubusercontent.com/github/spec-kit/main/templates/commands/plan.md)).
- **AI-DLC** puts questions in a file with `[Answer]:` tags. "Do not proceed with partial answers." Vague or contradictory answers get follow-up questions. When the human says "up to you", the agent decides and records that it decided. Contradictions and conflicting inputs go back to the human. The human's words are logged "COMPLETE and UNMODIFIED", and only tooling may write the audit trail ([stage protocol](https://awslabs.github.io/aidlc-workflows/reference/04-stage-protocol/)).
- **AI-DLC Ideation** has optional stages for market research and competitive analysis, and for feasibility with a RAID log. Unresolved items stay labeled assumptions, and "acceptance doesn't turn them into facts" ([ideation](https://awslabs.github.io/aidlc-workflows/reference/04-stages/ideation/)).
- **Torres** defines success criteria before each assumption test. She recommends starting with the smallest test that takes about an hour: support tickets, analytics, or a talk with sales ([assumption testing](https://www.producttalk.org/assumption-testing/)).
- **Shape Up** takes the shaped idea to technical experts and asks whether it fits the appetite, not whether it is possible ([ch.5](https://basecamp.com/shapeup/1.4-chapter-05)).
- **Gap vs ours.** Our A3 says "researchable → research, never ask". Nothing records which rungs of the ladder were tried, so a reviewer cannot check the effort. We also have no category-coverage scan that shows the question list is complete.

### 3.2 Reviewing intent and requirements for shared understanding

- **Amazon PR/FAQ** reviews:
  - Everyone reads silently first.
  - The most senior people speak last.
  - "Line-by-line … comments" are "the critical part of the meeting".
  - The press release must pass "so what?".
  - Most PR/FAQs are never built.
  ([aboutamazon](https://www.aboutamazon.com/news/workplace/an-insider-look-at-amazons-culture-and-processes))
- **AI-DLC Mob Elaboration**: PM, developers, QA and operations sit together for about 4 hours to validate the AI's questions and stories (re:Invent transcript, secondary: [dev.to](https://dev.to/kazuya_dev/aws-reinvent-2025-introducing-ai-driven-development-lifecycle-ai-dlc-dvt214-32b); "the entire team actively validates AI's questions and proposals", [AWS Builder](https://builder.aws.com/content/30HonEOE2KzaYCYlyDRdbE25yxz/ai-driven-development-life-cycle-reimagining-software-engineering)).
- **AI-DLC reviewer agents** return READY / NOT-READY. The default is 2 iterations. Reviewers "never block". Unresolved findings go to the human gate, and the human's decision on each finding is recorded ([stage protocol](https://awslabs.github.io/aidlc-workflows/reference/04-stage-protocol/)).
- **Example Mapping**: rules (blue) and examples (green) answer questions (red). The session is about 25 minutes. Many red cards mean the story is not ready ([Automation Panda](https://automationpanda.com/2018/02/27/bdd-example-mapping/); original Cucumber post not fetched = unverified).
- **Spec Kit `/checklist`** works as "unit tests for requirements writing". Each item asks about the spec, not the code, for example "Is 'prominent display' quantified…?". At least 80% of items must cite a spec section or a `[Gap]` / `[Ambiguity]` / `[Conflict]` / `[Assumption]` marker ([checklist.md](https://raw.githubusercontent.com/github/spec-kit/main/templates/commands/checklist.md)).
- **Kiro requirements analysis** translates the rules into formal logic. It reports ambiguity (several readings disagree), contradictions (the minimal conflicting set) and gaps (reachable states with no rule). Each finding becomes an A/B choice ([Kiro blog](https://kiro.dev/blog/deep-spec-analysis/)).
- **Gap vs ours.** Our reviewer is an LLM read. We have no formal or deterministic check for contradictions and gaps between rules. We do not turn rules into concrete examples. We do not count open questions as a readiness signal.

### 3.3 Validating concepts and prototypes before build

- **GV Sprint**: a one-day realistic facade prototype is tested with target customers on Friday ([gv.com](https://www.gv.com/sprint/)). Five customers in one-hour sessions: this appears in secondary sources only (unverified on GV's page).
- **NN/g**: 5 users find about 85% of usability problems. Three rounds of 5 beat one round of 15. Use 2 users for low-overhead projects ([NN/g](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/)).
- **Torres**: compare at least 3 solutions, and test their assumptions before building ([OST](https://www.producttalk.org/opportunity-solution-trees/)).
- **Shape Up** deliberately avoids wireframes during shaping, because "specific mockups are going to bias what other people do after you" ([ch.4](https://basecamp.com/shapeup/1.3-chapter-04)). This is a counterpoint to building a high-fidelity prototype early.
- **AI-DLC**: rough mockups in Ideation 1.6, and refined mockups with an interaction spec and an accessibility checklist in Inception 2.5. No user test is described ([ideation](https://awslabs.github.io/aidlc-workflows/reference/04-stages/ideation/), [inception](https://awslabs.github.io/aidlc-workflows/reference/04-stages/inception/)).
- **Gap vs ours.** Our prototype is checked by a crawler, by agent reviewers and by the PO at Gate 2. No real target user ever uses it.

### 3.4 Traceability from requirement to tests

- **AI-DLC** writes a `traceability.json` at each Inception stage: FR/NFR → stories → components → units. A "traceability sensor" checks it, and a phase-boundary check validates "Requirements to Stories to Architecture alignment" ([inception](https://awslabs.github.io/aidlc-workflows/reference/04-stages/inception/)).
- **Spec Kit `/analyze`** is read-only. It builds a coverage table (requirement key, has task?, task IDs) and flags a blocking requirement with zero coverage as CRITICAL. It reports at most 50 findings ([analyze.md](https://raw.githubusercontent.com/github/spec-kit/main/templates/commands/analyze.md)).
- **Kiro** extracts correctness properties from the EARS rules and generates property-based tests. Hovering a property shows its requirement and task. "Not every requirement maps cleanly to a property" ([Kiro correctness](https://kiro.dev/docs/specs/correctness/)).
- **Gap vs ours.** The A7 requirement↔prototype walk and acceptance-testing are done by LLM judgement. No deterministic matrix covers requirement ID → prototype state → test case.

### 3.5 Where humans approve and where agents decide

- **AI-DLC**: a human gate after every stage, sized by depth. Minimal depth covers poc and bugfix, standard covers feature and mvp, comprehensive covers enterprise. "Create exactly the detail needed." In Construction, a recorded checkpoint policy can approve routine completions ([stage protocol](https://awslabs.github.io/aidlc-workflows/reference/04-stage-protocol/)).
- **Shape Up**: one human bet per cycle, then no further approval. The circuit breaker means no automatic extension: an unfinished project goes back to shaping ([ch.8](https://basecamp.com/shapeup/2.2-chapter-08)).
- **Microsoft**: PMs own the spec and resolve ambiguities. Engineers check that the output matches intent. Smaller specs are easier to review ([Microsoft](https://microsoft.com/insidetrack/blog/engineering-the-frontier-firm-sharing-our-ai-native-approach-to-software-development)).
- **Thoughtworks AU case**: business rules and credentials came from humans, and the agent "does not originate" specs ([Thoughtworks](https://www.thoughtworks.com/en-au/insights/blog/generative-ai/from-specification-to-production-building-enterprise-software-with-agentic-ai)).
- **Gap vs ours.** Our gate model fits AI-DLC and Microsoft well. We lack a budget with a circuit breaker, and we lack the verbatim log of human decisions.

## 4. Ranked practices we lack (at most 6)

| # | Practice | Source | Our steps it changes | Cost |
|---|---|---|---|---|
| 1 | **Machine-checked traceability matrix.** Each EARS rule gets a stable ID. A JSON maps rule ID → prototype state or screen (the crawler confirms it exists) → acceptance test ID. A script fails on any rule with zero coverage, any orphan test or state, and any ID drift. | AI-DLC `traceability.json` + sensor; Spec Kit `/analyze` coverage table; Kiro property ↔ requirement links | A5 (IDs), A6 crawler (records state IDs), A7 walk (reads the matrix instead of re-deriving it), spec critic, acceptance-testing | Cheap to medium. One script plus IDs in templates. It saves reviewer tokens, because reviewers check gaps, not the whole document. |
| 2 | **Research receipt and coverage scan before any human question.** intent.md gets a 10-category Clear/Partial/Missing table. Each open item records the ladder rungs tried (code / docs URL / running product / earlier decision), the result, and a Decision / Rationale / Alternatives entry. Questions to a human: at most 3–5, recommended option first. Answers are logged verbatim with the date, then merged into the doc, replacing contradictory text. | Spec Kit `/specify` `/clarify` `/plan` research.md; AI-DLC question files + verbatim audit | A3, A4, intent reviewer (can now check the effort), Gate 1 | Cheap. Template change; a few hundred tokens per unknown. |
| 3 | **Rule → concrete example mapping with a red-card readiness signal.** Each EARS rule gets 1–3 concrete examples (given / when / then, with mock data values). Open questions are counted. Above a threshold, the wave is not ready for Gate 2 (spike or research first). The examples become the prototype's mock data and the acceptance tests. | Example Mapping / Three Amigos (Cucumber); Kiro rules → properties | A5, A6 (mock data), A7, acceptance-testing seed | Cheap. It reuses work already done later in testcases.yml. |
| 4 | **Automatic rule consistency check.** Before the A7 reviewers run: a deterministic lint for vague adjectives, placeholders, passive "shall" and duplicates, plus an LLM pass that samples 2–3 interpretations of each rule and reports contradictions and unhandled states as A/B choices. | Kiro requirements analysis (SMT); Spec Kit `/analyze` ambiguity and inconsistency passes and `/checklist`; BMAD v7.2 `spec_lint.py` | A5 → A7 | Lint is cheap. The multi-interpretation pass is medium (2–3× tokens on the rules section only). |
| 5 | **Appetite and circuit breaker, plus depth by scope.** Gate 1 records an appetite (token / time budget), not an estimate. When the build exceeds it, the agent stops and reshapes instead of extending. Artifact depth (sections required in intent.md and req.md) scales with tier, following AI-DLC minimal / standard / comprehensive. | Shape Up appetite + circuit breaker; AI-DLC depth rule "exactly the detail needed" | A4 / Gate 1, task-brief tiering, build loop | Cheap. It reduces tokens on small work and addresses the Thoughtworks "overkill" critique. |
| 6 | **Real-user prototype test for high-risk user-facing changes.** 2–5 target users do scripted tasks on the A6 prototype. Success criteria are defined before the test. Findings feed Gate 2. Optional: compare 2–3 options on the same tasks. | GV Sprint Friday test; NN/g 5 users; Torres assumption tests | A7 / Gate 2 (new optional evidence) | Expensive in human time (recruiting, about 1 hour per user). Make it conditional on risk; the default stays off. |

Not ranked but worth a single line:
- PR/FAQ "so what?" and "candid cost" FAQ: add them as two questions in intent.md, with an explicit "do not build" outcome at Gate 1 ([aboutamazon](https://www.aboutamazon.com/news/workplace/an-insider-look-at-amazons-culture-and-processes)).
- AI-DLC "learnings ritual": a human correction becomes a project or team rule after a yes/no ([stage protocol](https://awslabs.github.io/aidlc-workflows/reference/04-stage-protocol/)).

## 5. What we already do that matches or exceeds these processes

- Independent read-only reviewers at A4 and A7. AI-DLC reviewers are similar, but non-blocking with a 2-iteration cap. Our design should state the iteration cap too.
- A clickable prototype built from real product controls and checked by a deterministic crawler. None of the SDD tools (Kiro, Spec Kit, BMAD) include a clickable prototype stage. AI-DLC has mockups, but no crawler is described.
- The classification of unknowns (researchable / reversible / business / others). It is richer than Spec Kit's "informed guess vs marker" and AI-DLC's "assumption vs question". It only lacks the receipt (practice #2).

## 6. Unverified or conflicting items

- AI-DLC customer results (Wipro: months of work in 20 hours of mob sessions; a fintech built an app in 48 hours) come from a third-party transcript write-up, not an AWS page ([dev.to](https://dev.to/kazuya_dev/aws-reinvent-2025-introducing-ai-driven-development-lifecycle-ai-dlc-dvt214-32b)). The AWS blog pages were truncated when fetched.
- The "5 customers" in the GV Sprint and the "Decider" role are not on gv.com/sprint. They come from secondary sources and the Sprint book (not fetched).
- The original Example Mapping post (Cucumber) returned 404. Card meanings and the 25-minute timebox come from secondary sources.
- BMAD: the readiness check is described in v6 guides, but the v7.0.0 release notes say it was retired into the PO agent ([releases](https://github.com/bmad-code-org/BMAD-METHOD/releases)). The current behaviour was not verified.
- arXiv 2605.18461: only the abstract was read. The gate design is unknown.
- Pluralsight's "73% fewer security defects" banking claim: the source was not found (unverified).
