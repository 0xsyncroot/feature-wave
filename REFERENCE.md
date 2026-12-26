# Feature Wave 5.3 · Workflow reference

[Enterprise](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md) · [Solo](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md) · [Steps](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md) · [Checks](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md) · [Install](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/install.md) · [Background and limits](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md) · **Workflow reference**

The six numbers describe work inside Feature Wave. An engineering stage inside a wave can be smaller than one numbered step. Start with the route, then inspect the checks that matter to your change.

**Three questions to keep separate**

| Choice | What it controls |
| --- | --- |
| Enterprise or Solo | Who decides the goal and prototype, and where the user receives the build |
| Direct, staged work or test only | Which skills run and whether there is a wave to close |
| Auto or manual stage review | Whether successful verification releases a dependent stage immediately |

## Compare the two editions

<details>
<summary><strong>01 E · How Enterprise handles a change</strong></summary>

![A new rule requires two product owner merges. A scoped non-UI fix skips both. The automated loop plans, builds, checks, repairs and closes the work. A person can then accept or return a build.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/0-enterprise.svg)

The requester may answer questions. The product owner decides via two pull request merges for changes that require product review. Without a configured intents repo, the owner approves by a reply in the session instead, recorded word for word. The plan critic is an independent agent. The engineering loop produces a draft pull request and leaves merging under repository controls.

</details>

<details>
<summary><strong>01 S · How Solo handles a change</strong></summary>

![The lead routes a request. Agents review new intent and prototypes. A scoped fix can skip those checks. Plan, build and verify run automatically. A demo in chat lets a person accept or return the work.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/0-solo.svg)

The lead and independent reviewers proceed after the required checks. The user can intervene or ask for manual review. Under normal automatic execution, the lead provides a demo, evidence and an invitation in the conversation.

</details>

<details>
<summary><strong>01B · Where AUTO starts and stops</strong></summary>

![Enterprise requires two product decisions for changed behavior. An eligible non-UI fix skips them. Solo has independent checks throughout. The human trial comes after technical close in all three routes.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/auto-boundary.svg)

These are three standard examples. A wave has two separate choices. The edition controls product approvals. The review mode controls whether the next engineering stage waits for a person. New ledgers default to auto. In explicit manual mode a verified stage still waits for its own acceptance. Earlier wave ledgers keep their original rules.

</details>

## Inspect the automated work

<details>
<summary><strong>02 · Inside AUTO</strong></summary>

![After a scoped brief the lead plans the change, assigns separate owners, builds it, checks the exact revision and closes only when evidence holds. A failed check returns to its owner.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/auto.svg)

For a given stage, a depends-on relationship determines which work must already be verified. Disjoint stages may overlap. The fast lane registers one lead-owned stage without UI, samples or open questions in one call; it still starts after the test cases. The Enterprise spec guard still applies. A required authorization has to exist before an irreversible action can run.

</details>

<details>
<summary><strong>03 · Choose the route before writing code</strong></summary>

![The original request is separated into asks. Visible behavior enters intent and prototype. Routine changes are scoped and linted. Direct fixes and test-only work have separate exits.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/1-intake.svg)

The `task-brief` skill captures each original ask. A new journey or an open business decision goes to discovery before the final brief is compiled. A documented non-UI fix can start with a grounded brief. In Enterprise, UI work that is not direct requires Phase A. An isolated edit that putting the code back undoes goes directly to the lead, also on a screen. A test-only request goes to `acceptance-testing` and grants no authority to edit the product.

One flow and no size tiers: intent, prototype, plan, build, test, hand-over. How deep each step goes follows from four counts taken from the code: what the feature adds, changes and reaches, and who loses what when it is wrong. `direct` is the name for work with four small counts, `feature-wave` for the rest; there only the steps its counts name go deep.

| Route | When | What runs |
|---|---|---|
| direct | Adds one control, column, option or wording to something that is there; changes no flow for anybody else; everybody it reaches gets the same as before; wrong for a week costs nobody money, data, access or privacy; it can be tried here | What was understood, a picture where seeing helps, a short plan, build (a fault: failing test first), a quick test on the running program, hand-over. No wave. |
| feature-wave | Everything else | The same steps, deep where a count asks for it. |

