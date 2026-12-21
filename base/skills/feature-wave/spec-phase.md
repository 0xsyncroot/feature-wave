# Spec phase — research, clarify, spec, critique

Distilled from 13 real waves (2026-09/10) plus Spec Kit, Kiro, superpowers, HumanLayer and Anthropic's harness posts. Past specs ran 9–90KB and every teammate re-read them; critic round 1 returned REVISE almost every time, mostly for mechanical gaps. The rules below keep the spec short and catch those gaps before a critic is paid for.

## Contents
- Research — briefs that return facts, not opinions
- Clarify — ≤4 decision questions
- Spec — budget, sections, EARS acceptance criteria, stage plan
- Self-check — run before any critic
- Critic loop — one critic, ≤5 blockers, diff-based re-review
- Changing the spec during the build

## Research

- Map first yourself (1–2 `codegraph explore` calls or a grep) so researchers only get real unknowns. Use policy.json modes.researchers as the ceiling. Skip resolved questions.
- Slices do not overlap: architecture & data flow · data model & migration risk · API/contract surface & callers · deps & integrations · edge cases & failure modes · tests & CI · conventions/prior art · runtime/ops. Pick only the ones with open questions.
- Each brief has four parts: **objective questions** (2–4, about how the code is, not what to build — a researcher who knows the target design returns opinions), boundaries (paths, read-only, ~25 tool calls), the 3–5 project rules that matter (researchers run without CLAUDE.md), output path.
- Output: `research/<key>.md` ≤120 lines — facts with `file:line`, constraints, risks, unknowns, 5–10 key files. No recommendations. Message to the lead ≤300 words.
- Spawn unnamed (`wave-researcher`, plain subagent, the model in its frontmatter), all in one message. Read each file once when its notification arrives; do not re-derive what it already proved.

## Clarify

