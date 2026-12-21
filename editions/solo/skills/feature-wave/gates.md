# Gates — solo edition

Edition: **solo**. One developer is requester, product owner and tech lead, working in the Claude app. **This file overrides other approval rules for Phase A waves.** No user checkpoints and no extra paperwork: the agent self-checks with independent reviewers, keeps going, and reports in the conversation. The build is autonomous as SKILL.md and autonomous.md describe.

## Paths and records

- `I` = `W` = `.wave/<slug>/` in the directory Claude was started in (a product parent without Git is fine; inside a Git repo add `.wave/` to `.git/info/exclude`, never to a tracked file).
- Files: `raw.md`, `discovery.md` (web facts included), `decisions.md`, `intent.md`, `req.md`, `prototype.html`, `ref/`, `review/`. No GATES.md, no questions file, no gate messages on disk.
- Gate results are one line each in decisions.md: `G-1 · <time> · LEAD self-check · review/intent-r<n>.md PASS` and `G-2 · <time> · LEAD self-check · proto-check PASS, review/design-r<n>.md PASS, review/concept-r<n>.md PASS`. Resume reads the last lines of decisions.md (front.md "Resume").

## Flow

The user watches and interrupts when something is wrong; an interruption is feedback at the step that owns it (business → A4, interaction/layout → A6).

- **Gate 1 — self-check.** After A4 the `intent-reviewer` must return PASS (≤2 fix rounds). Write G-1, post one progress line (X, chosen Y, entry → result), continue.
- **Questions.** Research first (front.md A1–A3). A business or policy question research cannot settle becomes a `LEAD assumption` with the recommended option. Ask (AskUserQuestion, ≤4, one round) only when no option is safe to build: the wrong choice would be destructive or costly to undo.
- **Gate 2 — self-check.** Pass when proto-check passes and both A7 reviewers return PASS (≤3 rounds). Write G-2, post the concept summary in the conversation, then continue to the build without waiting:
  1. Intent in 5 lines.
  2. Decisions taken for the user: the business `LEAD assumption`s only (what a user would notice), at most 7, one line each with its consequence, in plain words without internal IDs; then the path to decisions.md for the rest.
  3. Links: prototype (artifact or file), req.md, main-path screenshots, open reviewer findings.
  Compile task.md with `Front: yes` and `STATUS: APPROVED (<time>, LEAD self-check: <I>/decisions.md G-2)`.
- **Stop instead** when the user asked to review first or to stop at a step, a reviewer still reports an open blocker after its round limit (open majors and minors are fixed and logged, not a stop), or the request is ambiguous between two different products or users.

## Reporting

Only in the conversation: the app's task list for steps, short progress lines, the concept summary and the hand-off, with clickable file paths or links. No dashboard, no local web server, no status page, no extra report files.

## Design tooling

- Load the `frontend-design` skill when an element has no matching control in the pack or design system.
- Publish the prototype as a private Artifact through the artifacts server (read its `guide` first) and republish the same artifact after fixes. When the artifacts tools are not available, or the page reproduces a real organisation's product UI or branding, keep the local file, open it in the browser pane if possible, and tell the user they can ask to publish it.

## After Gate 2

- Autonomous build. No plan gate: an independent `wave-critic` reviews spec and plan where the SKILL.md tier table calls for one.
- Ask again only for destructive or irreversible actions (show action, risk, rollback), missing permission, a scope change, or a blocker after the repair budget.
- No commit, push, publish or deploy unless the user asked.

## Hand-off

Demo on the real program, checks actually run, evidence paths, residual risks, lessons routed per front.md.
- UAT invitation in the chat, after `wave close`, at most 15 lines (ledger.md "UAT after close"): build ID, how to open it, where the account is (never a secret), 3–5 scenarios in plain words, limits, how to answer ("Đạt" / "Chưa đạt: …" / "Không thử được: …"). Nobody waits for it.
- Record only the user's own reply, verbatim: `wave accept SLUG all --quote` or `wave return SLUG Sn --quote` (reopens the same wave). Silence is not acceptance.
