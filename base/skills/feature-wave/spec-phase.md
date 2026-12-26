# Spec phase — research, clarify, spec, critique

> **Paths.** This file writes wave paths as in waves started before 5.3 (flat: `I/req.md`, `I/review/`), where `spec.md` is the technical spec. In a wave with a `LAYOUT` file holding 2 they map through layout.json; `wave paths SLUG` prints them: raw, discovery, decisions, intent, ref → `intent/`; req.md, storyboard.json, places/, prototype.html → `concept/`; the behaviour spec and its checklist → `spec/spec.md`, `spec/checklists/`; review/ → `evidence/review/`; the technical spec.md → `plan/plan.md`, its revision copies → `plan/history/`. Script messages already print the layout-2 paths.

Distilled from 13 real waves (2026-09/10) plus Spec Kit, Kiro, superpowers, HumanLayer and Anthropic's harness posts. Past specs ran 9–90KB and every teammate re-read them; solution architect round 1 returned REVISE almost every time, mostly for mechanical gaps. The rules below keep the spec short and catch those gaps before an solution architect is paid for.

## Contents
- Research — briefs that return facts, not opinions
- Clarify — ≤4 decision questions
- Behaviour spec — spec/spec.md: every approved rule in build detail (5.3 waves with Phase A)
- Spec — budget, sections, EARS acceptance criteria, stage plan
- Self-check — run before any solution architect
- Plan review loop — one solution architect, ≤5 blockers, diff-based re-review
- Tasks — derive plan/tasks.md before the build
- Intent check
- Test cases, alongside the build
- Changes during the build

## Research

- Map first yourself (1–2 `codegraph explore` calls or a grep) so researchers only get real unknowns. One researcher per open UNKNOWN row, however many there are. Skip resolved questions; no UNKNOWN row, no researcher.
- A question about how the business or the product works (not the code) goes out as one whole question ([ask-sources.md](ask-sources.md)), with no slice.
- Slices do not overlap: architecture & data flow · data model & migration risk · API/contract surface & callers · deps & integrations · edge cases & failure modes · tests & CI · conventions/prior art · runtime/ops. Pick only the ones with open questions.
- Each brief has four parts: **objective questions** (2–4, about how the code is, not what to build — a researcher who knows the target design returns opinions), boundaries (paths, read-only), the 3–5 project rules that matter, output path.
- Output: `research/<key>.md` ≤120 lines — facts with `file:line`, constraints, risks, unknowns, 5–10 key files. No recommendations. Message to the lead ≤300 words.
- Spawn all in one message (`general-purpose`, prompts.md "Research"). A team when one needs what another finds: they tell each other what touches the other's slice. Otherwise plain subagents. Read each file once when its notification arrives; do not re-derive what it already proved.

## Clarify

