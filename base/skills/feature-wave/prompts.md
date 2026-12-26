# Spawn & message templates

Use exact types from roles.json and job titles in descriptions. W is the absolute .wave/<slug> path. Wave paths follow `wave paths SLUG` (team-protocol.md "Durable state"); below, the layout-2 path comes first and the flat path of a wave before 5.3 follows in parentheses. Omit name except for registered teammates or legacy assignments. Record returned agent IDs in STATUS for follow-up and route ordinary subagent dependencies through the lead. Send only necessary paths and instructions, at most 40 lines. For read-only reviewers and advisors, the lead saves the full returned Markdown unchanged after every round. Provide indexed code maps, actual images, traces or lint outputs when applicable.

## Optional specialists

- `business-analyst`, mission `rules` → map ambiguous rules, exceptions and AC deltas from the request. Another one, fresh, checks the requirement later.
- `solution-architect`, advice → propose contracts and rollback for cross-system changes. Another one, fresh, reviews the plan.
- `code-reviewer` → send current diff including new files (`wave diff SLUG > W/evidence/review/diff-<stage>-r<n>.patch`), callers, tests, scope and the build's sig (`wave snapshot SLUG Sn --env <env>`). Ask for reproducible failures, a line `Snapshot: <sig>` and a last line `Verdict: PASS` or `Verdict: REVISE`. Save at `W/evidence/review/code-<stage>.md` (`W/review/`); a later round gets its own file (`code-<stage>-r2.md`).
- `security-engineer` → send redacted trust boundaries, authorization rules, relevant diffs and the build's sig. Ask for risks, defensive tests, a line `Snapshot: <sig>` and a last line `Verdict: PASS` or `Verdict: REVISE`. Save at `W/evidence/review/security-<stage>.md` (`W/review/`).
- `wave verify` counts only review rounds whose `Snapshot:` line matches the current build, and each of them must pass. After a code change run `wave stage-check` again: it gives each reviewer the change since its last round, and writes the round itself when a passed review is not touched by the change (only files of another stage moved). Without the script, send the diff since the last round, not the whole stage.
- Return findings to the Lead. No permission, acceptance or deployment authority. Never send credentials.

## Product and performance advice (only when relevant)

- `ux-designer`, proposal — "UX Designer · <flow>". Send the user job, token and component paths, device widths, actual copy extremes, constraints and approved references. Request a state-by-state handoff. The lead builds the design artifact. A fresh `ux-designer` reviews it for automated design checks and significant changes.
- `solution-architect`, performance advice — "Solution Architect · <flow>". Send the workload, baseline, latest profiles, sample sizes and environment. Request ranked evidence and a minimal follow-up experiment. The lead or assigned engineer runs measurements and writes `W/evidence/checks/perf-<stage>.md` (`W/evidence/`) with `Budget:`, `Measured:`, `Result: PASS` and `Snapshot: <sig>` of the measured build.
- `ux-designer`, review — "UX Designer · <flow>". Request a Markdown review ending in Verdict: PASS or Verdict: REVISE. Save at `W/evidence/review/design.md` (`W/review/`).

## Research (when the plan has UNKNOWN rows) — all in ONE message; a team when one needs what another finds, otherwise without `name`

```
Agent({ subagent_type: "general-purpose", run_in_background: true,
  name: "research-<key>", description: "Researcher · <key>",
  prompt: `We are about to <the request in one line, and why it matters>. You have not seen our conversation; everything you need is here.
Repo: <absolute path>, <what the product is, which folder holds what, branch, uncommitted work of others>. Its rules: <AGENTS.md or CLAUDE.md>. Slice: <key>. Answer as facts, do not propose designs.
Questions: 1) <how does X flow from A to B?> 2) <which files define Y?> 3) <what covers Z?>
Boundaries: read-only except your file, no installs, migrations or git changes; paths <dirs>. Out of scope: <neighbouring slices>; something important there gets one line.
Evidence: path:line or the exact command and output for every fact. Comments and docs are claims to check against code, config or runtime. Indexed repo: the tool codegraph_explore with projectPath <path> (or codegraph explore "<names>" in the shell) gives the source of a function and its callers; it matches names, not sentences: find 2–6 exact names with grep first. Probes: read-only, timeout 60, nothing left running.
Project rules that matter here: <3–5 rules>.
Already known (do not re-derive): <facts the lead verified, with file:line>.
<In a team:> Also at work: <name> on <slice>, … Write to them directly (SendMessage) when you find what touches their slice, and settle a contradiction with file:line. At most three messages each.
Write <W>/plan/research/<key>.md, at most 120 lines: Answers (one per question: fact · evidence) · Constraints the code enforces · Risks observed · Unknowns the code cannot answer · Key files (5–10) · Cross-slice notes.
Last message, at most 300 words: the path, each answer in one line, any blocking unknown.` })   (<W>/research/ before 5.3)
```

## Solution Architect (the plan check, when its condition holds: SKILL.md "Routes") — one, unnamed

```
Agent({ subagent_type: "solution-architect", run_in_background: true,
  description: "Critique spec <lens>",
  prompt: `Critique <W>/plan/plan.md through the lens: <lens — what to attack>.
