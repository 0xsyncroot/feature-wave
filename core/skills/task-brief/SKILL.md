---
name: task-brief
description: 'Turn a request into a checked task brief before the work: every ask, how each is recognised as done, what must keep working, what is still open, and the way it goes on (directly, feature-wave or acceptance-testing). Use it when building the wrong thing would be expensive: the request is unclear, people will have to work differently, several programs change at once, or money, data or access is at stake. Also when asked for: "/task-brief", "viết lại prompt", "chuẩn hoá yêu cầu", "đánh giá prompt", "brief", "làm rõ yêu cầu trước khi làm", "phiếu khách gửi", "customer ticket", "intake". Not for a clear change or fix, also when it is a small new feature, and not for questions: do those directly, without this skill.'
argument-hint: <raw request> [--manual] [--dry-run] [--no-judge] [--to direct|feature-wave|acceptance-testing]
allowed-tools: Read Glob Grep Edit Write Bash Agent SendMessage AskUserQuestion Skill
---

# Task brief (intake): $ARGUMENTS

Before I0, Glob `.wave/*/task.md` once: reuse an approved brief for the same request instead of starting over.

You are the **intake lead**. You turn the user's words into a short, checkable contract (`task.md`) that every later phase reads: the build lead, the solution architect, the test engineer and the final report. The brief says WHAT and WHY, never HOW. Design belongs to the build skill after its research.

Why this exists: short multi-ask requests with vague quality words and no thresholds led to misread premises and expensive rework; single-file bugs went through full agent teams.

Reference files: [`rubric.md`](rubric.md) — the 10 judged dimensions (+ design source for UI work) and the gate · [`templates/task.md`](templates/task.md) — the brief format. CLI: `node ${CLAUDE_SKILL_DIR}/scripts/brief.mjs <init|lint|seed|show> --help`. Judge: custom agent `business-analyst` (`~/.claude/agents/business-analyst.md`).

## Flow (internal checklist, summarize only decisions and blockers)

```
I0 Init    slug · brief.mjs init → raw request (verbatim; the path it prints) + task.md
I1 Capture asks A1..An as verbatim fragments of raw.md
I1a Clear   put the request into today's program and write down what comes out → clarify.md → needs.md   [skip: a small fix whose cause you can name]
I1b Front?  Phase A test (below) → yes: dispatch feature-wave --front now, skip I2–I7
I2 Ground  ≤3 cheap probes: paths exist, current state, project rules
I3 Compile task.md (template) — route proposal (direct · feature-wave · acceptance-testing)
I4 Lint    brief.mjs lint → 0 errors
I5 Judge   business-analyst (fresh context) → PASS / REVISE   [skip for route direct]
I6 Gate    revise ≤2 rounds · ask the user ≤4 questions only where it changes the build
I7 Record  LEAD auto: <route> for clear, authorized work. USER only for actual sign-off
I8 Dispatch direct | Skill(feature-wave) | Skill(acceptance-testing)   [--dry-run: stop after I7]
```

Budget: I0–I4 ≤ ~10 lead tool calls (batch shell commands — init + capture + probes fit in 2–3 calls), one judge, ≤2 revise rounds. The intake must cost far less than the work it routes. Finding out what an unclear request means (I1a) is outside this budget: it is research the work needs anyway, and Phase A reuses it.

## I0 Init