- Intent was settled by the approved `task.md` (task-brief). Never re-ask what it records under Decisions, Non-goals or Assumptions.
- After research, list the choices that would change architecture, data model, tests or UX and that the code cannot answer.
- For unresolved consequential exceptions only, ask ≤4 in ONE AskUserQuestion (the tool's limit). Each: the decision as a question, recommended option first with "(Recommended)", one line on why it matters. Never ask what the code, the earlier conversation or decisions.md of this or another wave answers.
- Record each answer verbatim: a product answer in task.md Decisions, a technical one in the plan's Technical decisions, as `USER (time): "<words>"`. Choose reversible defaults as LEAD before asking. Only ask the material exceptions in CLAUDE.md. Leave unanswered material decisions and permissions blocked, continue independent work. No open blocker in a stage that starts.

## Behaviour spec (waves with layout 2 and Phase A)

concept/req.md stays as Gate 2 approved it: it says what the product does at the depth the prototype needs. Before the plan, the lead writes `spec/spec.md` from [templates/spec.md](templates/spec.md): the same rules at the depth an automatic build needs, so builders and the QA engineer never guess.

- Read: the approved req.md and prototype.html (every place and state; for a screen nobody drew, the places req.md names), decisions.md, discovery.md, the research files, the code that applies today's rules, the living spec (`living-spec.mjs show <domain>`).
- Header: `Built from: <the spec.md line of phase-a.mjs stamp I>` and `Domain: <domain> · base: <fingerprint>` (packs.md "Living spec").
- One section per req.md rule: `### R-n · <the rule as approved> · nguồn: req.md:<line>` (`· delta: MODIFIED|REMOVED <d>-<k>` when it changes a living rule). Under it:
  - `- Kịch bản: Cho <state and concrete data>, khi <one action>, thì <what the user sees>`: the normal case, and for a rule with a number or a limit the case at the limit and just past it; one more per failure the rule names.
  - `- Dữ liệu:` fields read or written, type, validation, where they come from today (`file:line`).
  - `- Thông báo:` the exact text shown, from the prototype or the product's terms.
  - `- Quyền:` who may do it, when the rule restricts it.
  - `- Kiểm:` how a test proves it (the AC-n of task.md and the kind of check).
- Sections for what no single rule owns: "Màn và trạng thái", one line per screen and state of the approved prototype, and of req.md for a screen nobody drew (`phase-a.mjs map <W>` prints them with their ids `P-<place>[/<state>]`, words and rules; add the data that brings the build into that state; what must stay the same and what may differ: [prototype-use.md](prototype-use.md)), keep-working items (K-n) with their check, non-functional numbers with their source.
- It adds detail, never behaviour. A rule that req.md lacks, or a change to an approved rule, goes back to req.md and reopens Gate 2 (gates.md). A detail research cannot settle follows the question rules of gates.md.
- Then the requirement checklist: copy [templates/checklist-requirements.md](templates/checklist-requirements.md) to `spec/checklists/requirements.md`, adapt the items to this spec and answer each (questions about the wording, each citing `spec.md:<n>` or `[Gap]`; a failing item is fixed in spec.md first).
- `node <skill>/scripts/phase-a.mjs lint spec <W>` checks it: a section for every req.md rule and no other, each citing its req.md line, scenarios with `khi`/`thì`, a boundary scenario for a rule with a number, a `Kiểm:` line, a line for every screen and state with its approved words, the checklist answered, and `Built from:` still matching the approved files. `wave check-spec` runs it too.

## Plan

The technical plan: `plan/plan.md` in waves with layout 2, `spec.md` in older waves (which keep their old sections). It follows Spec Kit's plan.md (summary, technical context, project rules check, contracts and data model) and adds three parts Spec Kit lacks because one agent builds there: stages with owners, a verification table the scripts read, and risks with rollback.

**One fact, one file.** What the product does lives in task.md (asks, AC-n, Q-n, K-n, non-goals, product decisions, assumptions) and, for Phase A waves, in spec/spec.md (each rule with its scenarios). The plan cites their IDs and never copies their text: a copied sentence drifts. A missing or wrong criterion is a change to task.md (after `wave init`: `wave rebrief`), not a new row here. Older waves whose plan rows carry the AC sentence keep working.

Budget: policy.json `plan.spec_lines` (over it, split the wave or cut repetition). Include interfaces and schemas only. Leave routine implementation choices to the owner.

Sections (template created by `wave-init.sh`):
- **Summary** — the approach chosen, 1–2 rejected with the reason, the asks and ACs it serves (IDs). A refactor states before → after and must get simpler (fewer files, paths or rules).
- **Technical context** — only what the change touches: language and framework, storage, the test runner, constraints, scale, each with `file:line`.
- **Reuse** — what already exists, before anything new: `capability | REUSE / EXTEND / CREATE / UNKNOWN | source file:line`, and the same for tests (existing tests → extend → new tests on the real handler → mocks only for local logic). Phase A's discovery fills this when it ran; otherwise the lead fills it from CodeGraph or grep. An UNKNOWN is a research question, not a guess.
- **Contracts and data model** — interfaces, signatures, API shapes, schema; migrations expand → contract. Large ones go to `plan/contracts/` and `plan/data-model.md`.
- **Project rules check** (Spec Kit's constitution check; whenever the project has a CLAUDE.md, a pack, or documents with rules such as an API contract or a rollout guide): `rule | source file:line | how the plan honors it` (or `n/a: <reason>`). The solution architect blocks on a cited rule the plan breaks.
  - **A written rule stays as it is unless somebody who may change it said so.** "The table has no room for it" is a reason to build more, not to rewrite the contract. When an ask, a criterion, an approved rule or the person's own words do change it, the third column says `CHANGED: <new rule> · A2` (or `AC-3`, `R-4`, `USER "<words>"`).
  - `wave check-spec` refuses a CHANGED row that names nobody, and says when a stage is going to write in a document the plan cites. The stage check shows the reviewers each line of those documents that is gone, reworded or new. (2026-12-23: three of four plans for one task rewrote the client contract as a LEAD decision; the plan check stopped all three.)
- **Stages** — a stage is what is built, reviewed, audited and verified together, by one owner or several. **Plan one stage.** Split off another only when
  - a later part builds on a data model or an interface that has to be right first;
  - the riskiest real path, or a sample the person chooses from, has to be seen before the rest is built; or
  - the whole goes well past about 800 changed lines, the largest size one check was tried on.

  Each stage gets its own check; one check of the finished work found the same planted faults as a check after every stage, 13 of 13, for a third of the tokens (2026-12-23, five stages, 833 lines; larger work was not tried). A stage is verifiable on its own. `--after S1` waits for all of S1: built, reviewed, audited and verified. So:
  - **Several repos or layers (backend, frontend, AI) are owners of one stage, not one stage each.** Lock the interface between them in `plan/contracts/` first; then one builder per repo works at the same time, each against the contract (a stub where the other side is not there yet), and the stage is verified with all of them together.
  - A stage that shares no file with another starts together with it. `wave check-spec` refuses `--after` between such stages without `--because "<reason>"`. A good reason: the riskiest real path is tried first, a migration has to land. "The API comes first" is none: that is what the contract is for.
  - `wave start` names the other stages that can start now; start them in the same turn.
  ```
  ### S2: <end-to-end behaviour from the user's view>
  Blocked by: S1 (or none)   Owns: <paths> → <owner>   ACs: AC-3, AC-4   One fresh context: yes
  Screens: P-items, P-reason        (UI after Phase A: the approved screens this stage builds, each with all its states)
  (Owns includes the docs that describe a changed contract, e.g. an API doc that lists error cases; grep for them in the code map.)
  ```
  `wave check-spec` refuses an approved screen, drawn or not, that no stage builds; one that stays as it is gets `Unchanged: P-<place> — <why>`. `wave mission` hands the builder the links that open those screens in each state, or the places a screen is put together from with the prompt for it.
  Name hot shared files explicitly (lockfiles, root configs, schema/migrations, i18n/copy modules, generated fixtures, registries) and give each one owner.
- **Verification** — one row per AC and K-n of task.md, IDs only:
  ```
  AC-1 | verify: npm test -- tests/auth/expiry.test.ts | S1 | P0
  AC-2 | verify: manual — pause via /admin, enqueue 3, observe 0 processed for 60 s | S2 | P1
  K-1  | verify: npm test -- tests/report/totals.test.ts | S2
  ```
  `wave check-spec` refuses an AC of task.md without a row (or a Change log line saying why it left), a row without `verify:` or a priority, a stage with only manual checks, and a K-n without a row (dropping one changes the brief). Close needs an audit row `K-n | MET | evidence`.
- **Technical decisions** — `D-n | decision | why, rejected | source: LEAD / USER (time, verbatim) / REVIEW r<n>` (an ADR line each). Product decisions stay in task.md.
- **Risks and rollback** — name the risky stages on their own lines: `security: S1 — <why>`, `performance: S2 — <budget, e.g. p95 < 300 ms on 10k rows>`, or `security: none — <reason>`; then how to roll back. `wave check-spec` refuses a stage whose files look security-sensitive (auth, session, token, permission, payment, upload, migration, `.sql`, `.env`) or heavy (queries, repositories, jobs, imports, reports, or a criterion with a time or volume limit) when no such line covers it. A named risk is then required at `wave verify`: `security-engineer` writes `W/evidence/review/security-<stage>.md` ending `Verdict: PASS`; a performance stage needs `W/evidence/checks/perf-<stage>.md` with `Budget:`, `Measured:` and `Result: PASS`. The file patterns only decide *where* a person-free review is forced; the review itself is still judgment.
- **Change log** — time · change · why · ACs and owners affected.

## Self-check (lead, before any solution architect)

Run `wave check-spec SLUG` first: it checks by script what can be checked (every AC and K-n of task.md has a Verification row, every row has `verify:` and a priority, planned ACs have rows, each stage has an automated check, no TBD/???/[NEEDS CLARIFICATION], plan length, project rules section) and writes `W/review/analyze.md`. It prints `Spec: <sha256>` for the version it checked{{enterprise: (the plan review cites it)}}. `wave start` and `wave verify` refuse a stage while it fails. The list below covers the rest.

```
[ ] Every ASKS item maps to an AC or an explicit out-of-scope line
[ ] Every AC of task.md has a Verification row (same ID) or a Change log line; every K-n has a row with `verify:`; no NG item is built; no sentence of task.md or spec.md is copied
[ ] UI work: design source and design ACs present; every UI slice names its screens × viewports, plan the handoff paths for design/ref/<screen>-<w>.png and design/screens/<screen>.md (incl. the real-data state) — design-gate.md §2
[ ] Every AC row has a verify command or manual steps, a stage and a priority; a P0 that cannot reach E3 names its level and limit (the EARS sentence itself is checked in task.md)
[ ] Reuse table filled: nothing marked CREATE that the code already has; every UNKNOWN is a research question
[ ] Every stage has ≥1 automated AC; the size of each owner's part is written on its line; one larger than policy.json `slice` is split, or its line says why it stays whole
[ ] A stage blocked by contracts waits only for the contracts, not for the whole earlier stage
[ ] Route and conditions match the change: the fast lane only when its conditions hold; the plan check when its condition holds; test cases always (designed from the plan while the build runs)
[ ] Every owned path has exactly one owner; hot shared files named and owned
[ ] Names and signatures identical across contracts, stages and the behaviour spec
[ ] No placeholders: TBD, "handle edge cases", "appropriate validation", ???, adjectives without numbers
[ ] Every USER decision has verbatim words; nothing attributed to the user that they did not say
[ ] Within the line budget; ≤3 open markers; rollback stated
[ ] Simplest approach that meets the ACs; added/removed rules or exceptions listed
```

## Tasks (waves with layout 2)

Spec Kit's `tasks` step, done by the lead after the plan and before the plan check (`wave check-spec` refuses a plan without it). Builders never invent their own task split; they tick tasks and keep their progress in `build/tasks/<Sn>-<owner>.md`.

- Read `plan/plan.md` (stages, contracts, data model, owners), `spec/spec.md` (rules, scenarios and checks) and `plan/contracts/` if present.
- One line per task: `- [ ] T001 [P] [S1] <verb> <what> in \`path\`` — every task names the files it edits in backticks and the stage it belongs to.
- Phases in this order: setup → foundation (contracts, schema, shared types: blocks the rest) → one phase per stage in plan order, smallest usable slice first → polish (docs, cleanup). Tests come before the code they check for P0 rules and bug fixes.
- `[P]` = touches no file another task of its stage touches and needs no unfinished task. Tasks on the same file run in order, never `[P]`.
- Each `[P]` group with its own files is one builder (one owner in `wave plan`); the skill sets no other limit on how many run at once.
- Every scenario of `spec/spec.md` is tested: as a row or a check in the test cases, or by the test of a task when only the code can show it. A task does not repeat a row of the test cases for its own sake.

`wave check-spec` refuses: no tasks.md, a stage without tasks, a task without a registered `[Sn]` or a file path, a file no owner of that stage owns, and a `[P]` task that shares a file with another task of its stage.

## Plan review loop (the plan check: {{enterprise:every wave}}{{solo:when the plan has a shared contract, a data model or migration, a destructive step, a written rule marked CHANGED or more than one owner}})

- One `solution-architect`, spawned unnamed. Choose the lens from the biggest risk: correctness & contracts (default) · runtime/ops & failure modes · safety & product rules · simplicity & scope. A second solution architect with a different lens only for destructive, migration or safety-critical work.
- The lead supplies relevant CodeGraph excerpts for indexed repositories and saves the read-only response unchanged at W/review/critic-<lens>-r<n>.md. The solution architect answers as the engineer who must build from this spec without asking the author: ≤5 blockers, each with evidence (`spec line` / `file:line`) and what a wrong guess would change in the build. Non-blocking points go under Notes and do not block. "Nothing important left" → APPROVE.
- Revise **in place**. Before editing, copy `spec.md` → `spec.r<n>.md` (layout 2: `plan/plan.md` → `plan/history/plan.r<n>.md`). After editing, `diff -u spec.r<n>.md spec.md > review/spec-delta-r<n+1>.diff` (layout 2: into `evidence/review/`) and send the same solution architect (by agent ID) the diff path. Appending fixes at the end of the spec confused critics in past runs (they re-read the old section and flagged it unchanged).
- At most policy.json `critic_rounds` rounds look for blockers; round 2 reviews only the delta diff. `wave start` still needs `Verdict: APPROVE`, so blockers left open end in a **closing check**, not in a question to the person:
  1. The lead settles each open blocker in the plan: fix it, or take the simpler way the code already uses, and records it as `LEAD` in Decisions. A blocker about a written rule of the project is settled by keeping the rule.
  2. The same solution architect gets the list of those blockers and the diff: `fixed` or `not fixed` for each. It looks for nothing new; something else it notices goes under Notes, unless the fix itself breaks an approved rule or puts data at risk. All `fixed` → APPROVE, saved as the next `-r<n>.md`.
  3. `not fixed` → the lead changes the approach and runs one more closing check. Still open → that part becomes a later stage with its own plan check, and the rest is built. Only when an approved rule cannot be kept does it reach the person.
  Evidence from 70 past waves: round 2 only confirmed fixes in about half the waves, its real blockers came from the round-1 fix text, and rounds 3+ (21 of 54 waves) found leftovers, while the QA engineer caught what the reviews of the plan missed. On 2026-12-22 a wave stopped to ask how to go on after round 2, with the fix already made: the old rule allowed no third round and `wave start` no build without approval.
- Stop the solution architect once the spec is ratified.

## Intent check

Every document after Gate 2 is an agent's copy of what the person approved, and each copy can drift: a dropped case, an extra option, a limit that moved. Scripts check form (lint spec: every req.md rule has a section, none is new; check-spec: every AC and K-n has a Verification row). They cannot check meaning. So after the plan and tasks, before the first `wave start`, one `business-analyst` (mission `fidelity`, fresh context, read-only) compares spec/spec.md and plan/plan.md with task.md and the approved req.md and prototype.


When the plan check runs too, send both in one message: they read the same plan from the same `wave check-spec` run, and one edit of the plan then answers both. One after the other, each fix makes the other review stale.
1. `wave check-spec` prints `Chain: task.md <fp> · req.md <fp> · prototype.html <fp> · spec.md <fp> · plan.md <fp>`. Give the reviewer that line.
2. The lead saves the answer unchanged at `W/evidence/review/fidelity-r<n>.md`: a row per ask and rule (`same`, `narrowed`, `widened`, `changed`, `missing`), a row per invented behaviour, the findings (blocker or minor), the gaps table, the `Chain:` line, the verdict. A blocker is a drift, an invention, or an approved word no check is aimed at. A gap is a wrong build that passes a check aimed at the right thing (`Wrong build: …`).
3. Fix each blocker in the derived file, then run a new round. When the approved file itself is wrong, reopen Gate 2 (front.md) or `wave rebrief`: never bend the approved file to match the plan.
4. Do not fix gaps in the plan and do not run a round for them: there is always one more wrong build to name. Give the table to the test-engineer and to the owner of the stage as a hint. The test cases, designed from the spec, are what has to catch a wrong build.
5. Minor findings stay in the review. Fix them together with a change that needs a new round anyway: any edit to spec or plan changes the `Chain:` line.
6. Start, verify and close refuse until the newest round cites the current `Chain:` line, has a row for every ask and rule, and passes with every row `same` and no blocker. A change to spec or plan during the build therefore gets a new round before the next verify.

The QA engineer at verify and the person at the end check the build against the same approved items; this check catches the drift before anything is built from it.

## Test cases, alongside the build

Every wave, as soon as the plan is final and the intent check passes: send the test engineer's call that `wave start` prints, together with the builders' calls. It does `qa.mjs init <slug> --wave <slug>`, then acceptance-testing T1 (process.md, test-design.md) while the builders work; the same test engineer runs them later. The cases come from task.md (asks, AC-n sentences, K-n), the plan's Verification rows, Risks and Project rules check (PR-n), and every `### R-n` of spec/spec.md, each scenario a row of a table or a check in a flow (test-design.md §4); the gaps of the intent check are hints for their data. `qa.mjs lint` checks coverage and the clarity rules and prints `Cases: <12 hex>`, the fingerprint of this set. qa.mjs writes `.qa/<slug>/testcases.md`, the map a person reads, stamped with the same fingerprint. `wave verify` refuses a stage until the cases are ready, the map is current, and its P0 cases pass. An independent review of the cases is no step of its own: ask for one when a wrong expected value would cost money, data or access (process.md T2); once asked for, a REVISE holds the stage until the cases change.

## Changes during the build

Implementation teaches things, and a fix may change what was planned. Change the files openly, top down, and never skip one: req.md (only through a new Gate 2, front.md) → spec/spec.md → plan/plan.md → plan/tasks.md → the test cases. Each file is built from the ones above it (the trace chain).

1. Edit the highest file the fix touches. Notify affected owners through their inbox. Never change a contract silently; a contract change sends the stage back through Foundation.
2. Stamp it with the reason: `wave trace SLUG spec|plan|tasks|testcases --reason "<what changed and why>" --ids <IDs it touches>`.
3. For each file below: update it, or confirm it needs no change, and stamp it (`--no-change` with the reason). `wave trace SLUG` shows what is stale; a stamp is refused while a file above is stale, so the order holds.
4. A changed expected value in the test cases names the requirement line that asks for it.

From the first `wave start` (its baseline), start, verify and close refuse a chain file that changed without a stamp, or whose source changed after it was stamped. Every stamp is a line in `W/evidence/trace.md` (time · file · updated or no change needed · after which source · why · IDs) and a ledger event. The plan's Change log stays the short history of the plan itself; a line there makes nothing stale, and a change to one stage leaves the checks of the others standing. {{enterprise: After the plan check, init, start, verify and close refuse a spec.md that differs from the reviewed version (`Spec:` in `review/plan-r<n>.md`) unless new dated Change log lines were added.}} Why a changed file is unrelated to the wave goes in the ledger (`wave scope`), not in the plan.
