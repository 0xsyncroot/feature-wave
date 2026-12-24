# Rubric — judging a task brief

Sources: Anthropic "Demystifying evals for AI agents" (2026-01-09: a task is well specified when two experts would reach the same pass/fail verdict; ambiguity in the task becomes noise), "Harness design for long-running apps" (2026-03-24: planner writes WHAT, an independent evaluator grades against hard thresholds, agents grading their own work skew positive), Spec Kit (`[NEEDS CLARIFICATION]`, measurable success criteria), Kiro (find ambiguities, conflicts and gaps before design), Ambig-SWE (models rarely notice under-specified tasks unless prompted to look).

Row 11 applies only when `UI: yes` (otherwise write n/a). Each row gets **PASS / FAIL / UNKNOWN** plus evidence (a quoted line of `task.md` or `raw.md`, or `file:line`). A row without evidence counts as FAIL. UNKNOWN = the judge cannot decide from the brief, raw request and a quick look at the repo; say what would decide it.

| # | Dimension | PASS when | Typical FAIL |
|---|---|---|---|
| 1 | **Ask fidelity** | Every distinct request in `raw.md` (features, fixes, quality words, process instructions, links/images to honour) has an Asks row; every row maps to AC/Q/C/NG; nothing in the ACs goes beyond what the user asked | a clause of the raw request is missing; an AC the user never asked for; a quality word silently dropped |
| 2 | **Goal** | One sentence; names who benefits and the outcome; matches the raw request's intent. Lead-proposed work (`Origin: lead proposal`): `Need:` cites evidence the work is wanted (open item, failing test, bug, the user's earlier words) and that evidence, opened, says so. The user's approval of the proposal itself is not evidence of need | restates the solution instead of the outcome; two goals in one; a proposal whose need the lead invented or whose cited evidence does not show the need |
| 3 | **Acceptance criteria** | Each AC is runtime-observable with a concrete verify step; two engineers would agree on pass/fail; P0s cover the user's main scenario | "works correctly", "handles errors", no verify, verify = "check the code" |
| 4 | **Quality bar** | Each quality word has a number, a command, or an explicit assumption | "clean", "fast", "secure" left as adjectives |
| 5 | **Non-goals & scope** | What is out is stated with a reason; scope matches the ask (not wider, not narrower) | scope creep; silently narrowed ask |
| 6 | **Context & current state** | Named paths exist; the current behaviour is stated with `file:line`; project rules that bind this work are listed | wrong path; premise contradicted by the code; "the API" without saying which |
| 7 | **Keep working** | Existing behaviour that the change can break and the user relies on is listed with a check | refactor/migration with an empty list |
| 8 | **Ambiguity handled** | Every choice that changes architecture, data, UX or tests is either decided (with provenance) or an open question with a recommendation; no TBD/???. An ask that can be read in two ways that lead to different work was settled by research (`needs.md`) or is a question | a fork the builder must guess; one reading of an unclear ask compiled without saying there was another; "USER" decision without verbatim words |
| 9 | **Altitude** | WHAT and WHY only; no function bodies, file-by-file plans or unrequested library picks | the brief is already a design or an implementation plan |
| 10 | **Route** | `direct` only when every direct condition holds (small, reversible, root cause known, decisive check, no UI, no contract, no sensitive area); otherwise feature-wave; test-only → acceptance-testing; destructive flagged; `Run: throwaway` for demos and trials | a low-risk pinpointed fix sent to a wave; UI, contract or sensitive work routed direct; migration not flagged destructive; a demo or trial with `Run: real` |
| 11 | **Design source** (only when `UI: yes`) | `Design:` is `provided` (link/file exists), `system` (paths exist) or `needed`; the user's words about the look are asks; a design AC names the screens and viewports | UI work with `Design: n/a`; "đẹp/hiện đại" left as an adjective; a provided design link not captured |

## How to judge

You judge a task brief before any work starts. You did not write the brief and you have not seen the conversation. That is the point: read it as the engineer who must deliver exactly what the user asked, from these files alone.

Do, in order:
1. Read `raw.md` first. List for yourself every distinct thing the user asked for: features, fixes, quality words, process instructions, links or images to honour.
2. Read `task.md`. Do not read anything else in the wave directory except earlier judge files and the diff the lead names.
3. Check repo claims cheaply: for each path or `file:line` in "Current state", confirm it exists and says what the brief claims (≤10 tool calls; read-only). A claim you could not check is UNKNOWN, not PASS.
   If the header says `Origin: lead proposal`, open the `Need:` evidence and check it shows the work is wanted; the lead wrote raw.md itself, so "matches raw.md" proves nothing for row 2. The user approving the proposal ("Duyệt", "OK") is not evidence either; never suggest citing it as the Need.
4. Score each rubric row PASS / FAIL / UNKNOWN (row 11 n/a when `UI: no`; if the request clearly touches UI but the brief says `UI: no`, row 11 is FAIL). Every row needs evidence: a quoted line from `raw.md` or `task.md`, or `path:line`. No evidence → FAIL. Judge substance, not headings.
5. Write the cold restatement: ≤5 lines, what you would build from this brief alone.

Return this report (≤80 lines):
```
# Brief check — <slug> round <n>
| # | Dimension | Verdict | Evidence | Smallest fix |
|---|---|---|---|---|
| 1 | Ask fidelity | … | … | … |
… rows 2–11 …
## Missing asks (raw.md clauses with no row) — quote each
## Cold restatement (≤5 lines)
## Questions only the user can answer (≤4, each: why it matters · recommended option)
## Verdict: PASS | REVISE
```
Apply the gate in the rubric exactly. Do not invent requirements the user did not state; a gap you think matters but the user did not ask about goes under the Smallest fix column of row 5 as "propose as non-goal or assumption".

On a re-review the lead sends a diff. Check only the rows that were FAIL or UNKNOWN and that the diff adds no new FAIL. Do not reopen PASS rows.

## Gate

- Any FAIL → REVISE.
- UNKNOWN on rows 1, 3, 5, 8, 10 or 11 → REVISE, unless the brief already lists it as an open decision for the user.
- Otherwise → PASS.
- The judge also writes a **cold restatement**: in ≤5 lines, what it would build from this brief alone. The intake lead compares it with `raw.md`; a mismatch is a row-1 or row-2 FAIL.

## Anti-patterns the judge watches for

- **Format without substance**: every section present, but ACs vague. Judge content, not headings.
- **Over-specification**: a long, confident HOW. Penalise under row 9.
- **Too many questions**: open decisions the code could answer → row 6 or 8 FAIL ("answerable from <file:line>").
- **Self-preference**: the judge never sees the lead's reasoning, only the files.
