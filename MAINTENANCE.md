# Maintenance

Feature Wave depends on Claude Code features that change often: subagent frontmatter, Agent Teams, dynamic workflows, hooks and permission rules. This file says when to check the package again, and how.

## Triggers

| Trigger | Where it shows | What to do |
| --- | --- | --- |
| Claude Code is one minor version, or 25 or more releases, past the checked version (`policy.json` → `maintenance.claude_code_checked`) | `wave init` and `wave resume` print one `NOTE:` line. `npx feature-wave check` shows a WARN row. | Update the package first (`npx feature-wave@latest`). If it is already the latest, run the maintenance pass below. |
| A quality miss: the user finds a defect the wave passed | `wave miss` records it. The close report lists it under Quality and Lessons. | Add a privacy-safe case to `base/skills/feature-wave/evals/quality-misses.md`, and a brief case to `base/skills/task-brief/evals/retro.md` when the brief caused it. Change a rule only if it reproduces on two products. |
| A human intervention that the flow should have avoided | The close report's Autonomy section counts user decisions and blocked events. | Find the step that stopped. Add a rule or a test only when the same stop happened before. |
| A new default model | Release notes. | Run the task-brief behavioral evals (below). |
| A failing check before publish | `npm pack` runs `prepack`: build, lint of both editions, CLI tests, installer tests. | Do not publish. Fix the cause. |
| A GitHub issue | https://github.com/0xsyncroot/sdlc-native-wave/issues | Reproduce it first, then fix. |

## The maintenance pass

1. Read the Claude Code changelog from the checked version to the current one. List changes to subagents, Agent Teams, workflows, skills, hooks and permissions.
2. Check each agent in `base/agents/` and `core/agents/` against the current subagent docs:
   - Every field is still valid. Unknown fields are ignored without an error, so a typo fails silently.
   - Reviewers keep a `tools` allowlist with no write tools.
   - Writers and test roles have no `disallowedTools`: they keep what Claude Code gives a subagent. The QA Engineer denies `Edit` and `NotebookEdit` only; the researcher is Claude Code's own `general-purpose` and has no file here.
   - No role has `maxTurns`, and no mission names a model: the lead stops a run that lost its way (autonomous.md "The lead steers").
   - Compare every row of "Limits this package sets" with the current docs. A row whose reason is gone goes.
3. Check `team-protocol.md` and `autonomous.md` against the Agent Teams and workflow docs: how each is enabled, its limits, and its fallback.
4. Run `npm pack --dry-run`. Its `prepack` step builds both editions, lints them, and runs the CLI tests and the installer tests. On a Windows machine, run both suites natively too: copy the repo to a Windows folder (not a `\\wsl$` share), put Git Bash first on PATH, then run `npm install`, `npm run build` and `npm test`. Two 5.0 defects showed up only there.
5. Run the task-brief behavioral evals with a cost cap. The cases are real prompts, so they are kept outside this repository; copy them to `~/.claude/skills/task-brief/evals/` first:
   `claude plugin eval ~/.claude/skills/task-brief --allow-tools Bash Write Edit --no-publish --runs 1 --max-cost-usd 5`.
   Keep a rule only while the with-skill arm beats the without-skill arm.
6. Set `maintenance.claude_code_checked` and `maintenance.checked_on` in `base/skills/feature-wave/policy.json`. Bump the version in `package.json`, then publish. Afterwards look at `npm view feature-wave dist-tags`: after versions were unpublished on 2026-12-23, `latest` pointed to 5.1.1 although 6.5.0 was there, and `npx feature-wave` follows that tag.

## Claude Code features this package depends on