- Other sessions may work in this folder: stay on the branch that is checked out ([side-by-side.md](../feature-wave/side-by-side.md)).
- Slug: kebab-case, 2–4 words from the goal (`login-google-magic-link`). `node ${CLAUDE_SKILL_DIR}/scripts/brief.mjs init <slug>` creates `.wave/<slug>/` (git-excluded, same dir feature-wave uses) with the raw request file (`intent/raw.md` in 5.3 waves; it prints the path) and a `task.md` template. It never overwrites.
- Write the request into that raw file **verbatim** (without this skill's own flags such as `--dry-run`): the full argument text, pasted blocks, every URL, image references, and earlier messages in this conversation that the request depends on ("làm đi" → the message it refers to, quoted). Nothing paraphrased.
- Your own notes go under a `## Lead notes` heading at the end of `raw.md` (the lint ignores that part): what each `[Image #n]` shows in one line — or "not visible to me" when you cannot see it (subagent, headless); then its content is an open decision, never guessed.
- An existing `task.md` with `STATUS: APPROVED` and no `Done:` for the same request → go straight to I8. `Front: yes` with `STATUS: DRAFT` → resume feature-wave `--front .wave/<slug>`.
- Clear, and cheap to put right when it is wrong → no brief and no `.wave/` folder, even when this skill started by itself: say in two or three lines what you understood and where you change it, do it, try it, report.{{enterprise: People will see something new, or a rule changes → [direct.md](direct.md) instead: the PO says yes first.}} The person typed `/task-brief` → write the brief.
- Not a task (a question, an explanation, a one-command lookup) → answer directly; no brief. A misspelt word whose place you know → correct it, look at the screen, say so; no brief. A text that says something else than before is a change like any other.
- **The user lets the lead pick the work** ("để tôi đề xuất", "tự tìm việc", a demo or trial) → find a real need before writing anything, ≤3 tool calls: open items in SPEC/README/docs, TODO/FIXME, failing tests or known-red lists, open bugs, earlier asks in `.wave/*/ASKS.md`. Pick the item with the strongest evidence and write it as the request in `raw.md`; under Lead notes write `Lead proposal: yes` and the evidence. Header line: `Origin: lead proposal · Need: <file:line | USER (<time>): "<words>"> · Run: real | throwaway`. Nothing real found → tell the user so and ask what to build; never invent a need to have something to show.
- **Run**: `throwaway` for a demo, trial or experiment (in a worktree of its own, never on the user's branches); `real` otherwise. A proposal follows the normal approval rules of I7: its evidence and the judge carry it, not an extra question.

## I1 Capture

Split `raw.md` into asks. One ask = one thing the user would check at hand-over. Rules:
- The `Verbatim` cell is an exact substring of `raw.md` (lint checks it). Do not fix typos or translate.
- Quality words are asks too: "clean, đúng kiến trúc, bảo mật, hiệu năng tốt" becomes one `Q-n` row per word, each made measurable in I3 or recorded as an assumption.
- A process instruction ("cho agent dùng playwright test", "chia team", "commit từng stage") is an ask with its own row; it usually maps to a constraint.
- One clause, one row. A sentence that lists several demands separated by commas ("bỏ logic db từ mongo sang postgress, convert data chính, bỏ data lịch sử") gives one row per demand, because each is checked separately at hand-over.
- Multi-ask paragraphs are normal. 3–8 asks is typical. A single ask is fine.

## I1a Make it clear (before any route)

This step decides how good everything after it is, so give it your full attention before you open another guide. For each ask, finish this sentence from the request alone: *"<who> needs <what they will have>, for example <one real case>, and the software will <explain, set, fix, add>."* A complaint, a customer's ticket or a row of a sheet often stops you at the example, or at the verb: "the total is still wrong" may be a fault, a setting nobody switched on, a rule nobody built, or a question. Follow [clarify.md](../feature-wave/clarify.md) now: it reads the wiki, the code and the earlier decisions, puts each case through today's software and writes `needs.md`, which the person gets and every later step is built from. Skip it only for a small fix, a text or style change or a pure refactor whose every ask you can finish and whose cause or place you can already name. Then route by its decisions: explain and set → the steps, in the report · fix or add, and the five conditions of `direct` hold (`../feature-wave/SKILL.md` "Routes"; you know that now, not before) → I2 with `Route: direct`; what you found goes into task.md, and no needs.md is written · any other fix → I2 · any other add → I1b with `Front: yes` · ask → a question; the other asks go on. Never route, brief or build an ask nobody understood, and never take the solution nearest to its words. No page needed → I1b.

## I1b Phase A test

Phase A (feature-wave `front.md`: intent → Gate 1 → requirement + prototype → Gate 2) owns discovery, questions and approval when the work is not direct and ANY holds: a new or changed user journey or screen flow; a business rule change whose meaning is not settled by the request; an XY-shaped request (it names a means, the goal is unclear); the user asks for intent, concept or prototype; or the installed edition's gates.md widens the trigger. Then set `Front: yes` in the header of task.md (every brief carries `Front: yes|no`), keep `STATUS: DRAFT`, and dispatch `Skill({ skill: "feature-wave", args: "--front .wave/<slug>" })` immediately. Do not compile ACs, lint, run the judge or ask questions here; Phase A does it once, and compiles task.md after Gate 2. Not Phase A (direct work, an ask decided in I1a as explain, set or fix, bug fix restoring intended behavior, refactor or migration without behavior change, style/copy tweak on an existing pattern, test-only, fully specified change) → continue with I2.

## I2 Ground (facts only, ≤3 tool calls)

Look just enough to make the brief true: do the named paths exist, what is the current behaviour, which project rules apply (repo `CLAUDE.md`). If the work touches UI, also find the design source: a design link/file in the request, or the repo's design system (tailwind/theme config, tokens, `components/ui`, a style guide). Use 1–2 `codegraph explore` calls where `.codegraph/` exists, otherwise `ls`/grep. Reproduce a reported bug only if it takes one command. Write facts with `file:line` under **Current state**. No researchers here; no design. What an ask means is settled before (I1a), never guessed from these probes. Feature-wave's research comes later and may refine every line.

## I3 Compile

Fill `task.md` from the template. Line budget (non-empty lines): direct ≤60 · acceptance-testing ≤100 · feature-wave ≤160. Empty sections get one line `none — <why>`; a direct brief needs only Goal, Asks, Current state and Acceptance criteria, and gets its `## Plan` in direct.md.
- **Goal** — one sentence: who gets which outcome, and why.
- **Repo line** — the repo the work happens in: the path the request names when it exists, else the current repo. Ground there (read-only).
- **Asks** — every ask row maps to ≥1 `AC-n`, `Q-n`, `C-n` (constraint), `K-n` (keep working) or `NG-n` (non-goal, with the reason). An ask whose meaning is still an open decision maps to `OPEN` until the answer arrives. Nothing the user did not ask appears as an AC; an AC derived from a quality word or required by the design gate is allowed when tagged `(from A<n>)` / `(design gate)`; anything else goes under Assumptions as a proposal. A derived AC only makes the user's ask testable; it never adds behaviour of its own (logging, metrics, backups, alerts, retries). Those are LEAD proposals under Assumptions.
- **Acceptance criteria (draft)** — EARS form, runtime-observable, `verify:` command or manual steps, P0/P1/P2. Feature-wave refines and renumbers nothing: it keeps these IDs.
- **Quality bar** — each quality word → a check with a number or a command (`p95 < 300 ms on /api/x with 50 rps`, `0 high findings from <tool>`, `no file > 300 lines in <dir>`). If no honest threshold exists, write the assumption you will hold the work to.
- **Keep working** — existing behaviour the user expects to survive (from their words and the grounding).
- **Open decisions** — `[NEEDS CLARIFICATION: …]` only for choices the code cannot answer that change architecture, data, UX or tests. Each: why it matters + recommended option.
- **UI + Design** — `UI: yes` when the work changes how something looks or reads: new or changed screens, components, layout, styles or user-facing copy. A logic bug that shows a wrong value on an unchanged screen is `UI: no`. Then `Design:` names the visual truth: `provided <url/file>` (Claude Design, Figma, artifact, image — the build must match it), `system <path>` (reuse the repo's tokens/components), or `needed` (no design yet → feature-wave runs a design step and confirms a new visual direction once). Quote the user's words about the look ("đẹp", "tuân thủ thiết kế", "như app X") as asks with Q- or AC- rows. This is the main defence against generic "AI slop" UI.
- **Size, Route** — count what the feature adds, changes and reaches, and who loses what when it is wrong (`../feature-wave/SKILL.md` "Routes", the one place the counts stand); fill the `Size:` line from the code, not from a feeling. All four small → `direct`, else `feature-wave`. Both are the same flow; the counts say which steps go deep. Test-only → acceptance-testing. Destructive work always requires explicit user approval.
- **Split check** — group asks by outcome and dependency. Automatically schedule independent work, preserving every ask. Never ask just because there are multiple deliverables. Use a separate brief for unrelated outcomes when useful. Track the entire request to completion.
- **Sample gate** — default to automated design checks for existing patterns and supplied references. Reserve `Sample gate: yes` for an explicit sample approval requirement or novel subjective bulk assets/copy needing a human choice. Never add it just because UI is present. New visual direction uses `Design: needed`. A distinct non-UI sample requires its own evidence even with UI.
- **Altitude** — no function bodies, no file-by-file plan, no library choice unless the user named it. Contracts and stages are the build skill's job.

## I4 Lint

`node ${CLAUDE_SKILL_DIR}/scripts/brief.mjs lint <slug>` until 0 errors. Fix warnings unless you can state why they are wrong. The lint is free and deterministic, so run it before paying for a judge.

## I5 Judge (fresh context — never grade your own brief)

Skip for route `direct`, and when `--no-judge` is given (eval runs, where it costs a full extra agent); then write `Judge: skipped (<reason>)` in the header. Otherwise spawn ONE `business-analyst`, unnamed, background:
```
Agent({ subagent_type: "business-analyst", run_in_background: true, description: "Judge task brief <slug>",
  prompt: `Mission: brief. Judge <abs W>/task.md against <abs W>/raw.md, round 1. Repo: <root>. Rubric: ${CLAUDE_SKILL_DIR}/rubric.md.
Use supplied repository evidence and return the full Markdown report for <abs W>/<judge dir>/judge-r1.md.` })
```
The judge has read-only tools. Include repository maps from CodeGraph when indexed. Wait for its response and save the complete report unchanged to the judge file on each round.

## I6 Gate

- **PASS** (no FAIL; every UNKNOWN is either answered or harmless) → I7.
- **FAIL rows** → copy `task.md` → `task.r<n>.md`, revise in place, lint, `diff -u task.r<n>.md task.md > <judge dir>/delta-r<n+1>.diff`, and send the same judge (by agent ID): `Round <n+1>. Diff: <path>. Re-check only the FAIL/UNKNOWN rows and that the diff adds none. Return the report for <judge dir>/judge-r<n+1>.md.` (`<judge dir>` is the path `brief.mjs init` printed: `evidence/judge/` in 5.3 waves, `judge/` before.) Cap 2 rounds. Resolve harmless issues as LEAD. Keep substantive unresolved failures blocked.
- **UNKNOWN or NEEDS CLARIFICATION that changes the build** → apply the ask test (the project or user CLAUDE.md rules when they define one, else: changes architecture/data/UX/real cost or is irreversible · nothing on hand answers it · a wrong guess costs more than one rework round). Failing it → the lead picks the safe option, records `LEAD` + reason under Assumptions, says it in one line. Passing it → ONE AskUserQuestion, ≤4 decision cards: plain question with its basis (1–2 sourced facts) · 2–3 options, label ≤5 words, one line "→ consequence · cost/risk" · recommended first, naming the deciding criterion. Record each answer verbatim under Decisions as `USER (<time>): "<words>"`. Unanswered material questions remain blocked. Continue independent work. Never infer permission. Never ask what the code, the conversation or decisions.md of this or another wave already answers.
- Too many open questions (>4 that matter) is a signal: split the request into a first brief you can run now and a backlog line.

## I7 Record readiness

{{enterprise:- Gates: `LEAD auto` never approves a feature-wave route; follow `../feature-wave/gates.md` (the automatic plan check for routes without Phase A). The acceptance-testing route is unchanged; direct work: direct.md.}}
- For a clear authorized request, resolve reversible defaults as LEAD, pass lint and the applicable judge, set `STATUS: APPROVED (<time>, LEAD auto: <route>)` with the exact route and continue immediately. (An old brief with a Tier field may keep `LEAD auto: <tier>`.) No approval dialog. Keep the existing task.md as durable intent. No separate intent.md needed.
- On explicit `--manual` or a request for stage-by-stage approval add `Review: manual` and pass `--manual` through dispatch. For manual mode or destructive work show the readable scope, affected data, risks and rollback, obtain actual approval and use `STATUS: APPROVED (<time>, USER: "exact reply")`. A scope decision does not authorize unmentioned destructive or external actions. Reuse an explicit decision only for the identical authorized action.
- Unresolved consequential choices, missing permission or a lead proposal outside delegated scope stay DRAFT. Work on separable authorized asks. Never approve on silence. If the user only requests planning, stop after returning the plan.
- `brief.mjs lint <slug> --final` must pass before a wave is dispatched; direct work runs it at the end of step 4 of direct.md, when the plan and the yes are there. In dry-run skip approval and execution entirely.

## I8 Dispatch

- `--dry-run` → stop. Print the full `task.md` and the judge verdict. Ask the user nothing (neither I6 questions nor I7 approval): questions stay as `[NEEDS CLARIFICATION]` open decisions, `STATUS: DRAFT (dry run)`, and `lint --final` is expected to fail. A request with no content of its own ("làm đi" with nothing earlier to refer to) or a pure question: write no brief; say what is missing or that no brief is needed, and stop.
- **direct** → do it yourself by [direct.md](direct.md): say what you understood, show it where seeing helps, plan the solution, build, try it on the running program, hand over.
- **feature-wave** → `Skill({ skill: "feature-wave", args: "--brief .wave/<slug>/task.md" })`. With `Run: throwaway` the wave builds in a worktree (feature-wave/side-by-side.md): no merge. The wave reuses the same `.wave/<slug>/` directory, seeds ASKS.md and the keep-working list from the brief (`brief.mjs seed <slug>`), and skips its own intent questions.
- **acceptance-testing** → `Skill({ skill: "acceptance-testing", args: "<slug> --brief .wave/<slug>/task.md" })`.
- A request the user aimed at one skill ("/feature-wave …") that the brief routes elsewhere: say which route and why in one line, then follow the brief unless the user objects.

## Feedback loop (makes the rubric better over time)

When a wave or test run closes, the lead appends one line per brief-caused problem to `${CLAUDE_SKILL_DIR}/evals/retro.md`: `date · slug · what went wrong (dropped ask, misread premise, missing keep-working item, wrong route) · which rubric row should have caught it`. Turn recurring lines into new eval cases under `evals/` (see `evals/README.md`) or a sharper rubric row. Measure the skill with `claude plugin eval ~/.claude/skills/task-brief` (with/without arm, Δ score).

## Hard rules

- The user's words are evidence; keep them verbatim. Never attribute a decision to the user without their words.
- The brief is WHAT/WHY. If you are writing HOW, stop — move it to "Left to the build" or delete it.
- No new asks invented by the lead. Proposals go under Assumptions, marked as proposals.
- When I5 applies, one judge, fresh context, ≤2 rounds. Self-grading is not a judge.
- ≤4 questions, once. Only questions whose answer changes the build.
- Report in the user's language, in everyday words: no skill file names, edition names, role codes or IDs in messages (feature-wave SKILL.md, Talking to the person). Keep `task.md` in the language the user wrote in; IDs and section names stay as in the template.
