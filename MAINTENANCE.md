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
   - Writers deny `Agent`, `Workflow`, `ScheduleWakeup`, `CronCreate` and every MCP tool (`mcp__*`).
   - `maxTurns` caps every long-running role.
3. Check `team-protocol.md` and `autonomous.md` against the Agent Teams and workflow docs: how each is enabled, its limits, and its fallback.
4. Run `npm pack --dry-run`. Its `prepack` step builds both editions, lints them, and runs the CLI tests and the installer tests. On a Windows machine, run both suites natively too: copy the repo to a Windows folder (not a `\\wsl$` share), put Git Bash first on PATH, then run `npm install`, `npm run build` and `npm test`. Two 5.0 defects showed up only there.
5. Run the task-brief behavioral evals with a cost cap:
   `claude plugin eval ~/.claude/skills/task-brief --allow-tools Bash Write Edit --no-publish --runs 1 --max-cost-usd 5`.
   Keep a rule only while the with-skill arm beats the without-skill arm.
6. Set `maintenance.claude_code_checked` and `maintenance.checked_on` in `base/skills/feature-wave/policy.json`. Bump the version in `package.json`, then publish.

## Claude Code features this package depends on

| Feature | Used by | Risk if it changes |
| --- | --- | --- |
| Subagent frontmatter (`tools`, `disallowedTools`, `maxTurns`, `autoCompactWindow`, `effort`, `omitClaudeMd`, `model`) | `base/agents/*.md`, `core/agents/*.md` | An unknown field is ignored silently, so a tool limit can be lost without an error. |
| MCP patterns in `disallowedTools` (`mcp__*`) | Writer agents | Writers could gain email, payment or other side-effect tools. |
| Agent Teams (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`, interactive only; `CLAUDE_CODE_ENTRYPOINT` starting with `sdk` is print mode) | `wave mission` for two or more builders, `team-protocol.md` | Named spawns change meaning; the fallback is ordinary subagents. |
| Dynamic workflows (`Workflow` tool: `scriptPath`, `args`, `agentType` with `schema`; the run file with `result`) | `workflows/stage-check.js`, `wave stage-check`, `wave route --workflows-available` | Availability depends on plan and settings; the fallback sends the same missions as ordinary Agent calls. |
| `SendMessage`, `ListAgents`, task notifications | `team-protocol.md` | The roster check falls back to STATUS and handoff notes. |
| Skill frontmatter (`allowed-tools`, `disallowed-tools`, `argument-hint`) | The three `SKILL.md` files | Tool approval prompts can come back. |
| `hooks` in skill and subagent frontmatter | `scripts/wave-guard.sh`, called by `feature-wave`, `acceptance-testing` and 11 agents; `wave.mjs guard` on `AskUserQuestion`, `Agent`, `SendMessage` and `Workflow` in `feature-wave` | The guard goes silent. `wave verify` still refuses the same files and a skipped test task; questions are held back by the text only. |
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
- **Each copy of the intent could drift.** After Gate 2 the spec, plan, tasks and test cases are written by agents from the approved files, and the scripts only checked their form. An intent-reviewer now compares spec and plan with task.md and req.md (mission fidelity), citing the files' fingerprints, before the build and after any change to them.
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
| Agent file frontmatter | That agent's tool calls and its end | Everything else |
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
- **It was not missing CLAUDE.md.** Asked on running agents: builders and reviewers have CLAUDE.md; `wave-researcher` leaves it out on purpose. The gaps were ours: read-only reviewers were told to use CodeGraph and had no tool for it (now `mcp__codegraph__codegraph_explore`), and `mcp__*` keeps builders from an MCP wiki (kept: it also keeps them from mail and payment tools; the lead sends the question through `general-purpose`).
- **Text alone did not hold it.** The rule "look it up first" was there. The hook makes the lead write down what kind of question it is and where it looked.
- **A script that cannot run is no reason to leave out its step.** A wave could not start a script and dropped the acceptance tests with it.
- **Forbidding tests is often right, saying nothing about it is not.** 26 missions in local logs told an agent not to run tests, most of them because another run had the machine. The mission must now name that run.
- **Sequential by layer.** A wave over three repos built backend, then AI, then frontend: `--after` waits for the whole stage, and nothing asked why. The guide said "wait only for the contracts"; now `check-spec` asks for the reason and `wave start` names what else can start.

## Which mechanism does which job (6.1.0, 2026-12-22)

- **Building with two or more people is an agent team by default** (a decision of the user, who saw teams work well). Until now it was opt-in and no ledger showed one in use. Tried on a two-person stage in the desktop app: backend and frontend worked at the same time, found the same gap in the contract, agreed the text in a few messages and sent it to the lead. Both sent it, so the mission now says who does.
- **The stage check is a workflow, building never is.** A check has fixed steps and must not lose one; a build needs an owner per file, a handoff and talk. `wave stage-check` picks the checkers and writes each mission to a file, so the lead passes on paths and cannot reword a mission.
- **The script works out the verdict** from the findings. A second agent may refute a finding only with a place in the code, and the refuted ones stay in the report.
- **One failed build is one repair round.** Review and audit now always run on the same build; counted per report, two failures of one build would have spent the whole repair limit.
- **Teammates:** hooks and `maxTurns` of a definition are not documented for them, its `skills` do not load, and a resume stops them. `wave verify` stays the check that holds.
- `node --test <folder>/` fails on Node 22; use a quoted glob in missions.

## Resuming a wave (6.2.0, 2026-12-22)

- **What the lead had to write by hand was not written.** In two real waves the roster in STATUS.md was empty and the stage log held one line, while the builders' own handoffs were there (12 in one wave). `wave resume` only told the lead to compare the files. So the script now reads them: task lists, handoffs, the owners' files and the latest reviews (`src/wave/resume.ts`).
- **A handoff file serves all stages of its owner.** One older than the start of the stage says nothing about it.
- **A finding belongs to one owner:** the one it names, else the one whose file it names first. Matching any file blamed the backend for a page bug whose evidence mentioned the API.
- **Lost for good with a closed session:** the members' memory and messages. Hence the `Agreed with` line, and the list of files changed after the last note.
- **Hooks tried in real Claude Code (2.1.354, scripted local model):** a workflow with a builder role and a mission that forbids tests are refused (the mission only warned about since 6.2.1), a review workflow runs, and the skill text shows the open waves. Question cards do not exist in print mode, so that hook was run by hand only. The guard watches new-layout waves only.
- The open waves reach a new session twice: a line in the managed CLAUDE.md block, and the skill text itself, which runs `wave list --open` when it loads.

## The start pages stay short (6.2.0, 2026-12-22)

README.md had grown to 6,500 words with table cells of up to 570 characters, and the picture of who does the work was only in REFERENCE.md. The owner of the project found it hard to read. Now `README.md` (enterprise) and `SOLO.md` answer: how to start, how a wave runs, what a person decides, how the files hold each other, then one section per flow. A flow section always has the same parts: the question it settles, the picture, its files, how the agent gets there, the method behind it with its source, the figure `challenge-*` that shows who tries to prove the work wrong, how the gate is passed. The figure shows the mechanism, the text gives the grounds. A change to a reviewer mission or a round limit changes its `challenge-*` figure (`contest()` in `tools/skill_page.cjs`). Name a source only when the skill really uses the method; otherwise write "Our own rule". Everything else is in `docs/guide/`: steps, checks, install, background. A new rule or command goes into the guide page it belongs to; a start page changes only when what a person does or sees changes. Both start pages have the same sections: change both.

`README.vi.md` is the Vietnamese `README.md`: same sections, same order. Change both in one commit. Its pictures are drawn by `tools/skill_page.cjs` into `docs/images/skill-page/vi/` from the English ones and the word list `tools/figures.vi.txt`; the script stops when a changed picture has words without a translation. Terms stay English in the page and the pictures (Intent, Requirement, Spec, Plan, Build, Verify, Gate, lead, builder, reviewer, auditor, blocker, finding, stage, handoff); only the explanation is Vietnamese.

## A guess warns, a fact blocks (6.2.1, 2026-12-22)

- **The hook read words and refused.** `heldTest` looks for a ban near a test word. It refused 11 of 13 harmless sentences written to try it, "Never skip tests" among them, and let 5 of 7 real bans through. On 3,058 real missions it would have refused 14, at least 9 of them wrongly. It now warns, and the ban must be about the test itself.
- **Nothing is lost:** `wave verify` refuses the stage when its checks did not run, whatever the mission said.
- **For each new check:** block only when the script is certain and no later step catches it in time. A guess warns. A check that blocks often and finds little becomes a warning or goes.
- The warning reaches the lead beside the result, after the mission went out. So it says what to send now, not to send again. Seen in real Claude Code 2.1.354 with a scripted local model: the agent started, the lead read the warning, "Never skip tests" gave none.
- Kept as they are: a builder role in a workflow is refused (a decision of the user: teams build), and code review runs on every stage. No old wave had both a review and an audit for one stage, so there is no number yet for what review adds. Compare them after a few waves.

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
