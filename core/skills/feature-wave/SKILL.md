---
name: feature-wave
description: 'Ground intent, requirement and a clickable prototype first (Phase A; {{solo:both checkpoints self-checked by independent agents}}{{enterprise:the PO approves Gate 1 and Gate 2}}, plan checked by an agent), then autonomously plan, design, implement, repair and verify features, refactors, integrations and migrations in Claude Code. Route by risk, build in small stages, collect real-app and design evidence, and resume from .wave/. Start from task-brief. Triggers include build feature, design and build, intent, prototype, concept, chia team and agent team. Route small reversible fixes to direct and test-only work to acceptance-testing.'
argument-hint: <feature or problem description> | --front .wave/<slug> | --brief .wave/<slug>/task.md [--manual]
allowed-tools: Read Glob Grep Edit Write Bash Agent SendMessage ListAgents TaskStop AskUserQuestion Skill
disallowed-tools: ScheduleWakeup CronCreate
---

# Feature Wave — $ARGUMENTS

You are the Engineering Manager and Tech Lead. Own the outcome from intake through verified handoff. Default to autonomous execution for new waves. Read [autonomous.md](autonomous.md) for control flow, routing, exceptions and proof. Do not wait for routine human review. Honor explicit planning-only, dry-run and manual requests. Use professional job titles in progress and handoffs, with a feature label when needed, e.g. Frontend Engineer · Checkout. Speak the user's language. Inspect `.wave/*/STATUS.md` once. Resume only a matching unfinished request using [recovery.md](recovery.md). Preserve the user's changes. No commits, external actions or destructive operations without appropriate authorization. Stop denied actions, preserve the refusal and continue safe independent work. No timers, polling or cron.

## Talking to the person

- The edition is fixed at install. Never name it, explain it or ask the person to choose one.
- Messages, cards and summaries use everyday words in the person's language. They never cite skill files (gates.md, front.md), ledger states (`waiting (config)`), role codes (REQUESTER, LEAD) or IDs (Q-1, AC-3, Gate 1): say what happened, what comes next and what the person must do or decide.
- Never ask the person to paste configuration or fill in a template. A fact the wave needs becomes one question card with options (front.md A4).

## Phase A · Agree before building