| Step | Runs when |
|---|---|
| Phase A (intent, requirement, prototype) | The brief says `Front: yes` |
| Design gate | `UI: yes` |
| Researchers | The plan has an open question (an UNKNOWN row) |
| Plan check by `solution-architect` | Enterprise: every wave. Solo: shared contracts, a data model or migration, a destructive step or more than one owner |
| Test cases | Every wave: designed from the plan while the build runs; a review only when somebody asks for one, and then a REVISE counts; a stage's P0 cases are its smoke before `wave verify`; the final run on the delivered build before close |
| Intent check (`fidelity-r<n>.md`) | Every wave with layout 2: before the build and after any change to spec or plan; spec and plan say what was approved, nothing more |
| Trace chain (`wave trace`) | From the first `wave start`: a change to `spec.md`, `plan.md`, `tasks.md` or the test cases is stamped with its reason, top down |
| Code review and independent audit | Every stage that changes product code |
| Security or performance review | The plan's Risks names the stage |

A wave started before 5.3 keeps the tier recorded in its ledger and that tier's rules.

</details>

<details>
<summary><strong>04 · What problem are we solving?</strong></summary>

![Research the request against product sources, identify the user and entry point, resolve open questions and review intent independently before the first product decision.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/2-intent.svg)

Record facts and source locations in **discovery.md**. Resolve questions from the product before asking the user. The intent reviewer looks for a missed entry point, an unsupported claim or a different user need. Enterprise records the product owner's PR merge. Solo logs the chosen assumptions in **decisions.md**.

</details>

<details>
<summary><strong>05 · What did the prototype actually prove?</strong></summary>

