# Spec phase — research, clarify, spec, critique

> **Paths.** This file writes wave paths as in waves started before 5.3 (flat: `I/req.md`, `I/review/`), where `spec.md` is the technical spec. In a wave with a `LAYOUT` file holding 2 they map through layout.json; `wave paths SLUG` prints them: raw, discovery, decisions, intent, ref → `intent/`; req.md, storyboard.json, places/, prototype.html → `concept/`; the behaviour spec and its checklist → `spec/spec.md`, `spec/checklists/`; review/ → `evidence/review/`; the technical spec.md → `plan/plan.md`, its revision copies → `plan/history/`. Script messages already print the layout-2 paths.

Distilled from 13 real waves (2026-09/10) plus Spec Kit, Kiro, superpowers, HumanLayer and Anthropic's harness posts. Past specs ran 9–90KB and every teammate re-read them; critic round 1 returned REVISE almost every time, mostly for mechanical gaps. The rules below keep the spec short and catch those gaps before a critic is paid for.

## Contents
- Research — briefs that return facts, not opinions
- Clarify — ≤4 decision questions
- Behaviour spec — spec/spec.md: every approved rule in build detail (5.3 waves with Phase A)
- Spec — budget, sections, EARS acceptance criteria, stage plan
- Self-check — run before any critic
- Critic loop — one critic, ≤5 blockers, diff-based re-review
- Tasks — derive plan/tasks.md before the build
- Changing the spec during the build

## Research

- Map first yourself (1–2 `codegraph explore` calls or a grep) so researchers only get real unknowns. One researcher per open UNKNOWN row, at most policy.json `plan.researchers_max`. Skip resolved questions; no UNKNOWN row, no researcher.
- Slices do not overlap: architecture & data flow · data model & migration risk · API/contract surface & callers · deps & integrations · edge cases & failure modes · tests & CI · conventions/prior art · runtime/ops. Pick only the ones with open questions.
- Each brief has four parts: **objective questions** (2–4, about how the code is, not what to build — a researcher who knows the target design returns opinions), boundaries (paths, read-only, ~25 tool calls), the 3–5 project rules that matter (researchers run without CLAUDE.md), output path.
- Output: `research/<key>.md` ≤120 lines — facts with `file:line`, constraints, risks, unknowns, 5–10 key files. No recommendations. Message to the lead ≤300 words.
- Spawn unnamed (`wave-researcher`, plain subagent, the model in its frontmatter), all in one message. Read each file once when its notification arrives; do not re-derive what it already proved.

## Clarify