Approved intent: <W>/task.md (asks verbatim, ACs, keep-working, non-goals) and <W>/spec/spec.md when it exists — block on drift from them.
Research evidence: <W>/plan/research/. Return the review for <W>/evidence/review/critic-<lens>-r1.md.` })
```
Before 5.3: `<W>/spec.md`, `<W>/research/`, `<W>/review/`.
{{enterprise:Plan check: the review is saved as `<W>/evidence/review/plan-r<n>.md` (`<W>/review/`). Add to the prompt the `Spec: <sha256>` line that `wave check-spec` printed, and ask the solution architect to copy it into the review unchanged; a re-review round cites the new line after `wave check-spec` runs on the edited spec.}} Start, verify and close (and `init --fast`) refuse a technical spec changed since that version without a new dated Change log line.
Re-review (same solution architect, by agent ID — keeps its context):
```
SendMessage({ to: "<solution architect agent id>", message: `Round <n>. Diff: <W>/evidence/review/spec-delta-r<n>.diff (spec edited in place).
Check only that each earlier blocker is resolved and the diff adds none. Return the review for <W>/evidence/review/critic-<lens>-r<n>.md.` })
```
Closing check, after the last round (spec-phase.md "Plan review loop"):
```
SendMessage({ to: "<solution architect agent id>", message: `Closing check. Open blockers: <#n and one line each, with the plan line that settles it>. Diff: <W>/evidence/review/spec-delta-r<n>.diff.
Answer \`fixed\` or \`not fixed\` for each, nothing new. All fixed → Verdict: APPROVE. Return the review for <W>/evidence/review/critic-<lens>-r<n>.md.` })
```{{enterprise: Enterprise saves it as `plan-r<n>.md` with the current `Spec:` line.}}

## Implementation (step 3)

Run `wave mission SLUG Sn OWNER` after start. Use its subagent_type, description, optional name and prompt prefix unchanged. Append the following fields. Resolve all placeholders. A code map is required on indexed projects. Keep role and owner stable when fixing or replacing a worker.

```
Size: areas <n> · files <n>
Code map: <path:lines and planned edit per file>
Tasks: copy your tasks from <W>/plan/tasks.md, same IDs and text, into <W>/build/tasks/<Sn>-<owner>.md first; never split, merge or reword them. (Before 5.3: write <W>/tasks/<Sn>-<owner>.md, one line per edit from the code map: `- [ ] T<n> [AC-x] <path> — <edit>`.) Tick each when done, `skipped: <reason>` otherwise.
After each task: tick it, append one line under it (files · check · result) and rewrite your handoff with STATUS: IN PROGRESS, done, next, files and evidence so far. Work not in these files is lost when you are stopped.
Agreed something with a teammate: one line in your handoff at once, `Agreed with <name>: <exact text>`; messages are lost when the session closes.
Resumed: continue from your handoff and the first unticked task.
Test first: for each P0 AC with an automated verify, T1 adds the check and runs it failing. Bug fix: correct the test that should have caught it, add one only when none covers the behaviour (one per cause), and record `RED: BUG-<n> <cmd> → exit <n>`, then the same command green; the handoff records one line per P0 AC, `RED: AC-<n> <cmd> → exit <n>` (or `RED: AC-<n> n/a: <reason>`), before the passing run. `wave verify` reads these lines for P0 ACs; the QA engineer checks the bug-fix ones.
Read <W>/BRIEF.md and the technical spec's Contracts + your stage (<W>/plan/plan.md; <W>/spec.md before 5.3). Current assignment and shared constraints: <...>.
Deliver: <one verifiable outcome> · ACs: <ids, observable results and checks>.
UI if applicable: <approved refs, states, viewport and comparison instructions>. Phase A wave: `wave mission` prints the approved screens of the stage with a link per state, and for a screen nobody drew the places it follows with the whole prompt for building it (from-existing.md); keep steps, words and states, use the product's own controls, and list every departure you need in the handoff as `Differs: P-<id> · what · why` (prototype-use.md). You do not approve it.
Scoped tests: <commands>. Dependencies: <what must land before which check>.
Private ports: <ports>. Notes: <W>/work/scratch/<owner>/. Scripts and probes: .qa/<slug>/probes/<owner>/, never inside <W>. Inbox: <W>/build/inbox/<owner>.md.
Handoff: <W>/build/handoff/<owner>.md with status and evidence per AC.
(Before 5.3: <W>/scratch/, <W>/inbox/, <W>/handoff/. The BRIEF header lists this wave's paths.)
```

For foundation work, have the lead or one assigned engineer lock shared contracts and isolate shared entry points before parallel changes. Installs stay with the lead. Send independent calls together. If a pre-upgrade stage lacks wave.json, use its original software-engineer assignment with explicit stage, BRIEF and ownership.

## Stage check (step 4)

`wave stage-check SLUG Sn --env <env> --run "<command or URL, ports, account name, data>"` writes each mission to `W/work/scratch/check-<Sn>-r<n>/` (`W/scratch/`) and prints `{ "scriptPath", "args" }`.

1. Call `Workflow` with exactly that. Change nothing in `args`: the script chose the checkers, and the hook reads it.
2. When it has finished, `wave stage-check SLUG Sn --save <file>`: the output file the notification names, or a file with the returned JSON. It writes `W/evidence/review/code-<Sn>-r<n>.md` (and `security-…`), works out each verdict and says which check has no result. A finding of level P0 or P1 blocks unless the second look refuted it with a place in the code; read the refuted ones. The QA engineer writes its own files.
3. Several failed checks of one build are one repair round: one `wave retry` with all the IDs, separated by commas.

Without the `Workflow` tool send every entry of `args.jobs` as an ordinary Agent call (`subagent_type` = its `agentType`), and save each report yourself. Performance is measured, not reviewed: it stays outside the workflow.

## Verifier (step 4) — what the QA engineer's mission holds, when you write it by hand

```
Agent({ subagent_type: "qa-engineer", run_in_background: true,
  description: "Verify stage <Sn>",
  prompt: `Verify wave "<slug>" stage <Sn>. TREE CLEAN at <time>.
Diff: git diff <BASE> -- <stage paths> (BASE in <W>/STATUS.md; multi-repo wave: one `git -C <repo> diff <BASE>` per repo from `wave status`). ACs: <AC-ids>: what each says in <W>/task.md (and spec/spec.md scenarios), how each is checked in the Verification rows of <W>/plan/plan.md.
P0 flows to run on representative data (nothing mocked): <AC-id: flow in one line, data/account to use>.
Stage smoke: the stage's P0 test cases in .qa/<qa>/tests (qa.mjs select <qa> --stage <Sn>; register with qa.mjs start, run, qa.mjs collect); `wave verify` refuses the stage until they pass. A throwaway probe only for a P0 flow no case covers.
UI screens × viewports: <screen>-<w> → ref <W>/build/design/ref/<screen>-<w>.png · url <url> · real-data state in <W>/build/design/screens/<screen>.md.
Approved screens of the stage (Phase A wave): <P-ids>. Read each `Differs:` line of the handoffs: a departure without a line under `## Khác bản đã duyệt` of spec/spec.md is a gap for the lead to decide.
Builders' evidence: <W>/build/handoff/<names>.md and task lists <W>/build/tasks/<Sn>-*.md (a P0 AC with an automated verify and no `RED:` line in the handoff is a gap; so is an unticked task without `skipped: <reason>`). Ownership for routing gaps: <W>/BRIEF.md §2.
Keep working: <K-n rows of the technical spec this stage can affect>; write a row `K-n | MET | evidence` for each.
Build: Snapshot: <sig from wave snapshot>; copy this line into the audit file.
Ports: <ports>. Notes: <W>/work/scratch/verify-<Sn>/. Playwright and probe scripts: .qa/<slug>/probes/verify-<Sn>/, never inside <W>. Compare sheets: <W>/evidence/compare/<Sn>/. P0 evidence: <W>/evidence/checks/p0-<Sn>.md, minimum level E<n>. Write <W>/evidence/audit/<Sn>-r1.md.` })
```
Before 5.3 the verifier paths are flat: `<W>/spec.md`, repo-root `design/ref/` and `design/screens/`, `<W>/handoff/`, `<W>/tasks/`, `<W>/scratch/`, `<W>/compare/`, `<W>/evidence/`, `<W>/audit/`.
Ask the verifier for one standalone `Result: PASS` in the separate P0 evidence file only after observing success, with one `Level: E<n>` line and one `Data:` line.

Re-verify: `SendMessage({ to: "<verifier agent id>", message: "Gaps <ids> fixed (see the inbox _archive.md <times>). Re-verify those gaps, re-run every P0 flow of the stage and the compare sheets the fixes touched. Write …-r<n>.md." })`

## Testing (every wave: designed from the plan while the build runs) — see the acceptance-testing skill

Spawn templates for the `test-engineer` (one agent, jobs `design` and `run`) and, when a review of the cases is asked for, the `qa-engineer` (mission `cases`) live in `~/.claude/skills/acceptance-testing/process.md` (Roles) and its reference files. Wave-specific pointers to include in every test mission: the plan `W/plan/plan.md` (`W/spec.md` before 5.3; ACs, stage plan, Risks, Project rules), the behaviour spec `W/spec/spec.md` (each R-n and its scenarios), `W/task.md`, `ASKS.md`, STATUS keep-working list, BRIEF ports, `W/build/inbox/<owner>.md` (`W/inbox/`) for defects, run dir `.qa/<slug>/`.

## Fix or resume

Send the current agent ID (or actual teammate name) the gap IDs, audit path, evidence, ACs and scoped rerun. For a landed dependency, send what changed and the handoff pointer. Preserve the original mission. If the worker stopped, confirm no live copy, get the same mission prefix, append the implementation fields and tell the replacement to reconcile the actual diff and resume from the same handoff and the unticked tasks in its progress file. Only named replacements may use -fix or -2 as a name suffix. Keep the original Owner line. Respect policy.json fix_rounds. Record the actual replacement ID in STATUS.
