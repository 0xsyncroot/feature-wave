# Feature Wave · Solo

**Claude Code skills for an AI-native SDLC, for one developer.** You give the goal and look at the result. The agent agrees on intent and a clickable prototype with itself first, then plans, builds and verifies.

| [Enterprise](https://github.com/0xsyncroot/feature-wave/blob/main/README.md) | **Solo** (this page) | [Workflow reference](https://github.com/0xsyncroot/feature-wave/blob/main/REFERENCE.md) |
|---|---|---|

> Unofficial community project. Not affiliated with or endorsed by Anthropic.

**Change an existing product and check what must keep working.** Feature Wave is a set of three Claude Code skills. A *wave* is one scoped change, with a brief, a plan, checks on the working build and a record of the result.

> Give new orders free shipping from ₫500,000 in items. Keep the original fee on every finalized invoice.

That request creates two checks. A new cart at the threshold must qualify. An invoice issued yesterday must still show the fee the customer paid.

![The lead routes a request. Agents review new intent and prototypes. A scoped fix can skip those checks. Plan, build and verify run automatically. A demo in chat lets a person accept or return the work.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/0-solo.svg)

## Who checks the design?

Independent agents review the goal and prototype when the change needs them. You can step in at any point. The lead shares the demo and evidence in chat.

The lead records reversible assumptions. If a decision is unsafe to guess, the lead asks or reports a blocker.

<details>
<summary><strong>Where AUTO starts and stops</strong></summary>

![Enterprise requires two product decisions for changed behavior. An eligible non-UI fix skips them. Solo has independent checks throughout. The human trial comes after technical close in all three routes.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/auto-boundary.svg)

</details>

## What happens automatically?

The lead records what has to change and what must stay the same. Agents split the work into stages, assign one writer per file and run the checks. A separate auditor tests the result. A failed check goes back to the responsible owner. Repeated failures, missing authority or a spent budget can stop work.

| Work | What starts it | What you can inspect |
| --- | --- | --- |
| `task-brief` | Your request, examples and constraints | The original asks, scope and the checks for existing behavior |
| `feature-wave` | A change needing a plan or a product decision | Intent and prototype when needed, the spec, code changes, reviews and stage audits |
| `acceptance-testing` | A test-only request or an acceptance suite | Test cases, viewports, defects, evidence and a report for the tested build |

A small, reversible local edit can go directly to a focused check. A test-only request produces findings without changing the product. Tier L requires a full suite. For a handover, the lead must flag the wave for full QA. On smaller waves, a linked suite that has run can still block close.

<details>
<summary><strong>Inside AUTO</strong></summary>

![After a scoped brief the lead plans the change, assigns separate owners, builds it, checks the exact revision and closes only when evidence holds. A failed check returns to its owner.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/auto.svg)

</details>

## What would you test?

| Try this on the delivered build | Expected result |
| --- | --- |
| Add ₫499,000 of items to a new cart | The example store charges ₫15,000 for shipping. |
| Bring the subtotal to exactly ₫500,000 | The shipping fee drops to zero. |
| Reopen yesterday’s invoice for ₫500,000 of items plus delivery | The stored ₫15,000 fee remains. The total stays ₫515,000. |

These amounts illustrate a store policy. Use your own data and examples when you run the skill.

<details>
<summary><strong>Follow one rule from request to evidence</strong></summary>

![A new spending threshold and an existing invoice rule are tracked separately from the brief through the plan, tests, independent audit and trial.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/trace.svg)

</details>

## How do you know a check ran?

**Inspect the evidence for the build you received.** Each code review and audit references a stage snapshot. The final QA run is registered against the build before execution. The close command recalculates linked results. A passing desktop test cannot fill in a missing mobile result when both were required.

<details>
<summary><strong>Desktop passed. Can the wave close?</strong></summary>

![A controlled Chromium test passes desktop but fails on mobile in run 002. Run 001 is collected late and does not hide the failure. A new complete run passes both sizes.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/qa.svg)

</details>

**Inspect what was on screen.** In a controlled Chromium test, the prototype checker caught a blank mobile page. When the page displayed only its shared header, the check passed even though the invoice total was still missing. A reviewer needs to check the expected value itself.

<details>
<summary><strong>A visible header can hide a missing result</strong></summary>

![In a local Chromium example, the invoice body is hidden on mobile. The default text check flags a blank page but allows the same missing result if a shared header remains visible.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/prototype-proof.svg)

</details>

## What do you receive?

For a build ready to try, look in the conversation for the build ID, opening instructions, the test role, three to five scenarios and any limits. Try the working application, including one old-data scenario.

- **It works.** Confirm the build you tried. The lead records your reply for that delivery.
- **It still fails.** Describe what you did, what you expected and what happened. The lead reopens the same wave, preserves the earlier delivery and invites you to retry the affected scenarios.
- **I cannot try it.** Say what access or data is missing. Acceptance stays open.

Technical close can happen before you reply. Human acceptance is recorded separately. The CLI stores a quote and trusts the lead to verify its author and the build. This workflow ends at the human trial.

<details>
<summary><strong>Technical close and human acceptance</strong></summary>

![Technical close can leave limitations, exempt an internal change or make a build ready to try. A genuine user response records acceptance. A rejection returns the wave for repair and retest.](https://raw.githubusercontent.com/0xsyncroot/feature-wave/main/docs/images/skill-page/uat.svg)

</details>

## Try a request

```text
/task-brief Change the free-shipping threshold for new orders to ₫500,000.
Use the item subtotal. Keep finalized invoices unchanged.
Show me the boundary tests and one original invoice on the build I can try.
```

[Explore all six stages, evidence and exceptions](https://github.com/0xsyncroot/feature-wave/blob/main/REFERENCE.md) · [View the other edition](https://github.com/0xsyncroot/feature-wave/blob/main/README.md)

Feature Wave is an independent community project. The diagrams use the stage and dependency conventions in [Anthropic’s AI-native SDLC playbook](https://assets.claude.com/5f640b0ae71b855ddd9989d43952da707f62866f.pdf#page=9). The workflow, approval rules and check results are specific to Feature Wave 5.2.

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