- Intent was settled by the approved `task.md` (task-brief). Never re-ask what it records under Decisions, Non-goals or Assumptions.
- After research, list the choices that would change architecture, data model, tests or UX and that the code cannot answer.
- For unresolved consequential exceptions only, ask ≤4 in ONE AskUserQuestion (the tool's limit). Each: the decision as a question, recommended option first with "(Recommended)", one line on why it matters. Never ask what the code or the earlier conversation answers.
- Record each answer verbatim in the spec's Decisions table as `USER (time): "<words>"`. Choose reversible defaults as LEAD before asking. Only ask the material exceptions in CLAUDE.md. Leave unanswered material decisions and permissions blocked, continue independent work. No open blocker in a stage that starts.

## Spec

Budget: use policy.json modes.spec_lines. Include interfaces and schemas only. Leave routine implementation choices to the owner.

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
- **Project rules applied** (M/L when the project has a CLAUDE.md or a pack): `rule | source file:line | how the spec honors it` (or `n/a: <reason>`). The critic blocks on a cited rule the spec breaks.
- **Risks & rollback** · **Out of scope** · **Left to the builder** · **Assumptions** · **Change log**.
- Under **Risks**, name the risky stages on their own lines: `security: S1 — <why>`, `performance: S2 — <budget, e.g. p95 < 300 ms on 10k rows>`, or `security: none — <reason>`. `wave check-spec` refuses a stage whose files look security-sensitive (auth, session, token, permission, payment, upload, migration, `.sql`, `.env`) or, for M/L, heavy (queries, repositories, jobs, imports, reports, or a criterion with a time or volume limit) when no such line covers it. A named risk is then required at `wave verify`: `security-engineer` writes `W/review/security-<stage>.md` ending `Verdict: PASS`; a performance stage needs `W/evidence/perf-<stage>.md` with `Budget:`, `Measured:` and `Result: PASS`. The file patterns only decide *where* a person-free review is forced; the review itself is still judgment.

## Self-check (lead, before any critic)

Run `wave check-spec SLUG` first: it checks by script what can be checked (task.md ACs present in spec.md, every AC has `verify:` and a priority, planned ACs exist in the spec, each stage has an automated check, no TBD/???/[NEEDS CLARIFICATION], line budget, project rules section) and writes `W/review/analyze.md`. It prints `Spec: <sha256>` for the version it checked{{enterprise: (the plan review cites it)}}. `wave start` and `wave verify` refuse a stage while it fails. The list below covers the rest.

```
[ ] Every ASKS item maps to an AC or an explicit out-of-scope line
[ ] Every AC/Q of task.md is present (same ID) or has a Change log line; every K-n is a row with `verify:`; no NG item is built
[ ] UI work: design source and design ACs present; every UI slice names its screens × viewports, plan the handoff paths for design/ref/<screen>-<w>.png and design/screens/<screen>.md (incl. the real-data state) — design-gate.md §2
[ ] Every AC is EARS-shaped, runtime-observable, has a verify command or manual steps, a stage and a priority; a P0 that cannot reach E3 names its level and limit
[ ] Reuse table filled: nothing marked CREATE that the code already has; every UNKNOWN is a research question
[ ] Every stage has ≥1 automated AC; every slice passes the size test (policy.json slice limits, size written on its line)
[ ] A stage blocked by contracts waits only for the contracts, not for the whole earlier stage
[ ] Tier matches the change: a tweak on a running product is tier S (fast lane), with no POC, critic or separate test design
[ ] Every owned path has exactly one owner; hot shared files named and owned
[ ] Names and signatures identical across contracts, stage plan and ACs
[ ] No placeholders: TBD, "handle edge cases", "appropriate validation", ???, adjectives without numbers
[ ] Every USER decision has verbatim words; nothing attributed to the user that they did not say
[ ] Within the line budget; ≤3 open markers; rollback and out-of-scope stated
[ ] Simplest approach that meets the ACs; added/removed rules or exceptions listed
```

## Critic loop (only where required by risk in SKILL.md)

- One `wave-critic`, spawned unnamed. Choose the lens from the biggest risk: correctness & contracts (default) · runtime/ops & failure modes · safety & product rules · simplicity & scope. A second critic with a different lens only for destructive, migration or safety-critical work.
- The lead supplies relevant CodeGraph excerpts for indexed repositories and saves the read-only response unchanged at W/review/critic-<lens>-r<n>.md. The critic answers as the engineer who must build from this spec without asking the author: ≤5 blockers, each with evidence (`spec line` / `file:line`) and what a wrong guess would change in the build. Non-blocking points go under Notes and do not block. "Nothing important left" → APPROVE.
- Revise **in place**. Before editing, copy `spec.md` → `spec.r<n>.md`. After editing, `diff -u spec.r<n>.md spec.md > review/spec-delta-r<n+1>.diff` and send the same critic (by agent ID) the diff path. Appending fixes at the end of the spec confused critics in past runs (they re-read the old section and flagged it unchanged).
- Round 2 only when a round-1 blocker touched contracts, data model or a destructive step, and it reviews only the delta diff. Never a round 3: at the cap (policy.json critic_rounds) the lead rules on each open blocker and records it as `LEAD` in Decisions{{enterprise: (in the plan check an open blocker stops the wave instead, gates.md)}}. Evidence from 70 past waves: round 2 only confirmed fixes in about half the waves, its real blockers came from the round-1 fix text, and rounds 3+ (21 of 54 waves) found leftovers, while the auditor caught what critics missed. Do not waive unresolved blockers. Escalate only material exceptions.
- Stop the critic once the spec is ratified.

## Changing the spec during the build

Implementation teaches things. Change the spec openly: edit in place, add a Change log line (time · what · why · ACs and owners affected), notify affected owners through their inbox. Never change contracts silently; a contract change sends the stage back through Foundation.{{enterprise: After the plan check, init, start, verify and close refuse a spec.md that differs from the reviewed version (`Spec:` in `review/plan-r<n>.md`) unless new dated Change log lines were added.}} Why a changed file is unrelated to the wave goes in the ledger (`wave scope`), not in the spec.
