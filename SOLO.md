# Feature Wave · Solo

**Claude Code skills for an AI-native SDLC, for one developer.** You give the goal and look at the result. The agent agrees on intent and a clickable prototype with itself first, then plans, builds and verifies.

| [Enterprise](https://github.com/0xsyncroot/feature-wave/blob/main/README.md) | **Solo** (this page) |
|---|---|

> Unofficial community project. Not affiliated with or endorsed by Anthropic.

## Solo: 100% automatic

One developer in the Claude app. There is no gate anywhere. The agent researches, decides, checks itself with scripts and independent reviewers, and reports in the conversation. You can watch and correct at any time, but nothing stops to wait for you.

![Solo swimlane. Columns: the agent doing the work, script checks, AI reviewer. Each stage hands its file to a script check and an AI reviewer; a failure goes back to the agent; when all pass the next stage starts. No person approves anything. The result is a demo and the evidence](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/0-solo.svg)

- **Phase A is self-checked.** The script checks must pass and the independent reviewers must say PASS. Each result is one line in `.wave/<slug>/decisions.md` and one progress line in the chat.
- **Business questions** take the recommended option as a `LEAD assumption`. The concept summary lists the ones a user would notice.
- **After Phase A** the build runs on its own: spec, plan check, build, code review, verify, acceptance tests. It stops only to ask for a permission it lacks, or for a blocker left after the repair budget.
- **Delivery:** a demo and the evidence. No commit, push or deploy unless you ask.

How to read the picture: a right arrow hands the stage's file to the checks; a dashed arrow back means a check failed and the agent fixes it; the down arrow means everything passed and the next stage starts. Each loop has a round limit; past it, the work stops and reports what is open. Grey is the agent, green a script check, purple an independent AI review, dashed a file. What each check catches, in plain words: [What is checked, and by whom](https://github.com/0xsyncroot/feature-wave/blob/main/README.md#what-is-checked-and-by-whom).

## How it works

Stages 2 and 3 run only when a change alters what users see or do. A fix or refactor goes from intake straight to stage 4; test-only work goes to `acceptance-testing`; a small reversible fix is done directly.

### 1. Intake

![Stage 1: request, split asks, measure; brief.py lint (script), brief-judge (agent), route to a direct fix, feature-wave or acceptance-testing](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/1-intake.svg)

Every ask becomes an acceptance criterion or a non-goal. A script and an independent judge check the brief, then it is routed by risk.

### 2. Intent

![Stage 2: research in order from the product pack, discovery.md, frame, open questions decided by the agent and logged; intent.md, phase-a lint (script), intent-reviewer (agent), logged in decisions.md](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/2-intent-solo.svg)

The agent researches before it decides: product pack, request, code, docs and web, the running app, past decisions. `intent.md` says what the problem is, for whom and when. An open business question takes the recommended option and is logged. When the lint and the reviewer pass, it goes on.

### 3. Concept and prototype

![Stage 3: intent, discovery and product pack feed req.md, storyboard.json and prototype.html; proto-check (script), two reviewers (agents); lint concept, logged in decisions.md with a summary in chat, task.md](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/3-concept-solo.svg)

`req.md` holds the rules. A clickable `prototype.html` is built from them with the product's real controls, never by hand. A script clicks every state; two reviewers judge the concept and the UX. The summary in the chat lists the assumptions a user would notice.

### 4. Spec and plan

![Stage 4: task.md, research, decide; spec.md, wave check-spec (script), wave-critic on larger plans (agent), wave start (script)](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/4-spec-plan-solo.svg)

`wave check-spec` refuses a spec where a criterion is lost or untestable. For larger work (tier M and L), `wave-critic` reviews the plan before any code.

### 5. Build

![Stage 5: lock contracts, task lists, a failing test first; frontend, backend and database engineers in parallel; stage done](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/5-build.svg)

Each file has one writer. A P0 criterion and every bug fix start with a failing check.

### 6. Verify and hand-off

![Stage 6: code-reviewer, security or speed review if required, wave-auditor (agents); wave verify (script); all pass goes to acceptance-testing and a demo with the evidence; a gap goes back to the builder and is checked again](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/6-verify-solo.svg)

`wave verify` refuses a stage without each review's PASS and real-data evidence. A gap goes back to the builder agent and is checked again. You get a demo and the evidence; nothing is committed unless you ask.

Each stage in more detail: [How it works](https://github.com/0xsyncroot/feature-wave/blob/main/README.md#how-it-works) on the main page. The steps and scripts are the same; the enterprise edition adds two product-owner approvals and a draft PR instead of a demo.

## Install

Requirements: [Claude Code](https://claude.com/claude-code), Node.js 20+ and Python 3.9+. `proto-check`, `design-compare` and `acceptance-testing` also need Playwright.

```bash
npx feature-wave --dry-run                  # show the plan first
npx feature-wave                            # install or upgrade the solo edition
npx feature-wave check                      # read-only health check
npx feature-wave restore                    # undo the last install, upgrade or uninstall
```

It installs into `~/.claude` (or `$CLAUDE_CONFIG_DIR`) for all your projects. Restart Claude Code after installing. What the installer changes and how to undo it: [Install](https://github.com/0xsyncroot/feature-wave/blob/main/README.md#install).

## Use

```text
/task-brief <what you want, in your own words>
```

Files go to `.wave/<slug>/` in your project: `raw.md` (the request), `discovery.md`, `decisions.md`, `intent.md`, `req.md`, `storyboard.json`, `prototype.html`, `ref/`, `review/`, `task.md`, `spec.md` and `wave.json` (the build ledger).

What's inside, design choices, known limits and development: see the [main page](https://github.com/0xsyncroot/feature-wave/blob/main/README.md#whats-inside).

## License

MIT, see [LICENSE](https://github.com/0xsyncroot/feature-wave/blob/main/LICENSE).
