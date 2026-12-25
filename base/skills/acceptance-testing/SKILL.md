---
name: acceptance-testing
description: 'Test a finished feature or app like a user would, on the real thing (browser, HTTP API, job or CLI): use it freely, check its rules, report what is wrong, and leave a test file that can be run again. Inside a feature-wave (`--wave`) it writes the test cases from the plan and runs them; written cases, defect files and an HTML report on request. Triggers: "test tính năng", "QA", "kiểm thử", "nghiệm thu", "test case", "testcase", "regression", "bàn giao", "acceptance test", "e2e test trên trình duyệt". Not for unit tests.'
argument-hint: <feature slug or description> [--brief .wave/<slug>/task.md] [--wave <slug>]
allowed-tools: Read Glob Grep Edit Write Bash Agent SendMessage ListAgents TaskStop AskUserQuestion Skill
hooks:
  PreToolUse:
    - matcher: "Write|Edit"
      hooks:
        - type: command
          command: 'f="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/feature-wave/scripts/wave-guard.sh"; [ ! -f "$f" ] || sh "$f"'
          timeout: 10
---

# Acceptance testing: $ARGUMENTS

**Which way.** With `--wave <slug>`, or when somebody needs documents (test cases in writing, defect files, a report to hand on or sign): read [`process.md`](process.md) and follow it instead of this page; its `<skill>` is `${CLAUDE_SKILL_DIR}`. In every other case this page is all you need, and one agent does it: you. Something made of several programs (web, mobile, an import job) can go to one agent for each, with this page and a test file of its own; you then test what passes between them and write the one report.

Is there already a test file for this feature in `.qa/`? Run it first, it shows what broke since then, and extend it instead of starting a second one.

## 1. Know what it should do

Read the request (`task.md` when there is one), the docs, the project's CLAUDE.md, and with a diff what the change touches and who else uses that. Write the rules down for yourself: limits, who may do what, states, what must stay the same. The request and the docs decide what is right, not the code. When they do not tell you, `task-brief` (`--to acceptance-testing`) comes first.

## 2. Use it freely

About a third of the work, before you write any check, through the surface people use. Follow whole journeys, change your mind, go back, do things twice, in two windows, as another person, with odd text, with files, at phone width. Go after whatever looks strange. A rule with many combinations (prices, times, filters): sweep them with a script.

## 3. Write the table of checks

Do this before any test code, in `.qa/<name>/checks.md`: a table for each rule, with one row for each example. A row is concrete. It says who does what, with which values and in which order, and exactly what must come out; work that out by hand from step 1, never copy it from the app. "A book due on the 14th is renewed on the 14th, then once more → due on the 28th, then refused and still due on the 28th" is a row. "Renewing works" is not.

To find the rows of a rule, ask what its result depends on, and change one of these at a time:

- **Value:** just below, at and just above each limit. Keep the other values away from the limits of other rules, because a fault at one limit hides a fault at another.
- **Person:** who does it, and whose thing it is: their own, a colleague's, a stranger's. Each role, and the same person twice.
- **State and order:** each state the thing can be in, the same steps in another order, a second change after the first, a new try after a refusal.
- **Together:** two inputs or filters at once, and each optional one left out.
- **What hangs on it:** after a change and after a refusal, look at the stock, the totals, the counts, the report, the export, the second page of the list.

Most rules end with five to ten rows, a journey with one. Leave a row out when everything it would catch is caught by another row too.

## 4. Make it one test file

Every row of the table becomes a check in one file next to it, done exactly as the row says: a filter or a step you add to make it easier can hide the fault. `.qa/` stays out of git (`.git/info/exclude`). Use the test tool the project has; if it has none that fits, install one inside `.qa/` (Playwright for a browser or an HTTP API; set `PLAYWRIGHT_SKIP_BROWSER_GC=1`, or the install may delete another project's browser). A check reads the stored result back, not only the message. It makes its own data and clears it away where the app allows that, so that the file can run twice.

Run it. For each failure decide first: is the app wrong, or the check? Repeat a real one once by hand. Then try the rules around it with values that avoid the fault, since one fault often covers another. Every fault you report has a check of its own: it stays red until that fault is repaired, then turns green, and nothing else can hide behind it. What you only remark on gets no check.

## 5. Report

In your last message, in the person's language: one sentence that says whether it is ready (not while somebody can lose money, data or access, or cannot finish what the feature is for), then one numbered entry for each fault, the worst first: what you did, what happened, what should have happened, and where that is written or that it is plain sense. List separately what you noticed that is no fault, and what you did not test. End with the file and the one command that runs it.

After a fix, run the whole file again, not only the red check. Had the file no check for that fault, add one.

## Always

- The real app and its real data paths. Never production or a real user's records, unless the person says so for this run.
- You test, you do not repair: product code stays as it is.
- A pass is something you saw in this run.
- `timeout` on what can hang, your own ports, and at the end stop what you started, by its process id. On Windows (Git Bash, not WSL) read [`windows.md`](windows.md) before the first command.
