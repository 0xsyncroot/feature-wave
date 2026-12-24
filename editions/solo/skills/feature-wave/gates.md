# Gates — solo edition

> **Paths.** This file writes wave paths as in waves started before 5.3 (flat: `I/req.md`, `I/review/`). In a wave with a `LAYOUT` file holding 2 they map through layout.json; `wave paths SLUG` prints them: raw, discovery, decisions, intent, ref → `intent/`; req.md, storyboard.json, places/, prototype.html → `concept/`; review/ → `evidence/review/`. After Gate 2 the build adds `spec/spec.md` (each approved rule in build detail, spec-phase.md) and `plan/plan.md` (the technical spec.md of older waves). Script messages already print the layout-2 paths.

Edition: **solo**. One developer is requester, product owner and tech lead, working in the Claude app. **This file overrides other approval rules for Phase A waves.** No user checkpoints and no extra paperwork: the agent self-checks with independent reviewers, keeps going, and reports in the conversation. The build is autonomous as SKILL.md and autonomous.md describe.

## Paths and records

- `I` = `W` = `.wave/<slug>/` in the directory Claude was started in (a product parent without Git is fine; inside a Git repo add `.wave/` to `.git/info/exclude`, never to a tracked file).
- Files: `raw.md`, `needs.md` (only after clarify.md), `discovery.md` (web facts included), `decisions.md`, `intent.md`, `req.md`, `prototype.html`, `ref/`, `review/`. No GATES.md, no questions file, no gate messages on disk.
- Gate results are one line each in decisions.md: `G-1 · <time> · LEAD self-check · review/intent-r<n>.md PASS` and `G-2 · <time> · LEAD self-check · proto-check PASS, review/design-r<n>.md PASS, review/concept-r<n>.md PASS`. Resume reads the last lines of decisions.md (front.md "Resume").

## Flow

The user watches and interrupts when something is wrong; an interruption is feedback at the step that owns it: before Gate 1, the intent; after it, front.md "Feedback at Gate 2" (req.md, then storyboard, prototype and a review round). The approved intent does not change; a new goal becomes a follow-up request.

- **Gate 1 — self-check.** After A4 the `business-analyst` must return PASS (≤2 fix rounds). Write G-1, post one progress line in plain words (who has which problem, what they will see instead), continue.
- **Questions.** Research first (front.md A1–A3): never ask what the code, the help pages, the running product or an earlier decision answers. A question is allowed only for a `U-n` of the Unknown log whose five rungs show the search: the code paths or symbols searched, the web queries with what they found (cross-check the product's help pages and public docs), the screen opened, the past decisions read; `phase-a.mjs lint discovery` refuses an empty or unproven rung and `lint intent` a question without its U-n. A business or policy decision research cannot settle, and that changes what the user gets (who qualifies, amounts and limits, scope, who may act, data written, irreversible effects), is asked with AskUserQuestion, independent questions together and one that depends on an answer after it, recommended option first, answers recorded verbatim (front.md "Clarifications"). A reversible design choice (wording, layout, order, naming) stays a `LEAD assumption` with the recommended option. Why: in a blind replay of 3 requests (2026-12-21) the no-question rule guessed 4 of 8 owner-only decisions wrong, including one wrong feature; asking got 7 of 8 right.
- **Gate 2 — self-check.** Pass when proto-check passes and both A7 reviewers return PASS (≤3 rounds). Write G-2, post the concept summary in the conversation, then continue to the build without waiting:
  1. The sections "Vấn đề" and "Kết quả mong muốn" of intent.md, word for word.
  2. The user's answers (one line each), then decisions taken for the user: the `LEAD assumption`s a user would notice, at most 7, one line each with its consequence, in plain words without internal IDs; then the path to decisions.md for the rest.
  3. Links: prototype (artifact or file), req.md, main-path screenshots, open reviewer findings.
  Compile task.md with `Front: yes`, `STATUS: APPROVED (<time>, LEAD self-check: <I>/decisions.md G-2)` and the `Concept:` line of `phase-a.mjs stamp I`; map every req.md rule to a criterion (`AC-n ← R-n`) or a non-goal. Destructive work needs the user's own words instead: `STATUS: APPROVED (<time>, USER: "<reply>")`.
- **Stop instead** when the user asked to review first or to stop at a step, an open blocker after the round limit that only the user can settle (a business rule, the scope; every other finding is fixed and logged, not a stop), or the request is ambiguous between two different products or users.

## Reporting

Only in the conversation: the app's task list for steps, short progress lines, the concept summary and the hand-off, with clickable file paths or links. No status page and no extra report files. The running app and the prototype are shown where Claude Code shows them: the preview or browser pane, or a link.

## Design tooling

- The prototype is drawn with Claude Design when the account has it: [prototype-canvas.md](prototype-canvas.md). One private canvas per wave; its creation needs no question. Without it, or when the page copies the interface or brand of an organisation the user does not work for, `proto-draft.mjs` and the project's own controls.
- Load the `frontend-design` skill when an element has no matching control in the pack or design system.
- Publish the prototype as a private Artifact through the artifacts server (read its `guide` first) and republish the same artifact after fixes. When the artifacts tools are not available, or the page reproduces a real organisation's product UI or branding, keep the local file, open it in the browser pane if possible, and tell the user they can ask to publish it.

## After Gate 2

- Autonomous build. No plan gate: an independent `solution-architect` reviews the plan when it has a shared contract, a data model or migration, a destructive step, a written rule marked CHANGED or more than one owner (SKILL.md "Routes"; `wave start` refuses without its APPROVE). Test cases are designed from the plan while the build runs, in every wave; `wave verify` needs them reviewed and the stage's P0 cases passing.
- Every wave: a `business-analyst` (mission `fidelity`) checks that spec.md and plan.md say what task.md and the approved req.md say, nothing more; start, verify and close refuse without a current PASS (spec-phase.md "Intent check").
- Look it up and decide before asking (autonomous.md "Settle it yourself"). Ask again only for destructive or irreversible actions (show action, risk, rollback), missing permission, money, a scope change, a business rule the sources do not settle, or a stage held a second time at the repair limit. Such a question goes out as an AskUserQuestion card; the rest of the wave goes on meanwhile.
- No commit, push, publish or deploy unless the user asked. Offer the commit when the wave is closed (side-by-side.md "Commit").

## Hand-off

Demo on the real program, checks actually run, the test report (`.qa/<slug>/report.html`) and its map `testcases.md`, evidence paths, residual risks, lessons drawn by the retro (ledger.md "Retro").
- UAT invitation in the chat, after `wave close`, at most 15 lines (ledger.md "UAT after close"): build ID, how to open it, where the account is (never a secret), 3–5 scenarios in plain words, limits, how to answer ("Đạt" / "Chưa đạt: …" / "Không thử được: …"). Nobody waits for it.
- Record only the user's own reply, verbatim: `wave accept SLUG all --quote` or `wave return SLUG Sn --quote` (reopens the same wave). Silence is not acceptance.
