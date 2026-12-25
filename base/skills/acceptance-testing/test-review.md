# Test case review (T2, when somebody asks for one) — for qa-engineer

ISTQB static testing of testware. Look hardest at the expected values: work them out from the requirement yourself before you read the ones in the case. The reviewer did not write the cases. It reads `test-basis.md`, `testcases.yml`, the test basis sources (spec/ASKS/diff) and the code only where an impact claim needs checking. It never edits the cases. It cuts as well as asks: both keep the set right.

## Procedure

1. Inspect the current lead-provided output of `qa.mjs lint <slug>` (in wave mode it already checks the plan's ACs and the spec's scenarios). Every lint error is a finding; do not re-check what lint already proves.
2. Walk the checklist below. Each finding: `F-n · blocker|major|minor · TC/basis id · problem · evidence (file:line or spec line) · what the designer should change`. A finding that asks for a test names the wrong build it would catch, and a row in an existing case comes before a new case. No such build → a note, not a finding.
3. Return the complete review for the lead to save in `.qa/<slug>/reviews/review-r<n>.md`; verdict APPROVE when no blocker or major remains.
4. Re-review (round 2): only the findings listed + TCs whose `changes:` grew. Cap 2 rounds; the lead rules on what remains.

## Checklist

**Cut first**
- [ ] The set reads as flows, rule tables and old flows (test-design.md §4), not as the list of basis items. Mostly three to ten cases for one feature; far more → say which belong together.
- [ ] For each case and row: which wrong build would only this one catch? None → fold it or drop it (`major` when it is a whole case).
- [ ] The same rule tested in the browser and below it, or an ask, its criterion and its rule in separate cases → one case.
- [ ] P0 only where a failure stops the hand-over (test-design.md §7). When lint says there are many, the `Size:` line of `test-basis.md` gives a reason that holds.

**Coverage**
- [ ] Every ask / AC / keep / rule item has ≥1 TC; every scenario of a spec R-n is shown by a row or by a check in a flow, as it says; what a P0 AC must refuse is shown (or a stated `n/a`).
- [ ] Every prototype screen and state has a walk or a `skip` whose reason holds; no `mask` hides a word, a limit or a computed result; an `accept` of a lost step, word or state cites the line that approved it, and any other `accept` says why the user is served as well (open the two pictures for a sample of 3).
- [ ] Impact analysis is real: sample ≥3 IMP items and confirm the `reaches:` with `codegraph explore` / grep. Look for missing entry points — shared components, shared packages, DTOs, migrations used by other apps. A missed caller is a blocker.
- [ ] Changed files in the diff that no IMP covers (lint warning) are explained or added.
- [ ] Roles: a row for each role that gets a different result.
- [ ] Every listed viewport/surface is exercised by the UI cases.
- [ ] Old data: features touching existing rows have a flow or a row with data from before the change.
- [ ] `Left out` in test-basis.md: each line has a reason that holds, and nothing the user asked for is among them.

**Correctness of each TC**
- [ ] Expected results come from the requirement, not from the code's current behaviour (compare with the spec line).
- [ ] Each `expected` is observable and specific (quoted text, number, row predicate); no vague words.
- [ ] Oracle independence: the check does not just read back the fixture it seeded.
- [ ] Preconditions and data are complete enough that an executor needs no guess; seeded data uses the profile prefix and has cleanup.
- [ ] The technique fits (limits → BVA; condition combos → decision table; lifecycle → state transition).
- [ ] Priority follows the rules in `test-design.md` §7.
- [ ] Project rules this change can break are shown by a case or a row: audit-log row per self-mutation, owner-only authorization in SQL, identity from session, never-fabricate data, UI style guide.

**Economy**
- [ ] `manual:` only with a real reason.
- [ ] Nothing out of scope (task.md non-goals NG-n) is tested as if required.
- [ ] Each case has one goal, steps that act, an expected result decided before the run, and data or preconditions; two executors would reach the same verdict.
- [ ] The generated `testcases.md` reads clearly to a person who has not seen the yml: title, steps and expected say what happens in the product's words.

## Output file

```
# Test case review <slug> round <n>
Cases: <the 12-hex line qa.mjs lint printed for the set you reviewed>
lint: <errors/warnings summary>
## Findings — F-n · severity · id · problem · evidence · change
## Coverage notes — basis items with thin coverage (non-blocking)
## Verdict: APPROVE | REVISE
```
Final message to the lead (≤120 words): verdict, counts by severity, the blocker IDs, file path.