Only screens the product has no example of are drawn; the others are built from what is there ([which screens get a prototype](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md#which-screens-get-a-prototype)).

![Generate a clickable prototype, explore reachable controls and capture each place at 1440 and 390. Reviewers decide usability and remaining UX questions. Resolve findings before the product decision.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/3-prototype.svg)

The normal run captures each reachable place at 1440 and 390 pixels using a chosen state. The controller explores reachable interactions up to its state limit. A reviewer still covers omitted states and UX patterns that require judgment. Concept lint combines the most recent answer for each UX item across rounds. An answer that reports a defect needs follow-up even if lint passes.

</details>

<details>
<summary><strong>06 · How the brief becomes a build plan</strong></summary>

![A request, an observable outcome and an existing obligation feed the spec and plan. The plan and its risks are checked before work begins.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/4-plan.svg)

A1 is the original request, AC-1 is a new acceptance criterion and K-1 is existing behavior to preserve. Put the behavior and a concrete check in the spec. `wave check-spec` refuses a K item without that row; a Change log line cannot drop it. Close requires the K item in the verified audit. Enterprise checks plan revisions against the critic’s recorded spec hash and dated change entries.

</details>

<details>
<summary><strong>07 · Who can change which files?</strong></summary>

![The lead assigns one writer per file. Independent builders can work concurrently. A separate auditor checks the resulting snapshot.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/5-build.svg)

Start with the riskiest end-to-end path. Each owner records tasks before writing code. Critical criteria and bug fixes start with a failing check. The 5.2 script checks that the RED line is recorded, not that the check failed, so the test transcript remains important. Sensitive actions must have the required authorization for the current plan.

</details>

<details>
<summary><strong>08 · Which checks can stop a handoff?</strong></summary>

![CI, review and independent audit use the same snapshot. Verify rejects stale or inadequate evidence. Close rechecks scope and QA, then records the handoff.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/6-verify.svg)

Each product-code stage gets an audit by an agent who did not write the change. Every stage gets a code review. Security and performance checks depend on risk. Each report references the reviewed snapshot. Verification unlocks dependent work in automatic mode. At close, Git changes need an owner or a justified exclusion. A missing Git baseline is reported as a limitation.

</details>

## Read the results and follow a failure

<details>
<summary><strong>09 · Desktop passed. Can the wave close?</strong></summary>

![A controlled Chromium test passes desktop but fails on mobile in run 002. Run 001 is collected late and does not hide the failure. A new complete run passes both sizes.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/qa.svg)

This is a controlled run of the 5.2.0 CLIs on a local page in Chromium. One test checked list order on desktop and mobile. The run order was real. The page data, reviews and acceptance replies were simulated. The example tests whether a late passing result can hide a later failure.

</details>

<details>
<summary><strong>10 · Where does a failed check go?</strong></summary>

![Each failure has a stable ID and a category. The lead sends the issue to the right owner. Product fixes and missing environment or evidence have separate retry limits.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/repair.svg)

The lead records a stable issue ID before another attempt. Round two calls for a fresh diagnosis. A failed environment or missing evidence calls for recovery or a new run. It does not justify changing product behavior. At the limit, report the blocker and the decision required.

</details>

<details>
<summary><strong>11 · Technical close and human acceptance</strong></summary>

![Technical close can leave limitations, exempt an internal change or make a build ready to try. A genuine user response records acceptance. A rejection returns the wave for repair and retest.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/uat.svg)

The invitation gives the 12-character build ID, how to open it, a test role, three to five scenarios including an old-data check, and any limitations. The lead records the person's original reply. A regression also gets a `wave miss` record. After a return, only affected scenarios need another human trial.

**Recording limits in 5.2.** The CLI accepts a quote on trust. Its build argument is optional and defaults to the current delivery. A supplied ID for another build is stored as history. The readiness label guides the handoff. The recording command can still accept a quote on a limited or UAT-exempt delivery. Verify the actual response and its build before recording it. A stale build requires fresh verification. A user trial never replaces a product decision.

</details>

<details>
<summary><strong>12 · Follow one rule from request to evidence</strong></summary>

![A new spending threshold and an existing invoice rule are tracked separately from the brief through the plan, tests, independent audit and trial.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/trace.svg)

The two shipping scenarios are illustrative. The price threshold applies to new orders. A past invoice must preserve the fee that was actually charged. A script can catch a K-1 omitted from the spec or audit only if the brief included it in the first place.

</details>

## Review specialist roles and evidence

<details>
<summary><strong>13 · How the lead divides the work</strong></summary>

![The lead chooses how to execute each group of tasks. Coupled work stays together, independent jobs can run in parallel and large read-only batches can use an available workflow.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/orchestration.svg)

The lead records the recommended and actual execution strategy. Only tasks with stable dependencies and disjoint writes should overlap. The lead verifies dispatch and retains responsibility for the ledger.

</details>

<details>
<summary><strong>14 · How much does a passing check prove?</strong></summary>

![Evidence levels range from a claim through tests on real data and the target environment. The default for critical flows is E3. The script checks the record and an independent auditor examines the underlying run.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/evidence.svg)

A critical path normally needs E3. If the live path cannot run, record the lower level and the specific reason. The delivery should still show that limitation. A screenshot alone does not establish what happened during the test.

</details>

<details>
<summary><strong>15 · Is this the revision that passed review?</strong></summary>

![A plan review points to the specification. Each stage has a snapshot. A build ID combines verified stages with the brief and spec. Git scope is checked separately.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/identity.svg)

A stage snapshot, an Enterprise plan hash and a build ID answer different questions. Scope is also checked separately against the Git baseline. After handoff, changed inputs or a failed linked retest can make the delivery stale.

</details>

<details>
<summary><strong>16 · What makes a QA run eligible?</strong></summary>

![Three groups of checks cover test definitions, execution and product defects. All groups must pass for the current build. Pending runs, stale reports and missing test points are blockers.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/qa-rules.svg)

Every wave closes on a passing linked test run registered for the final build. Each stage's P0 cases ran earlier as its smoke, before `wave verify`; in the final run they run again, and another case is taken over when it passed before and nothing it depends on has changed: product files, case, test, helpers, environment. A case with two required viewports needs both. Evidence files that are referenced must exist. Notes may document a pass. The script cannot judge the contents of a screenshot.

</details>

<details>
<summary><strong>17 · Which specialists take part?</strong></summary>

![The lead selects from 13 roles for research, review, engineering and testing. The selected team depends on the scope.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/roles.svg)

The lead selects only the roles required for a change. Independent review roles do not write the code they review. The available agent files include one from the core layer and 21 from the base layer.

</details>

<details>
<summary><strong>18 · A visible header can hide a missing result</strong></summary>

![In a local Chromium example, the invoice body is hidden on mobile. The default text check flags a blank page but allows the same missing result if a shared header remains visible.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/prototype-proof.svg)

The browser check deliberately hides the invoice body at 390 px, then adds a visible header. The blank-screen check runs at both widths whether or not screenshots are saved. It cannot tell a header from the result: the reviewer checks that the expected value is on screen. Re-run when product UX rules change.

</details>

## Signals to track on your own waves

Use the report to compare first-round acceptance, returns, missed regressions and verified stages across changes of similar scope. A first-pass measure should use actual human replies and distinguish unanswered invitations. A passing fixture test does not establish how often the skill succeeds on a real product.

## Scope and setup

These diagrams cover new 5.3 waves through human testing. The examples do not include deployment. Use the [project installation instructions](https://github.com/0xsyncroot/sdlc-native-wave#install) for the published version. To inspect this working version, build the local checkout first and preview the selected edition with the local CLI.