- Intent was settled by the approved `task.md` (task-brief). Never re-ask what it records under Decisions, Non-goals or Assumptions.
- After research, list the choices that would change architecture, data model, tests or UX and that the code cannot answer.
- For unresolved consequential exceptions only, ask ≤4 in ONE AskUserQuestion (the tool's limit). Each: the decision as a question, recommended option first with "(Recommended)", one line on why it matters. Never ask what the code or the earlier conversation answers.
- Record each answer verbatim in the spec's Decisions table as `USER (time): "<words>"`. Choose reversible defaults as LEAD before asking. Only ask the material exceptions in CLAUDE.md. Leave unanswered material decisions and permissions blocked, continue independent work. No open blocker in a stage that starts.

## Behaviour spec (waves with layout 2 and Phase A)

concept/req.md stays as Gate 2 approved it: it says what the product does at the depth the prototype needs. Before the plan, the lead writes `spec/spec.md` from [templates/spec.md](templates/spec.md): the same rules at the depth an automatic build needs, so builders and the auditor never guess.

- Read: the approved req.md and prototype.html (every place and state), decisions.md, discovery.md, the research files, the code that applies today's rules, the living spec (`living-spec.py show <domain>`).
- Header: `Built from: <the spec.md line of phase-a.py stamp I>` and `Domain: <domain> · base: <fingerprint>` (packs.md "Living spec").
- One section per req.md rule: `### R-n · <the rule as approved> · nguồn: req.md:<line>` (`· delta: MODIFIED|REMOVED <d>-<k>` when it changes a living rule). Under it:
  - `- Kịch bản: Cho <state and concrete data>, khi <one action>, thì <what the user sees>`: the normal case, and for a rule with a number or a limit the case at the limit and just past it; one more per failure the rule names.
  - `- Dữ liệu:` fields read or written, type, validation, where they come from today (`file:line`).
  - `- Thông báo:` the exact text shown, from the prototype or the product's terms.
  - `- Quyền:` who may do it, when the rule restricts it.
  - `- Kiểm:` how a test proves it (the AC-n of task.md and the kind of check).
- Sections for what no single rule owns: states per screen (empty, loading, error, success), keep-working items (K-n) with their check, non-functional numbers with their source.
- It adds detail, never behaviour. A rule that req.md lacks, or a change to an approved rule, goes back to req.md and reopens Gate 2 (gates.md). A detail research cannot settle follows the question rules of gates.md.
- Then the requirement checklist: copy [templates/checklist-requirements.md](templates/checklist-requirements.md) to `spec/checklists/requirements.md`, adapt the items to this spec and answer each (questions about the wording, each citing `spec.md:<n>` or `[Gap]`; a failing item is fixed in spec.md first).
- `python3 -I <skill>/scripts/phase-a.py lint spec <W>` checks it: a section for every req.md rule and no other, each citing its req.md line, scenarios with `khi`/`thì`, a boundary scenario for a rule with a number, a `Kiểm:` line, the checklist answered, and `Built from:` still matching the approved files. `wave check-spec` runs it too.

## Spec

The technical spec: `plan/plan.md` in waves with layout 2 (the behaviour spec above is its input), `spec.md` in older waves.

Budget: policy.json `plan.spec_lines` (over it, split the wave or cut repetition). Include interfaces and schemas only. Leave routine implementation choices to the owner.

Sections (template created by `wave-init.sh`):
- **Problem** — ASKS IDs covered, the why, current state with `file:line`. Start from `task.md`: its AC-n, Q-n, K-n and NG-n keep their IDs here; refine wording, add ACs, but drop or change an AC or Q only with a Change log line saying why. A K-n is never dropped in the spec: dropping one changes the brief. Each keep-working item is a row `K-1 | <behaviour that must keep working> | verify: <check>` under `## Keep working`; `wave check-spec` refuses a missing one, and close needs an audit row `K-1 | MET | evidence`.
- **Approach** — chosen + 1–2 rejected alternatives with the reason.
- **Reuse** — what already exists, before anything new: `capability | REUSE / EXTEND / CREATE / UNKNOWN | source file:line`, and the same for tests (existing tests → extend → new tests on the real handler → mocks only for local logic). Phase A's discovery fills this when it ran; otherwise the lead fills it from CodeGraph or grep. An UNKNOWN is a research question, not a guess.
- **Before → after** — refactors must get simpler (fewer files/paths/rules).
- **Contracts** — interfaces, signatures, API shapes, data model; migrations expand → contract.
- **Stage plan** — vertical slices, each verifiable on its own:
  ```
  ## S2: <end-to-end behaviour from the user's view>
  Blocked by: S1 (or none)   Owns: <paths> → <builder>   ACs: AC-3, AC-4   One fresh context: yes
  (Owns includes the docs that describe a changed contract, e.g. an API doc that lists error cases; grep for them in the code map.)
  ```
  Name hot shared files explicitly (lockfiles, root configs, schema/migrations, i18n/copy modules, generated fixtures, registries) and give each one owner.
- **Acceptance criteria** — one row each, EARS form, runtime-observable:
  ```
  AC-1 | When a user submits an expired token, the API shall return 401 with code TOKEN_EXPIRED | verify: pytest tests/auth/test_expiry.py::test_401 | S1 | P0
  AC-2 | While the queue is paused, the worker shall not dequeue jobs | verify: manual — pause via /admin, enqueue 3, observe 0 processed for 60 s | S2 | P1
  AC-3 | If the upstream times out, then the service shall retry ≤3 times and log RETRY_EXHAUSTED | verify: <cmd> | S2 | P0
  ```
  EARS patterns: Ubiquitous "The <system> shall …" · "While <state>, …" · "When <trigger>, …" · "Where <feature>, …" · "If <condition>, then …". Keep-working items from preflight become ACs too.
- **Decisions** — `D-n | decision | source: USER (time, verbatim) / LEAD / CRITIC r<n>`.
- **Project rules applied** (whenever the project has a CLAUDE.md or a pack): `rule | source file:line | how the spec honors it` (or `n/a: <reason>`). The critic blocks on a cited rule the spec breaks.
- **Risks & rollback** · **Out of scope** · **Left to the builder** · **Assumptions** · **Change log**.
- Under **Risks**, name the risky stages on their own lines: `security: S1 — <why>`, `performance: S2 — <budget, e.g. p95 < 300 ms on 10k rows>`, or `security: none — <reason>`. `wave check-spec` refuses a stage whose files look security-sensitive (auth, session, token, permission, payment, upload, migration, `.sql`, `.env`) or heavy (queries, repositories, jobs, imports, reports, or a criterion with a time or volume limit) when no such line covers it. A named risk is then required at `wave verify`: `security-engineer` writes `W/review/security-<stage>.md` ending `Verdict: PASS`; a performance stage needs `W/evidence/perf-<stage>.md` with `Budget:`, `Measured:` and `Result: PASS`. The file patterns only decide *where* a person-free review is forced; the review itself is still judgment.

## Self-check (lead, before any critic)

Run `wave check-spec SLUG` first: it checks by script what can be checked (task.md ACs present in spec.md, every AC has `verify:` and a priority, planned ACs exist in the spec, each stage has an automated check, no TBD/???/[NEEDS CLARIFICATION], plan length, project rules section) and writes `W/review/analyze.md`. It prints `Spec: <sha256>` for the version it checked{{enterprise: (the plan review cites it)}}. `wave start` and `wave verify` refuse a stage while it fails. The list below covers the rest.

```
[ ] Every ASKS item maps to an AC or an explicit out-of-scope line
[ ] Every AC/Q of task.md is present (same ID) or has a Change log line; every K-n is a row with `verify:`; no NG item is built
[ ] UI work: design source and design ACs present; every UI slice names its screens × viewports, plan the handoff paths for design/ref/<screen>-<w>.png and design/screens/<screen>.md (incl. the real-data state) — design-gate.md §2
[ ] Every AC is EARS-shaped, runtime-observable, has a verify command or manual steps, a stage and a priority; a P0 that cannot reach E3 names its level and limit
[ ] Reuse table filled: nothing marked CREATE that the code already has; every UNKNOWN is a research question
[ ] Every stage has ≥1 automated AC; every slice passes the size test (policy.json slice limits, size written on its line)
[ ] A stage blocked by contracts waits only for the contracts, not for the whole earlier stage
[ ] Route and conditions match the change: the fast lane only when its conditions hold; the plan check when its condition holds; test cases always (designed next, before `wave start`)
[ ] Every owned path has exactly one owner; hot shared files named and owned
[ ] Names and signatures identical across contracts, stage plan and ACs
[ ] No placeholders: TBD, "handle edge cases", "appropriate validation", ???, adjectives without numbers
[ ] Every USER decision has verbatim words; nothing attributed to the user that they did not say
[ ] Within the line budget; ≤3 open markers; rollback and out-of-scope stated
[ ] Simplest approach that meets the ACs; added/removed rules or exceptions listed
```

## Tasks (waves with layout 2)

Spec Kit's `tasks` step, done by the lead after the plan and before the plan check (`wave check-spec` refuses a plan without it). Builders never invent their own task split; they tick tasks and keep their progress in `build/tasks/<Sn>-<owner>.md`.

- Read `plan/plan.md` (stages, contracts, data model, owners), `spec/spec.md` (rules, scenarios and checks) and `plan/contracts/` if present.
- One line per task: `- [ ] T001 [P] [S1] <verb> <what> in \`path\`` — every task names the files it edits in backticks and the stage it belongs to.
- Phases in this order: setup → foundation (contracts, schema, shared types: blocks the rest) → one phase per stage in plan order, smallest usable slice first → polish (docs, cleanup). Tests come before the code they check for P0 rules and bug fixes.
- `[P]` = touches no file another task of its stage touches and needs no unfinished task. Tasks on the same file run in order, never `[P]`.
- Each `[P]` group with its own files is one builder (one owner in `wave plan`); the skill sets no other limit on how many run at once.
- Every scenario of `spec/spec.md` maps to at least one task that tests it.

`wave check-spec` refuses: no tasks.md, a stage without tasks, a task without a registered `[Sn]` or a file path, a file no owner of that stage owns, and a `[P]` task that shares a file with another task of its stage.

## Critic loop (the plan check: {{enterprise:every wave}}{{solo:when the plan has a shared contract, a data model or migration, a destructive step or more than one owner}})

- One `wave-critic`, spawned unnamed. Choose the lens from the biggest risk: correctness & contracts (default) · runtime/ops & failure modes · safety & product rules · simplicity & scope. A second critic with a different lens only for destructive, migration or safety-critical work.
- The lead supplies relevant CodeGraph excerpts for indexed repositories and saves the read-only response unchanged at W/review/critic-<lens>-r<n>.md. The critic answers as the engineer who must build from this spec without asking the author: ≤5 blockers, each with evidence (`spec line` / `file:line`) and what a wrong guess would change in the build. Non-blocking points go under Notes and do not block. "Nothing important left" → APPROVE.
- Revise **in place**. Before editing, copy `spec.md` → `spec.r<n>.md` (layout 2: `plan/plan.md` → `plan/history/plan.r<n>.md`). After editing, `diff -u spec.r<n>.md spec.md > review/spec-delta-r<n+1>.diff` (layout 2: into `evidence/review/`) and send the same critic (by agent ID) the diff path. Appending fixes at the end of the spec confused critics in past runs (they re-read the old section and flagged it unchanged).
- Round 2 only when a round-1 blocker touched contracts, data model or a destructive step, and it reviews only the delta diff. Never a round 3: at the cap (policy.json critic_rounds) the lead rules on each open blocker and records it as `LEAD` in Decisions{{enterprise: (in the plan check an open blocker stops the wave instead, gates.md)}}. Evidence from 70 past waves: round 2 only confirmed fixes in about half the waves, its real blockers came from the round-1 fix text, and rounds 3+ (21 of 54 waves) found leftovers, while the auditor caught what critics missed. Do not waive unresolved blockers. Escalate only material exceptions.
- Stop the critic once the spec is ratified.

## Then the test cases, before the build

Every wave: `qa.py init <slug> --wave <slug>`, then acceptance-testing T1–T2 (test-design.md): the cases come from task.md (asks, K-n), the plan's ACs, Risks and Project rules (PR-n), and every `### R-n` of spec/spec.md with at least one case per scenario. `qa.py lint` checks the count; an independent `test-reviewer` approves. `wave start` refuses until the cases are ready and reviewed. qa.py writes `.qa/<slug>/testcases.md`, the map a person reads.

## Changing the spec during the build

Implementation teaches things. Change the spec openly: edit in place, add a Change log line (time · what · why · ACs and owners affected), notify affected owners through their inbox. Never change contracts silently; a contract change sends the stage back through Foundation.{{enterprise: After the plan check, init, start, verify and close refuse a spec.md that differs from the reviewed version (`Spec:` in `review/plan-r<n>.md`) unless new dated Change log lines were added.}} Why a changed file is unrelated to the wave goes in the ledger (`wave scope`), not in the spec.