| Feature | Used by | Risk if it changes |
| --- | --- | --- |
| Subagent frontmatter (`tools`, `disallowedTools`, `autoCompactWindow`, `effort`, `model`, `hooks`) | `base/agents/*.md`, `core/agents/*.md` | An unknown field is ignored silently, so a tool limit can be lost without an error. |
| Agent Teams (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`, interactive only; `CLAUDE_CODE_ENTRYPOINT` starting with `sdk` is print mode) | `wave mission` for two or more builders, `team-protocol.md` | Named spawns change meaning; the fallback is ordinary subagents. |
| Dynamic workflows (`Workflow` tool: `scriptPath`, `args`, `agentType` with `schema`; the run file with `result`) | `workflows/stage-check.js`, `wave stage-check`, `wave route --workflows-available` | Availability depends on plan and settings; the fallback sends the same missions as ordinary Agent calls. |
| `SendMessage`, `ListAgents`, task notifications | `team-protocol.md` | The roster check falls back to STATUS and handoff notes. |
| Messages between sessions of one person (2.1.224 on macOS, Linux and WSL, 2.1.234 on Windows) | `side-by-side.md` | Sessions in one folder still see each other through `wave list --open` and `git status`. |
| `EnterWorktree` with `path`, `ExitWorktree` with `keep` | `side-by-side.md` | A wave that wants a worktree works in it with `cd` instead. |
| Skill frontmatter (`allowed-tools`, `disallowed-tools`, `argument-hint`) | The three `SKILL.md` files | Tool approval prompts can come back. |
| `hooks` in skill and subagent frontmatter, `session_id` in their input | `scripts/wave-guard.sh`, called by `feature-wave`, `acceptance-testing` and the 7 agents that write files (it also notes who wrote a file, for `src/wave/touch.ts`); `wave.mjs guard` on `Agent`, `SendMessage` and `Workflow` in `feature-wave` (hints only) | The guard goes silent, and close asks about more files. `wave verify` still refuses the same files and a skipped test task. |
| `general-purpose` starts with CLAUDE.md, MCP tools and skills | `ask-sources.md` | Answers no longer follow the project's own rules for its wiki. |
| `claude --version` output | The maintenance notice | The notice stays silent. |

## Lessons from 5.0 → 5.1

- **The tests ran against a copy that was not shipped.** `base/` and `core/` both held `scripts/wave`. The build shipped the core copy, but the tests ran the base copy. Fix: one source per file (the build now fails on a base/core duplicate), and the tests run the built payload.
- **The enterprise edition could not start a build.** `wave init` raised `NameError` whenever Gate 3 had passed. No test exercised the enterprise CLI. Fix: an enterprise Gate 3 test.
- **The test suite still called a hook that 5.0 had removed.** 7 of 22 CLI tests failed, and nothing ran them before publish. Fix: `prepack` now runs every test.
- **`wave init` failed on native Windows.** Python's CreateProcess looks in System32 before PATH, so a bare `bash` started WSL's bash, and Git Bash dropped the backslashes in `C:\...` arguments. Output piped on Windows also used cp1252. Fix: the CLI resolves Git Bash itself, passes `C:/...` paths and always prints UTF-8. Found only by running the tests natively on Windows.
- **`brief.py` wrote cp1252 on Windows (5.1.0).** Nine reads and six writes had no encoding, so `raw.md` got a cp1252 dash that Claude Code's Write tool refused, and `lint` crashed on Vietnamese text. `PYTHONUTF8=1` does not help under `-I`. Fix: every text read and write names UTF-8, and `test_scripts_use_utf8` fails the build on any new one that does not. Found by a user on a second Windows machine.
- **A passing mock was taken as proof.** In the Codex 4.x runs, a P0 report that said "synthetic mock, no product handler invoked" was recorded as verified. Fix: evidence levels, checked by `wave verify`.

## Lessons from 5.1 → 5.1.2

- **Same model, same request, different entry point.** One run put first-time payroll setup at "Getting started" in Help; two later runs put it at the nearest feature in the repo they ran in. Causes: the pack was read last (rung 5) and agents stopped at the code; the attach point was derived from the nearest feature, not from the person and the moment; the pack lessons that mattered cited only agent notes. Fix: the pack is rung 0, discovery lists the person, the moment and the attach candidates, and `phase-a.py lint` checks them before any reviewer round. The pack must cite primary sources or say `unverified` (`phase-a.py lint pack`).
- **A rule a reviewer must remember is a rule that drifts.** Spec Kit's `analyze`, task lists and test-first existed only as prose. Fix: `wave check-spec` (runs before init too, so the enterprise plan is checked before Gate 3), and `wave verify` reads `W/tasks/` and the `RED:` lines.
- **Hand-written prototypes vary run to run.** Fix: `proto-gen` builds them from `storyboard.json`; the entry must match intent.md.
- **One rule, three wordings.** The critic staffing and the review folder (`review/` vs `reviews/`) differed between files. Fix: the SKILL.md tier table is the one source; editions add only their difference.
- **A pattern file nobody runs is a wish list.** The first UX file for a product was prose for reviewers, and it was written by an agent, so its sources could be made up too. Fix (5.1.3): each UX pattern has a Check cell that proto-check `--ux` runs in every prototype state, or `review:` for a person, who must answer it (`phase-a.py lint concept`); and each sourced pattern carries a verbatim «quote» that `phase-a.py lint pack --verify` finds on the help page or in the cited lines of code. `lint concept` also regenerates the prototype and fails on a hand edit.
- **Docs drift unless they are part of the change.** 5.1.2 added gates but the README pictures still showed the old flow. Rule: every change to a stage updates README text and the diagrams (`node tools/skill_page.cjs` for `docs/images/skill-page/*.svg`, and `README.md`, `SOLO.md` and `REFERENCE.md`) in the same commit, and the diagrams are rendered and looked at before commit. A diagram never describes a script gap as a feature: fix the script or list the gap under Known limits.
- **A gate is a person's decision, nothing else.** 5.1.2 called the critic's plan check "Gate 3" and drew a tech lead and reviewers as gates, which made the enterprise flow look like five approvals. The model is two: the PO at Gate 1 (intent) and Gate 2 (concept and prototype). Everything after is automatic and done by agents (plan check, destructive-step review, code review, audit); solo has no gate at all. `wave` still reads an old `Gate 3` row in GATES.md.
- **Security and performance were judgment only.** Until 5.1.3, `security-engineer` ran "for sensitive boundaries" when the lead remembered. Now `wave check-spec` uses file names (auth, session, token, permission, payment, upload, migration, `.sql`, `.env`; for M/L also queries, jobs, imports, or a time or volume limit in a criterion) to require a `security:` or `performance:` line under `## Risks`, and `wave verify` then needs `review/security-<stage>.md` PASS or `evidence/perf-<stage>.md` with Budget, Measured and Result. The patterns are a trigger, not a judgment: false positives are answered with `security: none — <reason>`.
- **Simple diagrams beat complete ones.** In 5.1.3 the diagrams were redrawn with icons, code fonts, split gate cells and two detail lines per card; readers found them hard to follow and asked for the old style back. Rule: the overviews are swimlanes (columns: agent, script check, AI reviewer, product owner; rows: stages; right arrow = hand the file to the checks, dashed arrow back = failed, down arrow = all passed), because a list of stages did not show who acts or what happens on a failure. `tools/flow_diagrams.py` draws few cards, a plain title and the tool name small, one pale colour per kind (agent step, file, script check, agent review, person); details go in the text below the picture. Stages that differ by edition get a `-solo` variant; the README is the enterprise page and `SOLO.md` the solo page. 5.2 replaced the swimlanes with the page set in `tools/skill_page.cjs`: one overview per edition that shows where the product owner, AUTO and the person trying the build act, then one question per figure (`REFERENCE.md`). It keeps the rule: no icons, a title and one short line per box, details in the text. The older `docs/images/*.svg` and their generators stay only because published npm READMEs link to them.

## Lessons from 5.2 → 5.3

- **Asking beats guessing for owner-only decisions.** A blind replay (2026-12-21, 3 requests, hidden answers) found the 5.2 solo no-question rule guessed 4 of 8 owner-only decisions wrong; Spec Kit's one-question-at-a-time asked and got 7 of 8. Solo now asks, but only after the unknown log shows the code searched and the web queries with what they found (`lint discovery`).
- **A new name must not replace a document that has a job.** The first 5.3 draft renamed req.md to spec.md, so the build lost its detailed spec and Phase A lost its agreed form. Keep req.md and the prototype as approved; spec/spec.md is a separate build spec checked against req.md (`lint spec`).
- **Size tiers gated the wrong things.** S/M/L decided whether a wave got test cases, a code review or a plan check, so a small change to a shared contract skipped all three. BMAD, Kiro, Spec Kit and OpenSpec grade by risk or by step, not by size. 5.3 keeps two routes (direct, feature-wave); inside a wave each step has its own condition, and test cases, code review and the final run are always on. A ledger that recorded a tier keeps its old rules.
- **Fixing one file at a time missed the flow.** The tier removal first touched scripts piecemeal and left docs, agents and tests out of step. The fix was a full-flow table (each step: reads, writes, checked by), an audit of every file against it, one batch of edits, and one end-to-end test that takes a wave through every step in both layouts (`test_end_to_end_both_layouts`).
- **A renamed file kept its old job.** plan/plan.md was the old technical spec.md under a new name, so it repeated six sections of task.md and spec.md (problem, AC sentences, keep-working, decisions, out of scope, assumptions) and the copies drifted. Spec Kit, Kiro, OpenSpec and BMAD keep what, how and tasks in separate files. The plan now follows Spec Kit's plan.md plus stages, Verification rows (IDs only) and risks; older plans with AC sentences still parse.
- **A fix during the build changed one file and left the rest.** Nothing tied plan, tasks and test cases to the file they came from. The trace chain (`wave trace`) stamps each file against its sources from the first `wave start`; start, verify and close refuse a change without a stamp and a reason, and the stamps go top down.
- **Waiting for test cases slowed the build; skipping their review made them vague.** Cases are now designed while the build runs and gate `wave verify` instead of `wave start`. The review cites the case set it read (`Cases:`), testcases.md carries the same fingerprint, and lint refuses vague titles and results, steps that check, placeholders, and P0 cases with no data.
- **Each copy of the intent could drift.** After Gate 2 the spec, plan, tasks and test cases are written by agents from the approved files, and the scripts only checked their form. A requirements-reviewer now compares spec and plan with task.md and req.md (mission fidelity), citing the files' fingerprints, before the build and after any change to them.
- **One verdict answered two questions.** The intent check asks whether spec and plan say what was approved, and also whether the planned checks would catch a wrong build. On one sample wave the first answer was "yes" in 9 of 9 reviews, while the second found one more real hole in each of three rounds, so a clean plan never passed. Now only a drift, an invention or an approved word no check is aimed at blocks the plan. Named wrong builds go to a gaps table that is only a hint: in three blind-scored pairs, designers who did not see the table caught as many wrong builds as those who did (38 of 39 each), so a gate on it was built, measured and removed.
- **Review rounds piled up with no guide.** Each check keeps every round, and a later agent had to open them all to learn which one counted. `evidence/INDEX.md` is generated from the reports, not written by an agent, so it costs no tokens and cannot go stale between commands. Reviewers word their findings in many ways: when a report format changes, extend `round_reasons` and its test.
- **Scripts spread wherever agents run them.** Playwright probes landed in the wave folder. The wave now keeps documents and evidence only; scripts go to `.qa/<slug>/probes/` and start, verify and close refuse a script inside the wave.

## Lessons from 5.1.3 → 5.2

- **Evidence must be bound to what it checked: run order at registration, reviews to the snapshot, approval to the spec hash.** An outside review reproduced ten cases where 5.1.3 closed a wave on stale proof. Run 002 (mobile failed) was collected before run 001 (all passed), so the older pass counted as the latest result. A code review of earlier code still counted after the code changed, and a REVISE round added after verify was ignored. A spec edited after the plan review still started. `close --qa` with a failing report closed a tier M wave. Fix: `qa.py start` registers each run before it executes and fixes its order; results are kept per test point (TC × viewport) and go stale when the case changes; reviews and audits cite `Snapshot: <sig>`, and every round on the current build must pass; the enterprise plan review cites `Spec: <sha256>`; `wave close` recomputes QA with `qa.py status --json` at any tier and checks every changed file against the plan. Acceptance by a person (UAT) is recorded after close, bound to the build ID, and never gates the close.

## What the harness really does with hooks (tested 2026-12-22, versions 2.1.312 and 2.1.354)

The docs leave these open. They were tested by running Claude Code against a scripted local model, with one hook per event in a skill, in an agent file and in settings.

| Where the hook is written | Runs for | Does not run for |
| --- | --- | --- |
| Skill frontmatter | The lead's own tool calls, `Stop`, `UserPromptSubmit`, `SubagentStart`; it survives compaction | Tool calls inside a subagent, `SubagentStop`, `PreCompact`, `SessionStart`, `PostCompact` |
| Agent file frontmatter | The tool calls and the end of a plain subagent of that type | A member of an agent team started from the same file (tried 2026-12-23 in 2.1.354, in-process); everything else |
| `settings.json` | Every event | — |

- `${CLAUDE_SKILL_DIR}` is empty inside a hook command; `${CLAUDE_PLUGIN_ROOT}` holds the skill folder there.
- A hook that calls Python on a missing file exits with 2, which means "block": every tool call then fails. A hook command must test that its file exists and pass if not.
- Considered and left out: a `Stop` hook that keeps the lead working. In 31 past sessions with 1,517 messages the user had to say "continue" 3 times.
- Kept: the script guard. Past waves hold 1,479 script writes into wave folders, 1,409 of them by subagents.

## How agents search, measured (2026-12-22)

- **Whole questions beat lookups in a wiki.** Two requests, 444 pages, one independent key, blind graders: plain questions to separate agents 26.5 of 32 facts, the old lookup 19, a long search guide 18.5; no wrong statement in 16 checked per way. Cost: 270,000 to 360,000 tokens per request against about 80,000. Small sample, one wiki.
- **Search guides for code did not help.** Four trials on two repositories: once better (82% of files against 76%), three times worse (65 against 77, 71 against 81, 63 against 68). No guide shipped.
- **CodeGraph `explore` matches words.** Over nine requests it found 6% of the files from the raw sentence and 39% from exact names. The skills now ask for names.

## Prototypes on real controls (2026-12-22)

- **A good-looking prototype can show a screen that no longer exists.** Two agents drew the same feature on one real app. The one with design tokens and a screenshot made a clean copy of the screenshot, which was six weeks older than the code, so its layout was out of date; 8 of the 11 controls both versions share had another height, radius, font or colour. The one with the product's components matched the current code. Their prompts were not identical (the second was told to start from the source), so this shows the risk, not a rate. Fix: controls come from a kit built from the source, the code wins over an older screenshot, and proto-gen says when the kit is older than the code.
- **Review marks made real screens look fake.** Dashed frames, badges and "[Giả lập]" buttons sat inside the product screen. Marks are now off until asked for, and simulated steps sit in a strip above the screen.
- **After Gate 2 the approved prototype served only the design review.** acceptance-testing did not mention it. `proto-walk` now replays the same steps on both. Trial: six seeded defects (a renamed button, a missing one, a wrong limit, a wrong default, a wrong style, an ignored choice) were all found and a correct build with other data passed; the shipped script found five of five on a second page. The builds were changed copies of the prototype, not a real wave.
- **How it works.** `proto-kit.mjs` bundles with the app's own esbuild and Tailwind; portals are drawn in place so a dialog stays inside its screen. `templates/kit-runtime.js` mounts `<fw-kit>` elements and puts the `data-*` contract on the real control, so proto-check needed no change. It built four apps without editing the config (Next.js and Vite, React 19, Tailwind 3, 4 and none). Vue, Svelte and native apps still use captured markup.
- **"It bundled" is not "it looks right".** The first build of one of those four apps reported 66 components and had no styles at all; another lacked its font. Only a picture showed it. proto-kit now counts the class names that have styles and names fonts the app loads from next/font, and prototype.md asks for a look at one component before drawing.

## A prototype without a design tool or product controls (2026-12-22)

- **Gap.** With no kit and no pack the guide said "neutral styling", the storyboard was written by hand from req.md, nothing checked that the states table was drawn, and links inside kit components were not counted.
- **Draft by script.** `proto-draft.mjs` reads the breadboard and the states table. The control words in a breadboard cell are free prose, so the script only guesses the kind of a control; layout, wording and mock data stay the agent's work, and `lint concept` refuses a place that still carries the `fw-draft` comment. `data-state` names the part that draws a state; `lint concept` (LAYOUT 2 waves) compares it with req.md and proto-check fails when no click reaches it.
- **Default control set.** `default-ui/`: plain HTML classes, no React, so it works for any stack. `STANDARD.md` holds each rule and its source; `tests/prototype.test.ts` computes the contrast and measures heights and text sizes in a browser. Change a value there and in tokens.css together. The Geist files are unmodified subsets under the OFL (`fonts/OFL.txt`), hence `(MIT AND OFL-1.1)` in package.json.
- **One id from prototype to test.** proto-check writes `map` (`P-<place>[/<state>]`, words, rules, steps). Before it, spec states were not enforced, the plan named no screens, tests covered a screen once and not its states, and walks were written by hand. Readers: `lint spec`, `wave check-spec`, `wave mission`, `proto-walk --init`, `qa.py lint` and `status`.
- **How alike must a build be?** Research (ISO 9000, ISO 9241-11 and -210, NN/g, ISTQB, GOV.UK, Playwright, Chromatic, Applitools) found no percentage and no pixel tolerance. The method compares with stated requirements and records departures: `prototype-use.md`. The first proto-walk called every difference a defect. Trial: a builder that saw only the spec and the links wrote a feature; 12 of 12 screens and states kept what was approved, with 5 small differences to judge. The same feature with a native list instead of radio buttons: no defect, 14 to judge. With five seeded defects: every one was reported, two of them only after the renamed button was repaired, because a walk stops at the first step it cannot take.
- **A product's own set on the default one.** `theme.css` in a pack sets measured values and restyles what differs. One real product was measured on 11 live screenshots: one theme file and 21 patterns.
- **Three kinds of app, one agent each, guide only (2026-12-22).** A product with its own set, a web admin and a public form all passed proto-check. They found faults the tests had missed: search brought back rows another filter hid, a simulated step closed its own dialog, a date list could not cross a month. Each has a test or a catalog entry now.
- **A link that fails in silence is a broken link.** A test run created without `--wave` never saw the prototype. `qa.mjs init` now links the wave of the same name and lint refuses an unlinked one. The trial wave with one screen dropped is stopped by lint spec, by the plan check and by qa lint.

## The prototype drawn with Claude Design (2026-12-22)

- **Decision.** Claude Design comes first when the account has it; the script draft and the control sets are the fallback. The gate still accepts only a generated `prototype.html`, so spec, plan, walks and QA did not change.
- **Why a script and not a picture.** A canvas keeps each artboard as an HTML file that can be read back. `proto-canvas.mjs` maps one artboard to one screen or state and a link between artboards to a click. Redrawing from a screenshot would let the approved thing and the checked thing drift.
- **Static artboards only.** Holes, loops, conditions and mounted components need the canvas's own runtime, and its scripts are untrusted. One artboard per state does their work; the import refuses the rest, and pictures or styles loaded from the web.
- **Hand edits are expected.** The import prints which words changed and refuses a word that differs from req.md. `lint concept` compares the places with the saved copy; it has no network, so the agent compares the canvas's version (`design.version`).
- **Trial.** A stock-count feature, 4 screens and 10 artboards, on a real private canvas: created, read back and imported. The artboards opened as plain pages and the prototype were equal pixel for pixel at 1280 and 390 px. A word changed on the canvas, a lost artboard and an edited place were each stopped. The trial found that a field's value was missing from the calculation until the first click; the import now sets it. A second feature was drawn by an agent that had only the guide (local files, no canvas): 7 artboards, no pixel lost, and two faults the first trial missed. A list box took its old value back from a hidden copy of itself (the shell now skips hidden copies), and a link that also set data lost its state. It also asked for an artboard for a wrong input the states table does not name; `<screen>.<name>.dc.html` is that. Not tried: the look inside the canvas editor, an edit made with its mouse tools, a project design system, an uploaded picture on a real canvas.
- **`req-read.mjs`** reads req.md for both routes. Its words for the states table are those of `src/phase-a.ts` (STATES).

## From Python to TypeScript (2026-12-22)

- **Why.** The promised Python version was never run: README said 3.9+, but every test ran on 3.12. From 5.3.0 to 5.4.0 `phase-a.py` used f-strings only 3.12 reads, so it did not start on 3.9 to 3.11, and a real wave had to check by hand. A user also needed two runtimes and PyYAML. `npx` already needs Node, so the scripts are now TypeScript in `src/`, bundled to one `.mjs` each for Node 20.
- **Names.** Entries above that say `phase-a.py`, `brief.py`, `qa.py` or `wave` mean today's `.mjs` of the same name.
- **How it was checked.** `tools/parity` (removed afterwards) put a stand-in where a Python script was: each call in the old tests ran the new script, reset the folder, ran the old one, and compared output, exit code and every file. The stand-in itself lost calls twice (a caller inside the folder it reset; a skill copied elsewhere), so it then counted every call and said when one was not compared. Last run: 1,505 calls, 0 different.
- **Text people write goes through `re()` in `src/lib/py.ts`.** JavaScript's `\w` and `\b` treat Vietnamese letters as non-letters. A raw JS pattern is fine only for text the scripts write themselves.
- **Test on the oldest version promised**, not only on the one installed here: `npx -p node@20 node --import tsx --test tests/*.test.ts`.
- **Moving found old faults.** Nine, each with a test that failed first (`tests/lessons.test.ts`, `tests/qa-faults.test.ts`, "one cell" in `tests/wave-close.test.ts`): a second lesson for a new group was dropped, a date in a test case crashed lint, `init` could join two lines of `.git/info/exclude`.
- **Company networks.** `lint pack --verify` uses Node's certificate list; a company certificate needs `NODE_EXTRA_CA_CERTS`.
- **A check that cannot run is a failure.** `wave check-spec` read only the problem lines of `phase-a lint spec`. On Python 3.11 that script crashed, printed none, and a plan without `spec/spec.md` passed (5.3.0 and 5.4.0). It now reports the crash as a problem (`tests/broken-check.test.ts`).

## Fewer questions, no silent skips (6.1.0, 2026-12-22)

- **A limit without a way out becomes a question.** After two plan rounds the guide allowed no third round and `wave start` no build without approval, so a wave asked the person how to go on although the fix was made and the answer recommended. Every limit now names its next step: the closing check, `wave unblock --lead`, a later stage. Check this for each new limit.
- **It was not missing CLAUDE.md.** Asked on running agents: builders and reviewers have CLAUDE.md; `codebase-analyst` leaves it out on purpose. The gaps were ours: read-only reviewers were told to use CodeGraph and had no tool for it (now `mcp__codegraph__codegraph_explore`), and `mcp__*` kept builders from an MCP wiki (until 6.5.0).
- **Text alone did not hold it.** The rule "look it up first" was there. A hook made the lead write down what kind of question it was and where it looked. (Removed in 6.5.0: it held back the question card of Claude Code itself.)
- **A script that cannot run is no reason to leave out its step.** A wave could not start a script and dropped the acceptance tests with it.
- **Forbidding tests is often right, saying nothing about it is not.** 26 missions in local logs told an agent not to run tests, most of them because another run had the machine. The mission must now name that run.
- **Sequential by layer.** A wave over three repos built backend, then AI, then frontend: `--after` waits for the whole stage, and nothing asked why. The guide said "wait only for the contracts"; now `check-spec` asks for the reason and `wave start` names what else can start.

## Which mechanism does which job (6.1.0, 2026-12-22)

- **Building with two or more people is an agent team by default** (a decision of the user, who saw teams work well). Until now it was opt-in and no ledger showed one in use. Tried on a two-person stage in the desktop app: backend and frontend worked at the same time, found the same gap in the contract, agreed the text in a few messages and sent it to the lead. Both sent it, so the mission now says who does.
- **The stage check is a workflow, building is not.** A check has fixed steps and must not lose one; a build needs an owner per file, a handoff and talk. `wave stage-check` picks the checkers and writes each mission to a file, so the lead passes on paths and cannot reword a mission.
- **The script works out the verdict** from the findings. A second agent may refute a finding only with a place in the code, and the refuted ones stay in the report.
- **One failed build is one repair round.** Review and audit now always run on the same build; counted per report, two failures of one build would have spent the whole repair limit.
- **Teammates:** hooks of a definition do not run for them (seen 2026-12-23), `maxTurns` is not documented, its `skills` do not load, and a resume stops them. `wave verify` stays the check that holds.
- `node --test <folder>/` fails on Node 22; use a quoted glob in missions.

## Resuming a wave (6.2.0, 2026-12-22)

- **What the lead had to write by hand was not written.** In two real waves the roster in STATUS.md was empty and the stage log held one line, while the builders' own handoffs were there (12 in one wave). `wave resume` only told the lead to compare the files. So the script now reads them: task lists, handoffs, the owners' files and the latest reviews (`src/wave/resume.ts`).
- **A handoff file serves all stages of its owner.** One older than the start of the stage says nothing about it.
- **A finding belongs to one owner:** the one it names, else the one whose file it names first. Matching any file blamed the backend for a page bug whose evidence mentioned the API.
- **Lost for good with a closed session:** the members' memory and messages. Hence the `Agreed with` line, and the list of files changed after the last note.
- **Hooks tried in real Claude Code (2.1.354, scripted local model):** a workflow with a builder role and a mission that forbids tests are refused (both only a hint now), a review workflow runs, and the skill text shows the open waves. Question cards do not exist in print mode, so that hook was run by hand only. The guard watches new-layout waves only.
- The open waves reach a new session twice: a line in the managed CLAUDE.md block, and the skill text itself, which runs `wave list --open` when it loads.

## The start pages stay short (6.2.0, 2026-12-22)

README.md had grown to 6,500 words with table cells of up to 570 characters, and the picture of who does the work was only in REFERENCE.md. The owner of the project found it hard to read. Now `README.md` (enterprise) and `SOLO.md` answer: how to start, how a wave runs, what a person decides, how the files hold each other, then one section per flow. A flow section always has the same parts: the question it settles, the picture, its files, how the agent gets there, the method behind it with its source, the figure `challenge-*` that shows who tries to prove the work wrong, how the gate is passed. The figure shows the mechanism, the text gives the grounds. A change to a reviewer mission or a round limit changes its `challenge-*` figure (`contest()` in `tools/skill_page.cjs`). Name a source only when the skill really uses the method; otherwise write "Our own rule". Everything else is in `docs/guide/`: steps, checks, install, background. A new rule or command goes into the guide page it belongs to; a start page changes only when what a person does or sees changes. Both start pages have the same sections: change both.

`README.vi.md` tells the same facts as `README.md` under the same main headings, but it is written in Vietnamese, not translated sentence by sentence: the owner found the translated page hard to follow (6.6.0). Terms stay English and are explained where they first appear. Change both in one commit. Its pictures are drawn by `tools/skill_page.cjs` into `docs/images/skill-page/vi/` from the English ones and the word list `tools/figures.vi.txt`; the script stops when a changed picture has words without a translation. Terms stay English in the page and the pictures (Intent, Requirement, Spec, Plan, Build, Verify, Gate, lead, builder, reviewer, auditor, blocker, finding, stage, handoff); only the explanation is Vietnamese.

## A guess warns, a fact blocks (6.2.1, 2026-12-22)

- **The hook read words and refused.** `heldTest` looks for a ban near a test word. It refused 11 of 13 harmless sentences written to try it, "Never skip tests" among them, and let 5 of 7 real bans through. On 3,058 real missions it would have refused 14, at least 9 of them wrongly. It now warns, and the ban must be about the test itself.
- **Nothing is lost:** `wave verify` refuses the stage when its checks did not run, whatever the mission said.
- **For each new check:** block only when the script is certain and no later step catches it in time. A guess warns. A check that blocks often and finds little becomes a warning or goes.
- The warning reaches the lead beside the result, after the mission went out. So it says what to send now, not to send again. Seen in real Claude Code 2.1.354 with a scripted local model: the agent started, the lead read the warning, "Never skip tests" gave none.
- Kept as they are: a builder role in a workflow gets a hint, no refusal (teams build by default), and code review runs on every stage. No old wave had both a review and an audit for one stage, so there is no number yet for what a review adds beside the audit. What was measured since is when to review, not whether ("One check for one piece of work" below).

## Python left in the texts (6.3.0, 2026-12-22)

- The scripts had moved to TypeScript, but the start pages still gave a `.py` file as the example of a source, a guide showed pytest commands, and three pictures named the old brief script. A reader took it for Python still in use. The lint skipped `evals/` and never read the pages or pictures; it now reads both.
- Kept on purpose: `src/lib/py.ts` (behaviour old files rely on), `tools/legacy-files.txt` (what an upgrade removes), `.py` in the lists of file types (a user's product may be written in Python), and the Python project the tests use as a sample.

## A test the environment cannot run, and events written on the way (6.3.0, 2026-12-22)

- **The guide and the scripts said opposite things.** The guide: record the case `blocked` and go on, it is a residual risk. The scripts treated `blocked` as a failure in four places (stage smoke, the P0 criterion, the failure count of a run, the P0 evidence of `wave verify`), and after three infra retries the stage was held with no command to go on. So the wave stopped, or an agent was pushed to call it passed.
- **Three states instead of two.** A case passed, failed, or was not run here. The third needs what was tried, what is missing and a file; without them it is a failure, so "blocked" is no way around a red test. A case that failed when it last ran stays failed.
- **The price is paid at the end, not in the middle:** no `READY_FOR_UAT`, first in the hand-off, no `wave released`. A destructive wave asks the person before it goes on.
- **An infra retry answers for a failed run, never for a finding of a reviewer** (`unrepaired`), so the class cannot be used to skip a repair.
- **Events live, lessons at the end.** Until now everything in retro.md was filled at close, from memory, by a lead whose context had been summarized since. The script now adds the row when the event happens, and the next key step waits for the cause. Lessons are still drawn once, at close, by the three tests: a lesson drawn in the heat of one repair is mostly about that repair.
- **Rules 4** holds the new gates; waves under way keep rules 3. `wave limit` works for both.
- Not measured yet: how long filling a row takes, and whether the builders of a wave repeat less. Look at the next waves.

## The counterexample has to land somewhere (6.4.0, 2026-12-22)

- **Checked before adding a rule.** The worry was that X, Y or the counterexample stay blank. In four real intents none was blank, and reviewers looked at them unasked. But three of them went on to a req.md, and none of those answers its counterexamples (four): some are covered by a rule, and nobody can tell which.
- **So the rule is on the answer:** `lint req` wants a row per counterexample that cites an R-n, NG-n or C-n of that req.md. An R-n brings a criterion and a test with it. A D-n alone is refused, it gives nothing to test.
- `lint intent` checks presence and the class of each Y, because the other check reads those lines. Tried on copies of the four intents: no false report. Whether the case is realistic and the rule prevents it stays with the reviewer.
- For waves in the 5.3 layout only. Nothing approved is asked again: the wave commands compare fingerprints (`conceptGuard`) and never lint req.md, and `lint req` answers only for counterexamples the frozen intent has. A wave still writing its req.md adds one row.

## Sessions share the folder, scripts do not hold Claude Code back (6.5.0, 2026-12-23)

**The principle.** The scripts exist so that the agent keeps to the process, claims nothing it has no proof for, and does not change one thing while forgetting what hangs on it. They check the wave's own records and the links between files. They never stand in the way of a Claude Code feature (subagents, MCP tools, workflows, question cards, timers, messages, worktrees). Before a new limit: read the current docs for that feature, write the reason and the source into the table below, and prefer a hint. A wish of the owner ("sessions must not get in each other's way") is a goal; it does not choose the mechanism.

### What went wrong

- **Branches were switched under other sessions.** Several sessions worked in one folder, and each wave made its own branch there. One machine, 45 days: 74 sessions, 29 pairs open at the same time in one folder, 33 real switches in 15 sessions.
- **The first answer was too strong.** A worktree for every session was written in as a rule. The owner had asked for sessions side by side, not for that. Measured: 5 of the 29 pairs both wrote product files, one pair shared one file. Claude Code makes a worktree by itself only for background sessions and `/batch`; Codex, Cursor and VS Code offer it as a choice at the start of a session.
- **A wave took every change in the folder for its own.** `wave close` asked to declare the files of the other session, and the reviewers got them in the diff. Now the owned files of each open wave decide: a file that only another begun wave owns is left out of `wave diff`, `wave files` and the close check, and close names it. A file only planned there still has to be explained, because a plan proves nothing.
- **Commits after each small step.** The guide committed per stage, and one "yes" became five commits in 4.5 hours. Now: one yes, one commit, when the wave is closed, with `wave files` as the list.
- **A hook held back question cards.** It asked for a record first; 3 refusals in 45 days, and the question then went out as prose or not at all. Removed, with `wave ask`. The advice to look it up first stays.
- **Subagents had fewer tools than Claude Code gives them.** No MCP, no agents of their own, no timers. In 60 days these roles made 391 MCP calls, all to CodeGraph, none to mail or payment. `maxTurns: 200` would have cut 193 of 840 builder runs.

### Limits this package sets

| Limit | Reason | Source |
| --- | --- | --- |
| Reviewers have read tools only (5 roles) | Who judges does not repair what it judges. They lacked one tool, CodeGraph, and have it now; no review in the logs since then lacked another | "Keep narrow tools that enforce a boundary" (claude.dev/blog/unhobbling-agent-harnesses) |
| The QA Engineer cannot `Edit` | The same; it writes only its report and throwaway scripts | The same |
| No scripts in a wave folder, except a contract in `plan/contracts/` (hook) | Test and helper scripts were left among the records | Own finding; `wave verify` checks the same |
| Reviewers start fresh, never as a fork | A fork carries the lead's view of its own work | code.claude.com/docs/en/best-practices ("a fresh reviewer does help") |
| Missions of at most 40 lines, returns of at most 6; the lead opens no screenshots | What a message or an image adds stays in the context for every later turn | Own measurement (team-protocol.md "Cost levers") |
| Solo: no status page and no extra report files | The owner wants the report in the conversation, in one place | The owner's rule |
| One independent check per stage that changes code | Serious faults in about 50 of 60 waves reported done. Anthropic advises against a reviewer on every tool call; this is one per stage | docs/automation-audit.md; code.claude.com/docs/en/best-practices ("a fresh reviewer does help") |
| Two repair rounds, up to four with measured progress, then another approach | A third correction rarely works in the same context | code.claude.com/docs/en/best-practices ("corrected the same thing twice") |
| Builders keep to their files; installs, migrations and git writes are the lead's | They share one folder, and two writers overwrite each other | code.claude.com/docs/en/agent-teams for the files; installs, migrations and git writes are our own addition, because they change what every builder runs on |
| No branch switch, stash or reset in a shared folder unless the person asks | It changes the files under every other session | The 33 switches above |
| Commit, push, release, acceptance and destructive steps need the person's words | They cannot be taken back, or are the person's to say | The owner's rule; Claude Code's own default for commits |
| Start, verify and close refuse without the wave's own proofs | The purpose of the package | This file, "A guess warns, a fact blocks" |

Not settled: the 22 fixed roles go against Anthropic's advice to avoid fixed sub-agent roles. Their benchmark is a support desk, not coding. In 6.6.0 they became 12 (below): roles with the same job were joined, and a first measurement found no difference between a general builder and three specialists on small tasks.

### What three independent checks found before publishing (2026-12-23)

- **The commit recipe could commit another session's work.** `wave files` was refused on a closed wave, and an empty list makes git commit whatever is staged. Now it runs after close, fails on an empty list, and git reads names, not patterns (`--literal-pathspecs`).
- **A wave could change another wave's file unseen.** Close and `wave diff` left every file of another wave out. Now the hook notes which session wrote a file (`.wave/touched.log`). A file this wave wrote stays in its diff and its close check; the files of others are named in the diff. The hook does not run for members of an agent team (found after 6.5.0 was published, fixed in 6.5.1), so for a wave with a team `scope.ts` also reads the `Files:` lines of the handoffs: a file this wave names is its own to answer for, one the other wave names is theirs, and one that nobody accounts for is asked about. It blocks no tool call.
- **Six commands at once, four refused.** `wave` now waits up to 5 seconds for the lock, sets aside the lock of a process that is dead, and otherwise names who holds it.
- **A typed contract was refused as a stray script**, although the guide asks for it in `plan/contracts/`.
- **Guides contradicted each other** on questions, turn limits and when a team forms. `tools/lint.ts` now refuses the words of removed rules (`GONE`): add a line there when a rule goes.
- `evidence/asks.md` stays in `layout.json` although nothing writes it: a wave begun before 6.5.0 may hold one, and it is no stray file.

### Tried and not tried

- Real Claude Code 2.1.354 with a scripted local model, worktree way: enter by path, a subagent inside, both switches refused, a conflict solved in the worktree, the opened branch moved with `--ff-only`. In a plain parent folder `EnterWorktree` works only after `cd <repo>`. A wave over several repos cannot use it.
- Real Claude Code 2.1.354 with a scripted local model, two sessions with a wave each in one folder: `ListAgents` named the other session, `SendMessage` reached it between two tool calls, each committed only its own file with `wave files`, also when the other one had staged its own, and with nothing to commit the recipe stopped. `.wave/touched.log` held the writes of the lead and of its `software-engineer` under one session ID, and `wave diff` named the other session's files. The branch stayed. In an interactive session a team member (in-process) changed the other wave's file: no hook line, but its handoff named the file and `wave diff` showed the change to the reviewers. Not tried: a real model that decides by itself when to send a message, the desktop app, Windows.
- A worktree Claude Code makes starts from the default branch of the remote, and a clean one can be removed at exit together with `.wave/`, which git ignores. Hence `git worktree add … HEAD`, entered by path.

## Fewer roles with plain names, and pictures that show who works (6.6.0, 2026-12-23)

### Names, and 22 roles become 12

- **What was wrong.** `wave-critic`, `wave-auditor` or `brief-judge` say nothing to someone who knows software work, and several roles did the same job with the same tools: three checked requirements, two looked at the architecture, two at screens. The owner asked for job titles of a software team, then for no doubles.
- **Now.** One title, one job, one file; an agent's id is its title in small letters.

| Role | Took over | Why one role |
|---|---|---|
| Business Analyst | `brief-judge`, `intent-reviewer`, the old adviser | The same question at four moments: do the documents say what was asked? |
| Solution Architect | `wave-critic`, the old adviser, `performance-engineer` | Same tools; reviews the plan, advises when asked |
| UX Designer | `wave-design-reviewer`, `ui-ux-designer` | The same |
| Test Engineer | `test-designer`, `test-executor` | One owner for the cases and their runs |
| QA Engineer | `wave-auditor`, `test-reviewer` | Both judge what others made: the build and the cases |
| Backend Engineer | `database-engineer` | Measured below |
| Software Engineer | `wave-builder`, `game-developer` | Whatever no other engineer covers |
| Researcher | `wave-researcher` | Claude Code's own `general-purpose` agent; the rules for the research file moved into its mission (prompts.md) |

- **Independence comes from a fresh run, not from another title.** Whoever advised, proposed or wrote does not review; the guides and the role files say so. What the merge gave up: the reviewer of test cases had read-only tools, the QA Engineer can write. Its mission says it edits nothing.
- **Do the joined roles still do the former jobs?** Two were tried once each on samples with planted faults. The Business Analyst (brief) found all six: a dropped ask, an added dashboard, an invented 30-day limit, a wrong path, a criterion and a quality bar nobody can measure. The QA Engineer (test cases) found all four: a wrong status, an error code from no source, a case that reads back its own row, half a criterion without a case. One run each, by an agent that was given the role file; the other joined roles were not tried.
- **Older waves keep working.** `was` in `roles.json` lists the former ids. `jobOf` (`src/wave/base.ts`) reads the ledger, the guard and the report through it, `wave-cost` has the same map. File names in a wave (`critic-<lens>-r<n>.md`) and policy keys (`critic_rounds`) did not change.
- `tools/lint.ts` refuses the former names in guides. A new role needs a job no other role has, and a title a stranger understands.
- **Price.** A plain title can meet a file of the user's own. In `~/.claude/agents` the installer stops and names the file; until 6.6.0 an upgrade replaced it without a word, because any path of ours counted as ours (`src/install.ts`, `ours`). In a project's `.claude/agents` the project's file wins (code.claude.com/docs/en/sub-agents), so `wave init` and `wave resume` say it.

### Pictures

- **The flow leads.** Steps, arrows and files carry the picture; who works in a step stands beside it, small and pale. A first version with solid badges in boxes of their own drew the eye away from the flow.
- One symbol per way of working (`mark` in `tools/skill_page.cjs`) and one icon per job (`JOBS`, `HUE`), the same in every picture. `text()` puts the icon before a job title by itself, so a new picture needs no extra code.
- The arrangement says how the agents work: spokes around the lead for subagents, a dashed ring for the build team (the plan picks its members), lines from a script for a workflow.
- One key for a whole page (`key.svg`), near the top. No picture has a key of its own.

### Who does what, checked against the docs of 2026-12-23

An independent reading of the flow and of code.claude.com/docs left the division as it is: lead for documents, subagents for one question or one review, a team for two or more builders, a workflow for the check of a stage. Three proposals are open, none measured: a team only where builders share an interface; the stage check as a named workflow, so that it asks for permission once; `TeammateIdle` and `TaskCompleted` hooks as hints to team members. `workflow_min_items: 12` is our own guess and only a hint of `wave route`; the docs say no more than "outgrows a handful of subagents".

### General builder or specialist, measured

Twelve runs: three tasks (a refund endpoint, a due-date migration, an orders page), each built twice by the general `wave-builder` and twice by the specialist (`backend-`, `database-`, `frontend-engineer`), same model, same mission. Hidden tests with traps scored them afterwards.

| Builder | Hidden checks passed | Tokens, mean | Time, mean |
|---|---|---|---|
| General | all, 6 of 6 runs | 75,100 | 296 s |
| Specialist | all, 6 of 6 runs | 79,800 | 335 s |

- No difference in quality was seen, so a specialist file adds little on work of this size. The gap comes from the orders page alone (75,900 against 89,800 tokens, 315 s against 530 s); on the other two tasks the tokens are within about 3% and the specialists were faster.
- Hence the Database Engineer and the Game Developer went into broader roles. The other titles stay because they tell a reader who holds which part, not because they build better.
- Limits: small projects, one model, two runs per cell, and both arms reached the top score, so the tasks could not have shown a small difference. Mobile, DevOps and game work were not measured.

## Written rules stay, one check for one piece of work, and what the numbers carry (6.7.0, 2026-12-23)

An independent agent (Fable 5.2) read the raw material of the trials below and the proposals made from them. It agreed with all of them, asked for changes and named most of the limits listed here. One change was not taken over: a plan check for every plan that edits a cited document (see "Not built").

### A rule the project has written down

- **What happened.** Eight leads planned two tasks. In the harder one (refunds) three of four found that a line of the client contract, "the same key gives the first answer again", did not fit the agreed table. Each recorded an exception as its own `LEAD` decision and planned to rewrite the contract. After such a build code and document agree, so nothing looks wrong.
- **What already caught it.** The plan check, unchanged, given those three plans: REVISE three times, each time for this line.
- **What was open.** In the solo edition the plan check has a condition; the guide let the lead decide when a review limit is spent; and a reviewer who sees contract and code agree may call it a small matter.

| Part | Does | Certain? |
|---|---|---|
| Rule in autonomous.md and spec-phase.md | A written rule stays, or a person allows the looser one | the lead's judgement |
| `CHANGED:` row, `ruleProblems` in `wave check-spec` | Refuses a changed rule that names no ask, criterion, approved rule or quoted words; brings the plan check in solo | yes: blocks |
| `ruleNote` in `wave check-spec` | Says that the plan writes in a document it cites as a source of rules | a hint |
| `ruleLines` in `wave stage-check` | Gives the reviewers each line of those documents, and of `CLAUDE.md`, that is gone, reworded or new | the lines are; what they mean is the reviewer's judgement |

- **Not built:** a refusal for every changed line of a document. It would stop a corrected typo and the ordinary description of a new endpoint. A plan check for every plan that edits a cited document was left out too: README files are cited and edited all the time, and the stage check shows the lines anyway.
- **Measured, after.** The same task again, six leads with the rule in their guide: 6 of 6 kept the contract and planned a second table, before 1 of 4. Five of the six settled one thing the contract does not name (a request answered 400 does not use up its key) as their own decision; both graders called that mild. Two reviewers with the list called the rewritten contract a P1, which holds the stage; two without it saw it as well and called it a P2, which lets it through. Same cost (about 92,000 tokens each).
- **Limits.** One task, one rule. The example in the guide ("the table has no room for it") comes from this very task, so its effect on another one is not shown. The list also tells the reviewer how to grade the finding.

### One check for one piece of work

A stage is what is built and checked together. The guide now says: plan one stage, split when a later part builds on an earlier one, when the riskiest path or a sample has to be seen first, or when the work is large. No script changed: every stage still needs its review, its audit and its P0 run.

| Sample | Planted faults | A review after every stage | One review at the end |
|---|---|---|---|
| 3 stages, 268 lines | 9 | 9 of 9 (twice), 269,000 tokens | 9 of 9 (three times), 98,000 tokens |
| 5 stages, 833 lines | 13 | 13 of 13, 457,000 tokens | 13 of 13 (twice), 137,000 tokens |

- One small fault nobody had planted (a key forgotten after a 502) was seen by 2 of 2 stage reviews and 1 of 5 end reviews. So one check may see less of the small things.
- **800 lines is the largest size tried, not a limit found.** Nothing in the scripts uses it. `evidence/review/diff-<stage>-r<n>.patch` keeps the size of every check beside its findings, so real waves can correct the number.
- Not measured: what a fault costs that is found after other parts were built on it. That is why a part others build on still gets its own check. Both ways found every planted fault, so the samples could not show a small difference; the reviewer was one general agent, the package runs two to four.

### Shorter guides

Four guides (SKILL.md, autonomous.md, spec-phase.md, ledger.md) were cut from 13,300 to 2,400 words and tried on the planning step, scored blind against twelve points written beforehand (24 is the maximum).

| Task | Long guides | Short guides |
|---|---|---|
| Due-date migration, 2 runs each | 24, 24 | 24, 23 |
| Refunds, 2 runs each, before the rule about written rules | 24, 23 | 22, 22 |
| Refunds, 3 runs each, with the rule | 24, 24, 24 | 24, 24, 24 |

- In the last round two graders scored the plans apart from each other and gave the same marks. Asked which plan they would hand to a builder, both put the same short-guide plan first (one of them level with a long-guide plan) and a long-guide plan last of the six. Tokens 153,500 against 187,200 on average (18% less); time 355 against 327 seconds, because one short run was slow.
- **The guides were not replaced.** Only the planning step was tried, in the solo edition, without a screen, a team or a second repo. The same files also lead the build, the checks, the hand-off and a resumed session, and there nobody has tried the short text. Next step before a swap: whole waves, from the plan to the close, with both versions.
- The marks reached the top in both arms, so these twelve points can no longer show a difference. A next trial needs a harder task or finer points; the graders found their differences outside the twelve (a refused host with several addresses, a counter that never goes down, a body field left out of the comparison).

## The intent a person can approve, robots for agents, and which files stay (6.7.0, 2026-12-23)

### intent.md has two readers

**What was wrong.** The person who approves got a page of our bookkeeping (F-, D-, C-, U-, X, Y, LEAD, `raw.md:4`) with solution details between the facts. The agent of the next step does need the classes and the sources.

**What it is now.** One file. The page keeps its six sections (problem, outcome, journey, affected users and systems, constraints, open questions) in plain words. Small raised numbers tie a sentence to a row of `## Ghi chú cho agent`, which holds the class, the IDs and the source. A choice about the solution goes to decisions.md as D-n, from there into req.md, and the person decides on it at Gate 2 with the prototype.

- `src/intent-page.ts` finds codes on the page, a missing section, and numbers without a note. Long sentences, unusual words and signs such as `→` are warnings, because only a reader can judge them.
- `phase-a.mjs page I` prints the page for test readers. `phase-a.mjs card I` prints the same words for the approver, never a summary. In the enterprise edition it stops until `review/reader-r<n>.md` carries the print of this wording; after two rounds it goes on.
- `lint req` warns about a D-n that neither intent.md nor req.md cites. Without this, moving solutions off the page would lose them.
- An intent approved in the older form stays valid as it is.

**How the reasoning changed.** Problem and means apart, the counterexample, and research before questions stay as they were. Two things are new: A2 looks for the last time the problem really happened (Shape Up asks "when", not "why"), and A4 puts every sentence through one test: would it still be true with a completely different solution? The idea is old (NASA: "state the problem not the solution"); the wording of the test is ours. Left out on purpose: five whys, goal models, job stories, press releases. They repeat the XY step or invite the solution back.

**What was tried.** Two invented cases (moving a clinic appointment, matching a ledger with a bank statement). Writers got the same request, research and decisions, and the old or the new guide.

| Question | Old form | First new form | Form with the sentence test |
|---|---|---|---|
| Sentences two labellers both call a solution, not knowing the form | 27 of 77 | 32 of 88 | 0 of 82 |
| Content questions answered right, two readers a page | 9 of 9 each | 9 of 9 each | 9 of 9 each |
| Ease, 1 to 5 | 3, 3, 3, 3 | 3, 4 | 3, 4, 3, 4 |
| Next step: points present in req.md, blind | 53 of 54 | not tried | 54 of 54 |

- **Nothing is lost for the next agent.** Every solution detail moved to decisions.md came back in req.md. Asked which req.md to hand to a designer, the grader took the old form's in one case and the new form's in the other.
- **Understanding did not measurably rise.** AI readers answered everything right with the old form too, codes included. What changed is what they stumbled on: codes and class names before, ordinary words after. A person has not been tried.
- The first new form was plain but still told the solution. Plain words alone do not keep it out; the sentence test does.
- The two labellers agreed on 80% of the sentences (kappa 0.55), so the test guides a writer and a reviewer and is no rule for a script. They parted over failure cases and over lines on what changes for a person; the guide now says both stay.
- The readers' findings changed the form after that: who asked for what stands in the problem, limits are split into settled, assumed and left out, options are sentences without arrows, "hiện nay" instead of "hôm nay". One page written with it: 9 of 9 for both readers, ease 3 and 4. The last wording fixes were not read again.

### Pictures: an agent looks like an agent

The job signs stood alone, so a reader could not tell that a magnifier or a flask was an agent. Every agent is now the same small robot: its sign and colour on the chest give the job, a crown marks the lead, three together a team. A person stays a plain figure and a script a terminal, so the three never mix. This replaces the signs on a pale disc of 6.6.0. `names()`, `bot()` and `way()` in `tools/skill_page.cjs` draw them; a box whose title is a job brings its own robot, so no second one stands beside it.

"How the lead divides the work" moved from flow 3 to the top of the three READMEs, right after the key: a reader has to know who works before the flow makes sense. Its words changed with it (`wave route` and the ledger mean nothing that early), and flow 3 links back to it.

### Which files stay

The READMEs said what each gate writes, but not what is worth keeping. `layout.json` now has `kept`, `phase-a.mjs kept I` prints those that exist, and the enterprise Gate 1 and Gate 2 commit only them.

| Stays | Does not stay | Why |
|---|---|---|
| raw, intent, decisions, req, prototype, canvas, `ref/`, GATES.md | discovery, answers, storyboard, places, reviews | Approved words and pictures are read again. Research describes the product on one day; the notes of intent.md name the original source, so nothing that stays points at a file that is gone |

`wave close` deletes only `work/scratch/` and `.qa/<slug>/probes/`. Nobody deletes `.wave/`; the READMEs say when a person can.

## The prompt that writes the page, and what bold, italic and red mean (6.8.0, 2026-12-23)

**What was missing.** The page of 6.7.0 was plain but had no emphasis at all, and no rule for any. It also told the same story up to four times: problem, outcome, journey, affected users. A4 had rules for sentences and no prompt for the page as a whole.

**What it is now.** front.md A4 holds one prompt for whoever writes the page. The writer first answers five questions (what does it cost whom today, what will they be able to do, where does the request still fail when built as asked, what do we assume, what must be decided), opens with what the person has to do, says each thing once, cuts repetition but no meaning, and marks last.

| Mark | One meaning | Why so |
|---|---|---|
| **bold** | one of the five answers, in words that make sense alone | [Digital.gov](https://digital.gov/guides/plain-language/design): "Only emphasize important information, otherwise you'll dilute its impact"; GOV.UK goes further and keeps bold for interface elements |
| *"italic in quotes"* | somebody's own words | GOV.UK advises against italics for readers with difficulties, so the quotation marks always stand with them |
| 🔴 with bold words | a loss that is real or cannot be undone, and whether it is prevented; at most two | [WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html): colour is never the only sign |

Red text was tried on GitHub's own renderer (`POST /markdown`): the colour is removed. `> [!CAUTION]` becomes a red box there, but a terminal and a chat print the characters, it cannot stand inside a list, and GitHub itself advises one or two per article.

**What was tried.** The two invented cases of the section above; every writer and reader was a fresh agent.

| | 6.7.0 | First draft of the prompt | With "never cut meaning", no length |
|---|---|---|---|
| Words, clinic / ledger | 738 / 752 | 592 / 564 | 668 / 726 |
| Sentences that repeat another, by one comparer each | 8 / 8 | 3 / 3 | not counted |
| Content questions right (readers) | 9 of 9 (2) | 9 of 9 (4) | 9 of 9 (2) |
| Ease, 1 to 5 | 4, 4 | 4, 4, 4, 4 | 4, 4 |

- Both comparers would hand over the new page. They also found what the first draft had lost: that nobody had said how far the calls must fall, what a wrong reminder leads to, and an assumption told in passing. Hence "what always stays".
- That list made the pages long again, so the prompt names a length: 600 words in Vietnamese. It comes from the pages of 564 and 592 words that all four readers got right, and it is a warning from 650, never a refusal. A fresh writer with the length in the prompt then wrote the ledger page in 676 words by the same count (the script leaves out the header and list signs, so it stayed under the warning), and the points the comparers had missed are all on it. That page was checked by the lead only, not by a reader.
- Readers corrected the marks: 🔴 alone was guessed at (4 of 4), the case where the request still fails deserved bold (4 of 4), "less than 4 hours" in bold said nothing alone (2 of 2), and nobody found the assumptions when skimming until they had a heading of their own.
- Shown only headings and marks, two readers named the topic, the question and the worst risk, but not the assumptions. After the fix one reader named all three assumptions too.
- **Not shown:** that a person understands faster. AI readers gave 4 of 5 to the old page as well. The last change of the 🔴 wording was not read again.

`lint intent` warns, and never refuses, when nothing is bold, too much is, a 🔴 has no words, there are more than two, the opening line is missing or miscounts the questions, or colour tags are used. The header check now allows the opening line.

**READMEs.** The section that compared Claude Code's own features with this package is gone. The READMEs are there to make the flow understood: who does the work, how a wave runs, each flow. The one line about the flow in it, that a small fix needs no wave, already stands under Start.

## The overview picture runs (2026-12-23)

In `files-0-overview-*.svg` the lines run the way the work goes. Only lines move: steps, agents and files stay in full view, because a first version that lit one step after another was harder to follow than the still picture. The main way runs on a pale track; the way back to Build and the way to the next wave have no track.

| Between agents | How the line runs | Because |
|---|---|---|
| Lead and subagents | out, then back | a subagent gets one job and returns the answer to the lead |
| Build team | round the ring, one way | team members write to each other |
| Stage check | from the script to the checkers, then to the second look | a workflow follows its script |

Each line has the colour of the agent it belongs to.

- It is CSS inside the SVG (`run()` in `tools/skill_page.cjs`), not a GIF: letters stay sharp, the file is 38 KB, and the Vietnamese copy comes from the same drawing. GitHub shows the SVG in an `<img>` and serves it with `style-src 'unsafe-inline'`, so CSS runs and a script would not.
- With reduced motion set in the system, the lines stand still and the main way is a plain line.
- The step before Gate 2 is called Requirement here, as in the README text, no longer Concept.

## The team comes first, and the lead sets the limits (6.9.0, 2026-12-24)

**Decision of the owner.** Agent teams are how the build should run: they fit the way software is made, with people who talk to each other. A subagent or a workflow is for the work that really needs one. No turn limit and no cap on agents that a script or a definition sets by itself: the lead, who talks to the person, steers.

### Who works which way

| Way | Who | Why not another way |
|---|---|---|
| Agent team | Every builder, also one alone, and the test engineers (`td-…`, `tx-…`) | They make things that must fit: an interface, test data, a defect and its repair |
| Agent team | Two or more researchers, one per source | One finds the name the other needs to search; contradictions are settled between them ("Finding out is team work" below) |
| Plain subagent | Whoever judges (code, security, QA, plan, intent, screens), a single lookup | A team member gets messages from the one it judges; a lookup returns once and needs no talk |
| Workflow | The checks of one built stage; many items of one kind | Fixed steps on one build, results in one form, no step lost |

- `inTeam` (`src/wave/stages.ts`) no longer asks for a second builder: `auto` means a team member whenever the session has Agent Teams. `--no-team` is the one way out and wants a reason in STATUS.
- `wave mission` writes `team` into the ledger when it hands out a member's call. `hasTeam` (`src/wave/scope.ts`) reads it, and then also the `Files:` lines of the handoffs. A first version took every builder for a possible member; a session without teams was then asked about files another wave had changed (caught by `tests/trees.test.ts`).
- `wave route` no longer waits for 12 items before it names a workflow, and names the team for one builder too.
- The installer asks once at a terminal, or takes `--teams` / `--no-teams`: the switch and two hooks in `settings.json`. `feature-wave-version.json` notes what it added (`teams`), and uninstall takes out exactly that. `check` has a row for it. Until now a session without the switch fell back to subagents with one line on stderr.
- `wave idle`, the `TeammateIdle` hook, sends a member back when its handoff says DONE while its task list has an open task or EVIDENCE is empty: once per handoff, so it cannot loop. A member that waits, asks or has not begun goes idle freely.
- The plan check and the intent check go out in one message; so do the two reviewers before Gate 2. One after the other, each fix made the other review stale.
- A mission tells a builder that an agent it starts itself writes no file. Claude Code lets a subagent start subagents three levels deep (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`); no hook of ours and no handoff covers such a writer.

- **A reviewer must not land in the team by accident.** A `name` on an Agent call makes a member, and only the instructions told the lead to leave it out. `wave guard` now adds a hint when a role of kind `review` or `verification` goes out with a `name`, in any phase and mode of an open wave, and only where Agent Teams are on. It is a hint and no refusal: the same roles also propose, and then a name does no harm. A test engineer called without a name gets none: it works all the same, the lead just passes its messages on. This is one reason why Test Engineer and QA Engineer stay two roles: one always inside the team, one always outside; the other is that the QA Engineer has no `Edit`. Tried in Claude Code 2.1.357 with a scripted model: the hint reached the lead with the switch set only in `settings.json`, `TaskStop` with the name as `task_id` stopped the member, and the second call without a name ran as a plain subagent. Whether a real model follows the hint was not tried.

### Limits that went

| Limit | Was | Why it went |
|---|---|---|
| `maxTurns: 250` | QA Engineer, Test Engineer | 2 of 542 runs came near it; it cut a run instead of the lead deciding. A team member has no documented turn limit anyway |
| `slice.turns`, `est. turns`, `SIZE-WAIVER` | policy.json, missions | No script read them. `slice.areas` and `slice.files` stay as the size at which a part is worth splitting |
| `plan.researchers_max: 4`, "~25 tool calls" | policy.json, the research mission | One researcher per open question; a count cut the last question, not the cost |
| `autonomy.workflow_min_items: 12` | `wave route` | Our own guess (see "Who does what" above) |
| `model: "sonnet"` | research and ask-sources missions | It contradicted SKILL.md, and the quality was never compared |
| At most two test engineers running cases | acceptance-testing | One per surface |

Kept, because they guard the result and not the effort: read-only tools for whoever judges, a fresh agent for every review, the repair rounds (a new diagnosis after round 2; the lead releases a held stage once by itself), and every refusal of `wave start`, `verify` and `close`. `tools/lint.ts` (`GONE`) refuses the words of the limits that went.

### Found on the way

- **A question nobody could answer.** The installer asked and then went on as if nothing had been said: touching `process.stdin` makes a terminal non-blocking in Node, so the read failed at once. Every test with a pipe passed. `tests/install.test.ts` now runs it in a real terminal (`script`, Linux only).
- **A member was told that teams are off.** A line put between `if` and `else if` in `mission` gave the `else` to another `if`. The team test in `tests/wave-resume.test.ts` caught it, because it reads the whole output as JSON.
- `wave mission` writes the ledger now, so it takes the wave's lock like the other writing commands.

### Hooks and team members, tried in Claude Code 2.1.357 (real program, scripted local model, in-process member)

| Hook written in | Runs for a team member |
| --- | --- |
| `settings.json`: `PreToolUse`, `SubagentStop`, `TeammateIdle` | yes; exit 2 of `TeammateIdle` sent the member back and it wrote its second file |
| The agent file it was started from | no |
| The skill the lead runs: the same three events | no |

The input names the lead's `session_id`, so `.wave/touched.log` counts a member's file for the right wave, and `teammate_name`, which is the Owner. `TaskCompleted` was left out: the package keeps its tasks in files, not in Claude Code's list, because that list ends with the session.

### Not tried

- A builder alone as a team member, and a test engineer as a member, with a real model. The owner saw teams of builders work (6.1.0); these two are new.
- The two hooks on native Windows, and with members in split panes.
## The need before the intent (2026-12-24)

Reported by a user: a customer's request is often too raw to tell whether the software needs a fix, a setting, something new or only an explanation. The agents chose the solution nearest to the words, and the user had to correct each one.

**What was there.** The search ladder (wiki, code, help, web) stood in Phase A step A1, so it ran only after a request had been classed as a feature or a flow change. An unclear one could go to a route with three quick lookups.

**What was added.** `clarify.md`, called by task-brief step I1a before any route: say each ask back as one case, find out what it means, put the case through today's software, decide per ask (explain, set, fix, add, ask back), show one page `needs.md`. Only "add" leads to an intent. `phase-a.mjs lint needs` checks the page; `lint intent` refuses an intent for an ask that was explained, set or not understood.

**Measured on real tickets with known outcomes**, the key written before the runs, one run each, the last two rounds scored by the author of the change:

| Round | Without the step | With it |
|---|---|---|
| 7 rows of one sheet, a fresh reader looks for 8 answers | 6 intents, 1 of 8 found at once | one page and 2 intents, 6 of 8 |
| 6 tickets, 2 points each | 9 of 12; one intent holding six unrelated asks | 9 of 12; one page and 1 intent |
| 7 tickets, 2 points each: the two missed before and five others, after the fix below | not run | 12 of 14; the two missed before went from 1 of 4 points to 4 of 4 |

- **The step did not make the answers more accurate at first.** In the second round it sorted the work better and was right as often. Both misses had one root: the customer's "it is wrong" and "it is missing" were taken as facts. Hence the two traps in step 3, and "fix" only for a fault that was seen or found in the code.
- **Old pages mislead.** One agent read an old help page and called a feature missing that had shipped four months before; the answer key had the same mistake. Hence "newest page and release notes".
- **It costs time.** The six tickets took 32 minutes with the step and 24 without; the last round took 13 and 22 minutes for four and three tickets.
- One ticket of the last round was scored by the current help page, because the feature had shipped after the key's source was written.
- The other slip of that round: the software already blocked the wrong entry and named the item, and the agent still proposed a new screen aid. Hence the last sentence of "add" in step 4; written after the round, not tried again.
- Not shown: how it does with a product owner in a real week, with the running software at hand, or on a second product. The tickets came from one product, and only its wiki and help pages could be read.

## Finding out is team work, and the prompt carries the surroundings (2026-12-24)

> Since 6.9.1 a team is for sources that need each other, not for every search: last section of this file.

Two requests of the user: the mechanism goes where it fits, so research is an agent team as soon as two or more look; and whoever searches the wiki, the code or CodeGraph gets a prompt as full as the user would type it.

**What was there.** "Building with two or more people is an agent team" (6.1.0) had been written as if it were the only place for a team; research always went to lone subagents. The prompt in `ask-sources.md` said `Source: <folder>` and nothing about CodeGraph, so its quality hung on the lead.

**What changed.** One agent per source (wiki, code, help pages and web), as a team that passes on names and settles contradictions. A plain subagent is for one thing nobody needs to talk about, and for every reviewer. `wave route --read-only` with two or more now says `agent-teams`; `--review` gives subagents. The prompt names the request word for word, the case, the product, the repo and what lives where, how CodeGraph answers, where the wiki starts, which source counts, and what is known.

**Tried** on two requests about code, keys of ten facts written first, one run each, scored by the author of the change:

| Prompt | Small repo | Large repo (2,495 files, indexed) | Beyond the key |
|---|---|---|---|
| Two lines and the folder | 9 | 10 | little; no advice what to do |
| Full, one agent | 10 | 10 | ran the program; each way the person may have gone, with its sign; a decision |
| Full, a team of two (documents, code) | not run | 10 | the real app hides the switch the code offers, so the advice changed; two wrong places in the documents, settled between them |

- **The full prompt did not find many more facts of the key.** The model finds those from two lines as well. The gain is in what can be decided from the answer. Two requests and one run each are too few for more than that.
- **A list of sources can narrow the search.** The lone agent with the full prompt missed the report of the real app, because its folder was not in the list; the agent with two lines found it. Hence "where to begin, not a fence".
- **Cost:** 150,000 and 243,000 tokens for the short prompts, 168,000 and 317,000 for the full ones, 500,000 for the team of two; two to five minutes each.
- Named agents wrote to each other directly in the desktop app. Print mode was not tried.

## One QA Engineer, and no old role left behind (2026-12-24)

> **Taken back the same day, before a release: Test Engineer and QA Engineer are two roles again.** The owner looked at it once more after the team-first change and decided for two. Since then the two differ in where they work, not only in the moment: the Test Engineer writes and runs cases inside the agent team, the QA Engineer judges from outside it and has no `Edit`. With one title, a `name` on the call could be right or wrong, and `wave guard` could not tell which. The pictures show the difference now. What stays from this section: the upgrade that removes dropped roles, `needs.md` as a side branch, 5W1H.

- **What was wrong.** The pictures showed a Test Engineer among the subagents and a QA Engineer in the workflow, and the owner could not tell them apart. Both test; what differs is the moment. Two titles had been kept so that the author of the cases does not review them, but 6.6.0 had already settled that independence comes from a fresh run, not from another title.
- **Now.** `qa-engineer` has four jobs, one per mission: `design`, `review`, `run`, `stage`. Whoever wrote the cases does not review them; the guide starts another agent for that. The text of each job is the one it had. 12 roles: the Researcher and 11 files.
- **Given up.** The checker of a stage could not use `Edit`; the author of the cases needs it, so the role has it now. It had `Write` and `Bash` before. A changed file changes the snapshot, and `wave verify` refuses an audit of another snapshot.
- **Older waves:** `test-engineer`, `test-designer` and `test-executor` are in `was` of `qa-engineer`. `tools/lint.ts` refuses the names in guides.
- **Upgrades.** The record of the last install already removed dropped roles. Without that record (`feature-wave-version.json` lost) the installer took `qa-engineer.md` for a file of the user's and stopped, and it left dropped roles where they were. Now a role file whose text names a skill of this package counts as ours; `tools/legacy-files.txt` lists the names to look for, and a test compares it with every `was`. A file of the same name that does not mention the package stays. Everything removed is in the backup.
- **Tried** in temporary folders: 5.4.0 (22 role files) and 6.8.0, solo and enterprise, with and without the record, and with a role file edited by hand: 11 files left each time. A user's own `test-engineer.md` stayed. The joined role was not run by an agent.
- The overview pictures show the clarifying of an unclear request (`needs.md`) as a pale side branch from the request to the intent. A first version drew it as a step like the others; the owner refused it, because most waves do not take it.
- **5W1H** joined step 1 of `clarify.md` on the owner's question: a check of what a case still lacks (where and why were missing from "a person, a moment, what goes in, what should come out"). It is a common questioning technique without one agreed source; the page cited is a product owner's account, not a standard. It shows holes, not misunderstandings. Not tried on a ticket.

## Contributions from outside (2026-12-24)

[CONTRIBUTING.md](CONTRIBUTING.md) tells contributors what to do. This section is for the person who merges.

**What runs by itself.** `ci.yml` tests every pull request on Linux and Windows. macOS runs on `main` only: on 2026-12-24 four macOS jobs got no free machine from GitHub, and each held up its pull request for 15 minutes. So look at the run on `main` after a merge. To try macOS before one, start the workflow by hand on the branch (`gh workflow run ci.yml --ref BRANCH`); `CI passed` sums up its jobs, and the branch rule asks for that one name. `codeql.yml` looks for security defects. `label.yml` labels by changed files. Dependabot opens one grouped pull request a week for npm, without new major versions, and one for the actions. The actions are pinned to commits, and Dependabot moves the pins. Playwright is locked in `.github/playwright/`, apart from the package. The versions of actionlint and zizmor stand in `ci.yml` and are moved by hand.

**What no file can switch on.** `tools/repo-settings.sh` shows the GitHub settings, and `--apply` sends them: the branch rule in `.github/rulesets/main.json`, the labels, private security reports and dependency alerts. It also sends `.github/rulesets/label-workflow.json`: GitHub blocks `pull_request_target` in public repositories, and this policy allows it for `label.yml` only. Change the file first, then run the script.

**The owner can pass the rule.** GitHub does not let anyone approve their own pull request, and there is one maintainer, so an admin may push to `main` directly. With a second maintainer, set `bypass_mode` to `pull_request` or remove the bypass.

**Before you start CI or merge for someone else:**

1. Read the diff before you start CI for a first-time contributor. CI runs their code; it has a read-only token and no secrets. Keep both true.
2. Read a skill text like code. It tells an agent with the user's rights what to do. Look for a sentence that widens what the agent may do without asking, and for hidden characters or comments.
3. Read every line when the label `review: security` is set.
4. Run `npm run lint` on your machine with `tools/private-terms.txt`. CI does not have that list.
5. `label.yml` has a write token. Never add a checkout of the pull request, or a step that runs its code.

## A team when the sources need each other, and a hint for a cut-short prompt (6.9.1, 2026-12-24)

Two remarks of the owner on 6.9.0: research felt forced into an agent team, and a lead who hands out work in two lines gets poor work back.

**What was there.** `front.md` told the lead to put one agent on each source, as a team, for every request. "Look yourself first" stood only in `clarify.md`, a file that a clear request skips. `team-protocol.md` made any two researchers on different sources a team. The prompt template was full, but nothing noticed a lead who did not use it. A builder's mission is printed by `wave mission`; a researcher's is written by hand.

**What changed.**

- The rule stands once, in `ask-sources.md` "Who looks", and goes by what is still open: the lead alone for a small change, a plain subagent for a question one source answers, a team when one source needs what another knows or they may contradict each other. The other files point there.
- `wave guard` adds a hint when a `general-purpose` agent goes out in an open wave without the request in the person's words (until Gate 2), without a place to look, or without a word about the CodeGraph index of a repo it was given. It checks only what a script can see, stops nothing, and asks the lead to send the missing part. Length is not checked: a short prompt found nearly every fact in the trial above.
- Builders and test engineers stay team members, as decided for 6.9.0.

**Tried** with an invented product and five situations, answers written down first. Two fresh agents played the lead, one with the texts of 6.9.0 and one with the new ones, one run each:

| | 6.9.0 | New |
|---|---|---|
| Who looks, right in | 5 of 5 | 5 of 5 |
| Situations where the texts said two things about it | 2 (the small change, two unrelated questions) | 1 (the small change: Q-2 was "always"); mended since |
| Prompts for the unclear request | 3, about 1,100 words each | 3, about 850 words each |
| Hints of the new hook on them | none | none |

- **The choice was right before, too.** The agent of 6.9.0 had all five situations side by side and found the exception in `clarify.md`. It wrote that `ask-sources.md`, read alone, would send agents for the one-line change. So the gain shown is one rule instead of two, not better choices.
- **A lead that follows the guide writes a full prompt.** The hint is for the one that does not. No run has shown yet that it helps.
- **Limits of the hint.** It says nothing without a wave folder, for an agent a workflow starts, or when Phase A runs in another repo (`See:` in raw.md).

## Answer first, then one stop for what is left (6.10.0, 2026-12-24)

The owner on 6.9.1: on the way to the intent the agent asks before it has understood, asks things its own research could answer, and asks the same matter again.

**What was there.**

- `clarify.md` and `lint needs` wanted a question for every guess.
- The ten areas borrowed from Spec Kit's `clarify` could end only as a question or a `LEAD assumption`, and the reviewer called an assumption nobody had asked about a blocker. The other half of Spec Kit was missing: its `specify` marks a point for clarification only when "no reasonable default exists", at most three.
- No step read the answers again with an open point in mind, or went back to the agent that had read the source.

**What changed.**

- **A3 answers first.** Each open point ends in one of three ways on its U-n line: `→ answer:` with a source, `→ assumption:` with what points to it, `→ person:` with why nothing does and what a wrong pick costs. `lint` hints at a point without an end, at a question whose point has another end, and at more than three questions.
- **One stop.** What is left for the person stands in intent.md, and the agent stops once, at Gate 1. Solo does not stop when nothing is left. A first version asked on a card during the research, before the page was written. The owner refused it: several sessions run side by side, and each interruption holds one up.
- **Never twice.** Before a question goes on the page, the lead looks at the answers of this wave and of the waves beside it. `lint intent` compares the words and names an answer or an open question that looks like the same matter. It is a hint; it does not know meaning.
- **A question is decided in one reading:** our proposal with one reason the person recognises, then the other options with what each gives and costs. About 70 words, a hint from 100. The page without its questions aims at 450 words in Vietnamese, 340 in English (600 and 450 before), a hint from 500 and 390. What was decided earlier is named in one line.
- **What the business sells, charges, pays or promises** is not read off the program. A trial run had picked the paid plan of a new feature from two precedents that disagreed.
- Solo: two fresh readers try the page also when it holds a question for the user, because then somebody decides from it.
- **Silence is no reason.** "Nobody named a limit" had been taken as a ground for "no limit". `lint discovery` hints at an assumption whose only reason is that nobody said anything.

**Tried** on three invented products with hidden answers, written by an agent that did not see the change. Each holds one or two points only the owner can know. One run each, one agent alone, solo edition, up to Gate 1:

| | 6.9.1 | New |
|---|---|---|
| First product, 1 owner's point | 0 questions, the point assumed wrongly | 1 question, the right one |
| Second product, 1 owner's point | 2 questions, one of them answered by the sources | 1 question, the right one |
| Third product, 2 owner's points | 1 question, the other point assumed wrongly | before "silence is no reason": the same. After it: 2 questions, both right |
| Where the questions stood | in the conversation, before the page was written | on the page, one stop |

- **The gain in number is small here.** 6.9.1 asked little on these products too; the owner's experience of many questions was not reproduced. What changed for certain is the place, and that no question was needless.
- **Tuned on what it was tried on.** The first two products showed the need for the rule about what the business sells, the third the need for the rule about silence. No product has tried the final text for the first time.
- The page without its questions had 547 to 593 words in three runs, against 666 to 716 before. The aim of 450 was not reached.

## Clarify first, forms after (6.10.0, 2026-12-24)

The owner: a raw request with one line, "make this request clear from the wiki and the code", gives more than the process does, though the process has a step for exactly that. It did. Measured on the three products above: that line against the first stop of the process, one run each, blind judges with the hidden answers and a copy of the program to run.

| Before the change | One line | The process |
|---|---|---|
| Points of the key told right | 39 of 45 | 35 of 45 |
| Facts about today's program that change the work, all true | 43 of 47 | 19 of 47 |
| Owner's points asked | 3 of 4 | 4 of 4 |
| The developer would start from | 3 of 3 | 0 of 3 |

**Why.**

1. **Found and not told.** Of 44 points the process's text lacked, 27 stood in its working notes, many marked "for req.md". The page for the decision shuts out how the software works, and nothing else went to the person or was complete enough for the next step.
2. **Never looked for** (17, mostly traps in the code). The clarifying step ran only for requests that read as unclear, and the intent step forbids thinking about a solution. So nobody put the request into today's program to see what breaks.
3. The research began with forms: five search cells per unknown, ten areas, questions in files.

**What changed.**

- `clarify.md` is one prompt, given to every request before any other guide or form: what is each ask, which rules hold, and what happens when it is put into today's program with real data. Only a small fix whose cause is known skips it.
- `needs.md` holds everything that was found, each thing once, the worst trap first, with whether this change deals with it. The person gets it together with `intent.md`. `lint needs` hints when an ask to build does not say what breaks or when it is done.
- `discovery.md` only looks for gaps afterwards. The five cells are asked for only of what stays open.
- `intent.md` keeps its six sections and its length, and now tells what today's program will do to somebody if nobody deals with it.
- `req.md` starts from `needs.md`; `lint req` hints at rules and traps of it that no line cites.

**After the change**, the same three products, and a fourth (d) that nobody had seen while the text was written:

| | One line | The process |
|---|---|---|
| a, b, c: key rows right | 40 of 47 | 41 of 47 |
| a, b, c: facts about today's program | 24 of 50 | 47 of 50 |
| a, b, c: owner's points asked; needless questions | 3 of 4; 2 | 4 of 4; 0 |
| a, b, c: the developer would start from | 0 of 3 | 3 of 3 |
| d: key rows right, wrong, absent (18) | 15, 1, 1 | 16, 1, 0 |
| d: owner's points asked | 1 of 2 | 1 of 2 |
| d: the owner decides better from; the developer would start from | 0; 1 | 1; 0 |
| Tokens for one run | 115,000 to 134,000 | 231,000 to 292,000 |

The facts are counted anew by each judge from both texts together, so the second table's 50 are not the first one's 47.

- **On the unseen product the lead is small.** The developer preferred the plain answer: one page with file and line at each rule, against 4,200 words with numbered sources at the end. So `needs.md` now has the source at the end of its line.
- **Both guessed the same owner's point wrong** (goods reserved without a deposit). The process had seen both sayings of the owner, pulling apart, and picked the one it found stronger. The rule said that such a clash points to nothing, and it was not enough. `→ assumption` now names what speaks against it; a run with that wrote "none, that is about something else". So the words are quoted, in `discovery.md` and beside the assumption on the page, and `lint discovery` hints at it. That last wording is not measured: a further round on the same product would only fit the text to it.
- **The reviewer is worth its cost.** The runs had none. A Business Analyst with the page of product d found four blockers the author had missed, two of them written rules in the wiki that speak against an assumption on the page. 202,000 tokens, five minutes.
- **It is not cheaper.** The guide is still about 19,000 words for the lead to read.
- Limits: one run for each cell, one agent alone in place of the team, invented products, the plain runs of a to c reused from the first round.

A note on the tests: the clock of WSL2 can step back by more than half a second, so two install tests that sorted backups by time failed now and then. They find the new backup by comparing the list before and after.

## One flow, as deep as the feature is big (6.10.0, 2026-12-24)

**Cause.** The route was chosen by "small" and "no UI". A wrong label or a new filter became a wave: about 18 files and 34,000 words of guide in solo, about 30 files and 11 reviewers in enterprise. Only a fault with a known cause was light work, 2 files. In 42 real briefs 36 were waves; about 3 of them were simple. All six smaller waves that were looked at had been sent back once by a reviewer, so light work with something new in it keeps one fresh `qa-engineer`.

**Change.** Every request takes the same steps: intent, prototype, plan, build, test, hand-over. How deep each goes follows from four counts taken from the code once the request is clear: what the feature **adds**, what it **changes**, how many places it **reaches**, and who loses what when it is **wrong** (SKILL.md "Routes"). They stand in the `Size:` line of task.md; `brief.mjs` hints when it is missing. This is no return of S/M/L: there is no sum and no tier, each count names the steps it makes deeper. `direct` is the name for work with four small counts; `direct.md` holds its steps. The spec falls away there, the plan does not (the owner: "not in the dark"): ten lines before the first line of code. In enterprise the PO says yes once, and a changed value with nothing left to decide is a wave without Phase A.

A light job writes `Changed so far:` when it starts to build and `Done:` when it is handed over; `wave list --open` names one that has the first line and not the second.

**Tried** on a small invented shop program, one run each, with an earlier wording (five conditions, no plan step):

| Request | Went | Result |
|---|---|---|
| A search box on the order list | direct | 326 s, 149,000 tokens, 35 lines of code, one test. The fresh QA found two faults in odd inputs; the same test was made stricter, none was added. Tried again by hand: every way of typing a name or a number found the right orders |
| 15% off for groups of 30 and more | wave | The one-line change made an order that was already paid drop by 90,000 when its date moved. It was found before any code |

And two more with the four counts and the plan step:

| Request | Counted | Result |
|---|---|---|
| Another word for one order status | adds 0, changes 1 word, reaches 4 places, nobody loses anything | direct: 126 s, 141,000 tokens, one line of code, no new test, three lines tried. Each of the four places was opened; the stored key stayed |
| The customer's phone number as a column in the order list | adds 1 column, changes 0 flows, reaches 1 screen, nobody loses anything | direct: 214 s, 138,000 tokens, three lines of code, no new test, three lines tried. The picture made before the code showed that the table gets too wide on a phone, and the person was told |

**Not measured:** enterprise; a real project; how often light work turns out bigger on the way. A light job reads far less guide than a wave, but still costs about 140,000 tokens.

Similar advice elsewhere: BMAD ("Use the smallest amount of process that safely fits the change"), Kiro's quick spec, OpenSpec, Claude Code's best practices.

## When the process starts by itself (6.10.1, 2026-12-25)

**Cause.** The CLAUDE.md block of 6.10.0 said "Every change starts with `task-brief`". A wrong letter on a button loaded the skill. Up to 6.9.1 the block named only new features and changed behaviour.

**Change.** One sentence with the trait that makes the process worth its cost: building the wrong thing would be expensive. It says "start it yourself, unasked", because the person rarely names a skill, and it gives four signs, no list of things being added. What the skill already says (approvals, what skips Phase A, packs) left the solo block.

**Tried** on 27 invented requests for a web shop, each labelled before the first run; a fresh agent without any other CLAUDE.md said what it would do first. 16 were plain cases, 11 were made to be hard: vague but short, or a new table that is fully described.

| Wording | Plain: small work pulled in | Plain: work missed | Hard: small work pulled in | Hard: work missed |
|---|---|---|---|---|
| 6.10.0, "Every change starts with" | 16 of 18 | 0 of 14 | not run | not run |
| "Only when it adds a screen, table or flow, changes a rule, …" | 0 of 18 | 0 of 14 | 2 of 12 | 4 of 10 |
| One trait, four signs (this one), solo | 0 of 9 | 0 of 7 | 0 of 12 | 0 of 10 |
| The same with the line about the PO, enterprise | 0 of 9 | 0 of 7 | 0 of 6 | 0 of 5 |

The list missed "this screen is hard to use, improve it" and "the customer says the list lacks information": nothing on it is about a request that is not clear.

**Not measured:** real sessions. The agent saw all requests of a set together and said what it would do; it did not do it. The two descriptions below.

**Second cause, found just before the release.** Claude Code picks a skill by its `description`, whatever CLAUDE.md says. `task-brief` called itself the "intake step that runs BEFORE any build/test skill", and `feature-wave` named "build feature" as a trigger. Both now name the same four signs and say that a clear change or fix, also a small new feature, is done directly. `task-brief` has an early way out as well: clear and cheap to put right means no brief and no `.wave/` folder. In the enterprise edition the PO still says yes first when people will see something new.

When one of the three places changes (block, two descriptions), change the others with it.

## Testing something that is already built (6.10.1, 2026-12-25)

**Cause.** `/acceptance-testing` ran the whole process of a wave for any request: cases in YAML, an independent review, defect files, an HTML report. Measured against the plain request "test this like a user would", with planted faults in three small invented apps and in a real open-source app of about 15,000 lines:

| | Plain request | Former process | An earlier one-page version |
|---|---|---|---|
| Small apps: faults found of 48 (two sets of 24) | 46 | 44 (23 + 21) | 47 |
| Small apps: per app | $1.25, 5 min | $6.32, 22 min | not compared |
| Real app: faults found of 18, mean | 13.0 (four runs) | 12.3 (three runs) | 13.0 (three runs) |
| Real app: other real faults, mean | 21.8 | 25.7 | 24.7 |
| Real app: false reports | 0 | 0 | 0 |
| Real app: per run | $5.90 | $25.18 | $6.93 |
| Real app: kept tests catch 11 old faults, one at a time, three runs | keeps none | 26 of 33 | 26 of 33 |
| Real app: false alarms on the clean release | | 2 | 0 |

The catches on the real app were counted by line of output. By test, as a person sees red and green, all 26 of the one-page version turned another test red; of the former process 3 of 26 did, because many rows share one test and that test was already red for another fault.

Of the 44, designing the cases brought 37 for 6% of the cost, free use 5 for 11%, the review of the cases 2 for 44%; defect files and the report none for 8%.

**Change.** Without a wave one agent follows one page: know the rules, use the app freely, write a table of checks, make it one test file, report. The former process moved to `process.md`. It is used with `--wave`, and when somebody needs the documents.

**Tried** six times, twice on each small app, 8 planted faults each; then the kept test file ran against 8 other faults, one at a time, as a later version would bring them:

| | Found in the app, first set | Kept tests catch later faults | Per app |
|---|---|---|---|
| Former process | 23 of 24 | 21 of 24 | $6.32, 22 min |
| New page, first wording of the table step | 23 of 24 | 14 of 24 | $1.42, 6 min |
| New page, this wording | 23 of 24 | 16 of 24, one false alarm | $1.45, 5 min |

So the new page finds as much and is about four times cheaper and quicker, but **the test file it leaves is weaker**. Two causes seen: the row was not in the table, and the row was there but the test added a filter that hid the fault (now one sentence in step 4). Both wordings were written by somebody who had seen what earlier short versions missed, so the last two rows are flattering.

**Since 6.11.0** (from the kept tests of the real app: three reported faults had no check that showed them, two checks were alarms about nothing): every reported fault has a check of its own, a remark gets none. `pw-setup.sh` no longer lets Playwright remove the browsers of other projects; it did so once during the measurement.

**Not measured:** these last sentences of step 4; this page itself on the real app (the one-page version there was an earlier one, without the table); a job or a command line; a second model. Not tried: a subagent that writes the table from the documents while the lead uses the app.

## Drawing only what nobody can see yet (6.12.0, 2026-12-25)

**Cause.** Once Phase A ran, every screen was drawn: `storyboard.json`, the generated page, a click-through and up to three rounds of two reviews, 25 to 85 minutes in the waves looked at. The owner asked for a way to skip it that is decided by a method: not "the screen is simple", but "the product has all of it already". A new screen can qualify, a single button may not.

**What others say.** Three web searches found no checklist with authority behind it. What they agree on: start from the patterns that exist and find where they fall short ([MUI](https://recipes.mui.com/blog/guide-to-design-system-aligned-prototyping), [Wikimedia Codex](https://doc.wikimedia.org/codex/latest/contributing/designing-new-components.html)); a prototype answers the question whether people can use it ([SVPG](https://svpg.com/product-risk-taxonomies)), so with nothing unknown there is nothing to ask; "almost fits" is not reuse. The five questions of `from-existing.md` are our own summary of that.

**Change.**

- `req.md` has a table "Đã có sẵn ở đâu": per screen, where layout, controls, way of working, way in, out and back, and states exist today. `lint req` decides from it which screens are drawn. It refuses a missing part, a code line that is not there, a component name that the cited file does not hold, and a `chưa có` that does not say what is missing. Without the table everything is drawn, as before.
- One reader for all scripts: `parseReq` in `req-read.mjs`, typed in `src/screens.ts`, bundled into `phase-a`, `brief`, `wave` and `qa`. The drawing scripts see only the screens to draw; a rule that stands only on the others needs no drawing.
- Nothing to draw: the stamps say `prototype.html none`, and that is accepted only while the table leaves no screen to draw. The two reviews stay: 93 of the 117 findings about wrong or missing rules in the replay below came from the requirement review, not from pictures.
- A screen nobody drew keeps its `P-` id through spec, plan, mission and test plan, so no state is forgotten. It has a test case but no walk.
- `wave mission` prints the places and the builder's instructions (`from-existing.md` between its `builder` marks), `wave start` prints them when the lead builds itself, `wave stage-check` prints the list for the QA engineer.

**Replayed** by one agent on five earlier waves, 38 screens, precedents looked up in the code as it was before the work:

| | Screens | Only a picture showed it | of these blockers |
|---|---|---|---|
| Would be built directly | 15 | 11 things, all cheap to repair after the build (wrapping, a notice, a cut-off column) | 0 |
| Would be drawn | 23 | 58 | 6 |

No wave would have gone without any drawing; the new product without code would have drawn all of its screens. No person changed anything because of a clickable prototype in any of the five. The replay changed the questions: "way in and out" decided no screen, while two of the six blockers were about coming back, so it asks for that now; states ask for meanings the product never showed; a control has to be used for this job; a part several screens miss is drawn once (`vẽ ở <screen>`).

**Limits of the replay.** One reader, who knew the review findings. Two of the five waves are runs of the same request. Their host product has no code in the repo.

**Tried once, on a copy of a real product, with an invented request** (days on which a place is closed: list, form, delete, and a month view with dragging).

- A fresh lead with the guide only: about 28 lookups, 4 minutes. Four screens built from what exists, the month view drawn. The lint passed on the first run, yet two citations pointed at the wrong line: it warns about those now. What it had to guess is repaired in the guide (one row is enough for a screen that is drawn; what the product does everywhere wins; what to do when the program cannot run here).
- A fresh engineer with the printed mission only: three screens in 10 minutes, no type error, the product's own frame, table, dialog and button order, no new colour or control found in the diff. It named what req.md left open (order of the list, limit of a text, an icon) instead of hiding it. Repaired after it: a component private to another screen is exported, not rebuilt; markup without a component is written the same way; where to report a missing part; faults inherited from the other screen go under `Open:`.

**Not measured.** A whole wave with it; the repaired wording; the new screens in the running product (the pictures came from a static page with stubbed data); time saved, since the same request was not also done with a prototype.

## Less waiting after the build (6.12.0, 2026-12-25)

**Cause.** The owner asked for a flow that runs in several sessions at once, as fast as it can be with as few mistakes as possible, and wanted no new guards against sessions meeting in one folder. One agent measured 12 earlier waves from their transcripts (five private projects, 3,210 active minutes; roles read from agent names, labels set by hand, about ±10%).

| Where the time went | Active minutes | Share |
|---|---|---|
| Before the build (intent, requirement, prototype, plan) | 437 | 14% |
| Build | 1,723 | 54% |
| After the last builder handed over | 1,050 | 33% |

Inside four of those tails (769 minutes): running acceptance suites 288, the audit or tester on the running product 222, repairs 120, code and security review 12, documents and ledger 14, pictures 8. In the longest one 147 minutes of acceptance runs found no fault of the product, only faults of tests, and most cases ran twice; reviews and the audit found the real ones.

**What did not matter.** Reviews of something that had already passed looked like the obvious waste: 47 in those waves, 45 of them classified. In 15 nothing of the stage had changed, about 6 minutes in all; 30 followed a real edit. Refused commands: about 69 minutes, a median below one minute each. The second round of the plan review stays: it found a new blocker in 4 of 9 cases, at about 2 minutes each.

**Change.**

- `qa.mjs start` notes what a result depends on, one hash per file: the files the stages own or read, a file this wave changed without declaring it, the environment named by `--env`, everything the tests can load from `.qa/` (all files there except what runs and people write), and each case's test. The final run takes over a pass while none of that has changed, says what is left to run or which file moved, and marks what it took over in the report. P0 cases always run again on the delivered build. A point that failed once on these files is run again too.
- In the last stage the test engineer runs the other cases beside the stage check, so that a red one joins the same repair round. `wave start` prints the call of the test engineer, to be sent with the builders' calls, `wave next` lists it while the cases are missing, `wave stage-check` prints the message to run them, and a reopened session names the open work. Until 6.11.0 a sentence in SKILL.md was all that asked for it before `wave verify` refused: in the two waves of 25 December the cases came 37 and 54 minutes after the build had begun, and the second wave, still open, has no test run.
- `wave stage-check` gives a later round the change since the last one. The audit always runs its P0 cases again, and everything when the environment is another one than in the round before.
- Ledger rules 5: a build is bound to the part of the plan that concerns its stage. A line in the Change log, a note of a limit or an edit to another stage makes nothing stale. Waves that are open keep their rules.
- `wave verify` prints the stages that can start now. The guide says: collect the findings of one build, repair, then run the full check once; report first, clean up after; ask for choices of look before the build.
- A session that read the lessons or the living spec some time ago no longer writes over what another one added since: both read again before they write and join the changes. One and the same rule changed twice is refused, with both versions named, and so is a rule edited by hand in between: each merge notes the rules before and after it in History; an EDIT of a lesson goes to the line whose words it shares, and when that is not clear both lessons are quoted. Two sessions that write the lessons in the very same moment can still lose a line (one of eight in a trial with eight at once, none in 25 trials with two).

**Read again before the release** by three agents (Fable 5.2) with one page of background each: the owner's words, what was changed, what is known and how well, five doubts of the author. One looked at the whole flow, one tried to break the scripts, one used the prototype method on a real product. They wrote alone first, then answered each other. Every fault below was run again by the author before it was repaired.

| Found | What was done |
|---|---|
| A pass was taken over although a helper, a hook or a tag on a group of the test had changed, or the environment | the list of what a result depends on, above. In a last round the same expert still got past it with a page object in a folder of another name and with a flow whose tests run in series: no folder is named any more, and such a file counts as one test |
| The script wrote `Verdict: PASS` for a security review after the file with the access rule had changed in another stage | carried-over reviews are gone. They had saved about 6 minutes in 12 waves |
| An EDIT of a lesson could replace the lesson next to it | the words decide, not the number |
| "không tìm thấy …" in the table counted as "exists"; "Không có quyền" as "missing" | missing is a row that names no place or begins with a word of absence (`chưa có`, `không tìm thấy`, `none`; `không có` when the row says where was searched) |
| The mission of a screen nobody drew did not say what stands on it | breadboard row, words of the states and the path of req.md are printed, and a button that leads to a screen of a later stage says which stage |
| A table filled in without looking passed the lint and drew nothing; the `ux-designer` found every wrong row in two minutes | the lint says that PASS is about the citations only, and names the screens where one place covers everything and still differs |
| Cases other than P0 ran for the first time after everything else had passed | they run beside the stage check of the last stage |

Where they disagreed: whether to run everything and only compare for the first waves (withdrawn once the list above was tried), and what to do with a changed file that no stage owns. All of them in the list would make every edit of another session void the results; none of them would hide a real change. The edit log decides: written only by sessions that do not work for this wave, the file is named and the P0 cases meet it; anything else voids earlier results until `wave scope` explains it.

**Left for later,** as they proposed it: read the P0 result from the registered run instead of a hand-written `p0-Sn.md`; the lead's own outcome check as one P0 case; a hint when a stage waits for another although one stage would do; the words for waves before 5.3 out of the lead's guides. A lead opens about 42,600 words of guides for one middle-sized feature.

**Not measured.** No wave has run with this, so the minutes saved are not known. After a repair of a product file everything runs again; the gain there is only that red cases are known one round earlier. Not seen by any fingerprint: an app that was not restarted, rows in a database, files git ignores.

## Testing inside a wave: one test engineer, no compulsory review (6.11.0, 2026-12-25)

**Cause.** The measurement above. The review of the cases brought 3 of 88 catches on the small apps (3.4%; the bar set before the run was 10%) for 44% of the cost of testing. The process with several agents found no more on the real app than one agent did (12.3 and 13.0 of 18) and cost 3.6 times as much. What the review did do: it surely stopped four wrong expected values, and possibly 21 more.

**Change.**

- `wave verify` asks for ready cases, a clean lint, a current `testcases.md` and passing P0 cases, no longer for an approved review. A review somebody asked for still counts: while the newest one says REVISE on the cases as they are, or does not say which set it read, the stage is refused (`review_open` in `qa.mjs status --json`).
- One test engineer designs the cases, uses the app freely and runs them. A second one only for a further surface.
- A review is asked for when a wrong expected value would cost money, data or access, or when the person wants one.
- In place of the review: the author works each expected value out once more from the requirement line before a case is `ready`, and a changed `expected` names the line that asks for it. The trace chain holds the cases from the first `wave` step after they are ready; before, from the first approved review. That left a gap between the first test run and the first `wave verify`, where an expected value could be bent to what the app shows. So `qa.mjs start` now notes what each case expects, and `qa.mjs lint` refuses a line that changed or went away after a run while `changes:` got no new entry. Runs registered by an older version ask for nothing.
- Kept checks: each reported defect has a check of its own, red until the repair and green after it; a check compares what its line names, field by field, not a whole export or page; a remark gets no check.
- The rows of a data table are tests of their own (`TC-W-003 row 2: …`). The guide used to put them all into one test, where a row that is red for a known defect hides a new fault in the next: seen by test, 23 of the 26 catches of the former process were hidden that way. `qa.mjs collect` counts rows named in a test's title too, and calls a case with one failing row `fail`; it used to call it `flaky`.

`testcases.yml` stays, also for one agent: designing the cases brought 37 of 44 faults for 6% of the cost, and the wave's scripts read it.

**Known weak spot.** On the small apps the kept tests of the one-page way caught fewer later faults than those of the former process (16 of 24 against 21 of 24; an earlier one-page version 36 of 48 against 43 of 48). On the real app both caught 26 of 33. That is why a wave keeps the table of cases and the coverage check of `qa.mjs lint`; whether they close the gap for one agent was not tried.

**Tried:** a fresh agent in the role of the lead read the guides of the solo edition and said what it would do. It called one test engineer, continued the same one for the run and asked for no review. It found places where the guides disagreed: when to ask for a review, who files what free use finds, how the lead overrules a REVISE. Those are repaired here.

**Not measured:** a wave tested this way. Not known: how often a wrong expected value now gets through; the QA engineer's own look at every stage and the person's trial are what is left to catch it. If one does, put the case here before bringing a compulsory review back.

## Fewer test cases, cut by use (6.10.0, 2026-12-24)

**Cause.** Nine real test folders held 1,079 live cases for 228 criteria: 84 to 175 per wave, 4.7 per criterion, 56% of them P0. Nothing was doubled word for word; the same behaviour was told as an ask, a criterion, a rule and a screen, and tested on the API and again in the browser. The guide asked for it: one case per scenario, a negative case per P0 criterion, "covers more than 3, split it", "more than 12 steps, split it", and a review that could only add (one set grew from 137 to 175 in nine rounds). No case had come from a defect. What overflowed after a repair was running again: 2,644 case runs, 39% of them a pass after a pass, because every fix ran all P0 cases.

**Change.** Cases are cut by how the feature is used, not by the list of items: flows from start to end with their checks on the way, one table per rule with values, the old flows the change can reach (test-design.md §4). Mostly three to ten for one feature. Each case, row and check has to name the wrong build that only it would catch. The review cuts first. `qa.mjs lint` asks for a reason above 12 cases and never for more of them. After a defect the test that should have caught it is corrected; a new one comes only when none covers the behaviour, red on the broken build and green on the fixed one. A repair runs the failed cases and their neighbours; everything runs once more on the final build.

Two gaps this would have opened are closed by script: a row that nobody ran is no pass (`collect` counts the steps named `row 1`, `row 2`, …; counting every step let one row with steps of its own pass for three), and a failing case of a P0 criterion stops the hand-over whatever its own priority.

**Measured** on one invented feature (extending a rental; seven criteria, nine approved rules with 15 scenarios). One Test Engineer per guide, one run each; one blind judge with 26 wrong builds, 18 written before the sets existed and 8 by the judge before opening them. By reading, not by running:

| Guide | Cases | Runs of the final set | Wrong builds caught | Cases adding nothing |
|---|---|---|---|---|
| Before | 36 | 56 | 26 | 4 |
| One case per behaviour (first repair) | 11 | 29 | 24 | 0 |
| By use | 7 | 24 | 26 | 0 |

The judge would automate and keep the seven, and would rather have the 36 on the day of a release: there each red case names one behaviour. Reading the sets, the judge saw six more wrong builds that only some of them catch; the seven missed four of those, so "the middle of a range" and "something half done" were added to the list of what often breaks. That addition is not measured. Designing cost about the same in tokens with each guide (210,000 to 224,000).

**Replayed on paper** on two real folders, by the analyst who knows them; a defect counts only when the check follows from what was known before it was found:

| | Cases | P0 | Real defects a check would show |
|---|---|---|---|
| A (seven features) | 175 → 30 | 55% → 33% | 23 of 28, all four serious ones |
| C (five features) | 84 → 23 | 35% after | 8 of 10, two of three serious ones |

Of the seven lost, five are trivial: four with no requirement line behind the expected result, one missing note. The other two gave §4 two sentences: a refusal flow goes on until the person has got past it, and one refused value is tried on the screen when the screen has an input of its own. An earlier replay of the first repair claimed 28 of 28 and 9 of 10; it did not ask what was known before the defect, so it does not count.

**Not measured:** a whole real wave designed and run this way; a second designer; the two added sentences.