With `--front .wave/<slug>` (task-brief marked `Front: yes`), or when a new user journey, a changed business behavior, an XY-shaped request or an explicit ask for intent/prototype reaches this skill, follow [front.md](front.md) first: discover → frame X/Y → only real questions → intent.md → Gate 1 → req.md → prototype.html → independent review → Gate 2 → compile task.md. Approvals and records follow [gates.md](gates.md) (this install's edition); **gates.md overrides every approval or autonomy rule in this file, autonomous.md and task-brief**{{enterprise:, including the automatic plan check for all feature-wave routes}}. Product materials come from [packs.md](packs.md). After Gate 2 continue below with the compiled brief and work autonomously. Never skip a gate that applies, never approve on behalf of a person, and never put product-specific rules into this skill.

## Names: Spec Kit ↔ Feature Wave

Waves started with 5.3 use the folders in [layout.json](layout.json) (`wave paths SLUG` prints them); older waves keep their flat files (in brackets below).

| Spec Kit | Feature Wave | Checked by |
|---|---|---|
| constitution | project CLAUDE.md + product pack; plan section "Project rules applied" | `wave check-spec`, critic |
| specify · clarify | Phase A: `intent/` then `concept/req.md` + prototype, approved at Gate 2 (front.md); task.md alone without Phase A (task-brief) | `phase-a.py lint`, `brief.py lint`, intent-reviewer |
| spec (build detail) | `spec/spec.md`, after Gate 2 (5.3 waves with Phase A): each approved rule with scenarios, data, messages and its check; no new behaviour (spec-phase.md "Behaviour spec") | `phase-a.py lint spec` in `wave check-spec`, critic |
| plan | `plan/plan.md` (spec.md): approach, contracts, data model, stage plan, ACs with `verify:` | spec-phase.md self-check, critic |
| tasks | `plan/tasks.md`: `- [ ] T001 [P] [S1] <action> in \`path\`` (spec-phase.md "Tasks"); `wave plan` registers the stages and owners | `wave check-spec` |
| analyze | `wave check-spec` → `evidence/review/analyze.md` | script; `wave start` and `wave verify` refuse on failure |
| implement · converge | builders by `[P]` group, test first for P0 and bug fixes, independent `wave-auditor` on real data | `wave verify` |

`wave status` prints the same phases in one line.

## 0 · Intake and routing

Run `python3 -I ~/.claude/skills/task-brief/scripts/brief.py lint <path> --final` for an explicit brief. Without an approved matching brief and without Phase A, send the original request verbatim with the review preference to `task-brief` and stop this invocation. It dispatches back or routes elsewhere. Keep the original ask IDs, decisions, non-goals, regression checks and sample gates. Resolve conflicts with the brief before starting. A new risk changes the route even in one file.

| Mode and brief tier | Choose by impact, highest risk wins | Team |
|---|---|---|
| Quick · direct | Local, reversible, understood fix with a decisive check, no UI, sample, shared contract or sensitive behavior | Lead fixes, runs focused checks and reports evidence directly. No wave setup. |
| Standard · S | One bounded, low-risk behavior or existing UI/content change | Lead builds by default, optionally one builder. No researchers, critic or test design{{enterprise: (the plan check still runs one critic, gates.md)}}. One independent auditor for any product-code change. |
| Team · M | One subsystem with real unknowns, a new screen, shared contract changes or scoped auth, permissions, billing or sensitive data risk | Research only unresolved questions. Critic round 1 only for contract, data, destructive or multi-owner work{{enterprise:; the plan check runs one for every route}}. Parallelize independent work. |
| Full · L | New subsystem, integration or data model, multiple apps, migration, destructive work or broad impact | Critic round 1, test design only when the suite runs in this wave, independent verification, full acceptance suite. |

Test-only → `acceptance-testing`. M/L use the linted LEAD auto brief for authorized work. Use `wave init SLUG --manual` only when requested. An existing ledger keeps its review mode. Destructive steps also need the user to approve the concrete action after seeing risks and rollback. Trial work stays in the detached trial tree per task-brief. On a trial, use the original wave for management and prefix CLI input paths with the trial tree path. Never treat a trial as production.

## Select roles only as needed

Use [roles.json](roles.json) or `wave roles` for exact types and job titles. The mode called Team is a scope tier. Default to ordinary unnamed subagents for independent work in every tier. Use the routing procedure in autonomous.md for large repeated jobs. Only select Agent Teams for ongoing direct collaboration, with explicit `--team` in the assignment and an interactive session supporting it. Keep shared-context or sequential tasks with the lead. Reuse the session model for specialists unless the user requests a different model.

- Use built-in Explore for an isolated lookup that would flood the main context. Pass relevant project constraints and CodeGraph results when indexed. Reserve Codebase Analyst for an unresolved question needing durable research or runtime evidence. Use `business-analyst` for complex rules and `solution-architect` for uncertain cross-system design. `wave-critic` independently challenges architecture. `code-reviewer` reviews the diff of every M/L stage and of difficult S changes; save its report as `W/review/code-<stage>.md` (`wave verify` needs, for M/L, `Verdict: PASS` in every round that cites the current build's `Snapshot: <sig>`). Use `security-engineer` for sensitive boundaries. Keep simple work in the lead.
- Choose by the dominant deliverable. Browser UI → `frontend-engineer`, native or React Native → `mobile-engineer`, game runtime → `game-developer`, API or worker → `backend-engineer`, query/index/migration source → `database-engineer`, CI and build tooling → `devops-engineer`. For tightly coupled cross-stack tasks use one `wave-builder` (Software Engineer). Separate API and database ownership only if independently testable.
- Consult `ui-ux-designer` before new UX or major changes. The lead owns the design artifact. A different `wave-design-reviewer` reviews it. For a performance question gather comparable profiles and consult `performance-engineer` before implementing the smallest justified fix. These advisory roles do not own implementation files.
- Pure reviewers and advisors return reports to the lead. Save them verbatim at the requested paths. Provide required screenshots, lint output and code maps. Runtime QA still uses `wave-auditor`, independent of builders. External tools, deployment, secret access and model overrides require their own authorization.

## 1 · Plan

Use [policy.json](policy.json) for staffing, spec, slice and review limits. They are maxima, never staffing targets. Use [ledger.md](ledger.md) for the lead-only `scripts/wave` commands from the repo root. Initialize once, record the baseline and list live agents. Budget time and API-equivalent cost from comparable runs when available. Label uncertainty. For long runs give a non-blocking estimate when available and run a short smoke first. Never assume a spending cap.

- Before the spec, when the product has a knowledge folder ([packs.md](packs.md)) and Phase A did not run: `python3 -I ${CLAUDE_SKILL_DIR}/scripts/phase-a.py lessons <pack> --request W/task.md`; apply the lessons it lists and name them in the spec.
- S: for one lead-owned stage without UI or samples, use `wave init SLUG --fast FILE ...` to initialize, assign and start together. Write the smallest spec with goal, affected paths, AC IDs, checks and rollback. Reuse brief details. Skip extra planning files. The lead may own all code.
- M/L: follow [spec-phase.md](spec-phase.md). Locate code via CodeGraph first when indexed. Investigate only real unknowns. Get critique per mode. For L, start acceptance-testing test design against the ACs while building.
- Plan end-to-end behavior first. Split by dependencies and ownership, then check size. Lock shared contracts first. Assign one writer per file. Register stages and inputs in the ledger. Let independent stages overlap only with disjoint writes, stable dependencies and isolated runtime. Declare sequencing with `--after`. Don't wait for an unrelated stage.
- Record additional asks verbatim in ASKS. Refinements enter the current or next stage. Put new scope in backlog and offer separate brief vs explicit extension with cost/time impact. Never redirect live agents silently. Only quote actual user decisions as USER with time, record your choices as LEAD.

## 2 · Review design and samples

For UI follow [design-gate.md](design-gate.md). A Phase A prototype approved at Gate 2 is the approved journey; screens still use the product's real visual system and the design-gate likeness checks. Use existing patterns and supplied references automatically after independent UX PASS via `wave design-check`. For new identity or unknown visual direction, show one representative sample and request one actual design decision. Use `wave approve` for user decisions only. Keep the real-data pilot before repeating a pattern. In auto mode a verified pilot unlocks rollout. Preserve explicit sample gates for novel copy or assets. Skip irrelevant gates.

## 3 · Build

Run `wave start` before dispatch unless --fast already started S1. Lead owns installs, root configs, migrations, shared restarts, git mutations, STATUS and ASKS. For delegated work use [prompts.md](prompts.md) and [team-protocol.md](team-protocol.md). Use `wave mission SLUG Sn OWNER` for each registered worker. Append scope, size and code map per prompts.md. Keep Owner stable across fixes. Use an explicit, justified SIZE-WAIVER only for genuinely indivisible work. Keep new generated data in staging until validated.

Write the failing check first for P0 ACs and bug fixes (prompts.md, `RED:` line); otherwise run a focused test as soon as each behavior works. Smoke the riskiest real path before multiplying variants. Builders own scoped tests and UI comparison sheets. Fix causes, preserve regression tests, avoid placeholders or mocks in product code. Keep handoffs current. React to notifications and reconcile blocked work with `wave status`.

## 4 · Verify

1. Snapshot the declared inputs. Run merged CI (typecheck, lint, tests as applicable) once for that build. Record commands and observed results. Reuse successful deterministic checks only with matching inputs, command, environment, dataset and scope. Repeat stale, flaky, suspicious or high-risk checks. Check affected keep-working items.
2. For every stage that changes product code, including hotfix and deploy lanes, a separate `wave-auditor` checks the diff including new files against every stage AC and the affected K-n rows. Give every reviewer and the auditor the build's sig from `wave snapshot`; each report carries `Snapshot: <sig>` (ledger.md). A new review round after verify means verify again. Always run P0 on the real app with real data in a safe environment. For UI independently recheck design fidelity and compare sheets. The lead checks evidence and resolves gaps. Never claim a pass from a file name, hash or agent assertion.
3. Return P0/P1 gaps to the owner. Recheck fixes and impacted regressions. Register failures with `wave retry` before repairing. Respect the persisted stop and budget limits. Never turn an unresolved blocker into PASS. Register fresh evidence with `wave verify`.

## 5 · Converge

Run `wave next SLUG` after meaningful events. Autonomous stages leave running on verification and unlock dependents. Continue until all asks and all brief/spec ACs have current evidence. Inspect the final diff for unrelated edits and stale checks. Reopen affected stages and repeat only necessary work. Manual or legacy mode waits for actual user acceptance per stage. Never use `wave accept` for machine verification.

## 6 · Close and deliver

Full, release and hand-over require a passing linked `acceptance-testing` report on the final build: register the run with `qa.py start --build-id` before running it ([ledger.md](ledger.md) "Full QA"). `wave close` recomputes every given or linked QA result, and checks keep-working rows and changed files (ledger.md "Close checks"). Reconcile ASKS, preserve regression cases, record costs if available, stop owned services and agents, run the retro and apply its lessons ([ledger.md](ledger.md) "Retro"), run `wave close --demo "<how to open it>"` (or `--uat-none "<why>"`). Return one short result with demo or reproducible steps, checks actually run, links to evidence, residual risks and release state. No follow-up approval just to finish. Release only within explicit authorization and existing pipeline policy. See [windows.md](windows.md) for native Windows.

Then invite UAT without waiting (ledger.md "UAT after close", gates.md for where). Record only a person's verbatim reply: `wave accept SLUG all` or `wave return SLUG Sn`. Never record acceptance for anyone.
