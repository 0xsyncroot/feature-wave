# Test analysis & design (T1) — for test-engineer

ISTQB: *analysis* decides **what** to test (test basis → basis items), *design* decides **how** (test cases). Output: `.qa/<slug>/test-basis.md` (human notes + impact evidence) and `.qa/<slug>/testcases.yml` (source of truth, schema in `templates/testcases.yml`). `qa.mjs` writes `.qa/<slug>/testcases.md` from it, the map people read; never edit that file. Run `qa.mjs lint <slug>` after every edit batch.

## Contents
- 1 Test basis by mode
- 2 Basis items and IDs
- 3 Impact analysis (affected features)
- 4 Which cases
- 5 Techniques
- 6 Writing a test case
- 7 Priorities and size
- 8 Designing in parallel with the build
- 9 Changing cases, and what a defect adds

## 1 Test basis by mode

| Mode | Read | Do not read |
|---|---|---|
| wave | `task.md` (asks, K-n, NG-n), `plan/plan.md` (Summary, Contracts and data model, Stages, Verification rows, Risks, Project rules check; the AC sentences are in task.md), `spec/spec.md` (each `### R-n` with its scenarios, data, messages, permissions), the approved prototype (`concept/storyboard.json`, `concept/prototype.html`: places, states, wording, controls), `ASKS.md`, project CLAUDE.md; before 5.3 the plan is `spec.md` and there is no behaviour spec (`wave paths <slug>`) | builders' handoffs, research files (opinions of the build, not the requirement) |
| standalone | the user's description / ticket, `git diff <BASE>..HEAD --stat` then the changed files, project CLAUDE.md, existing docs for the feature | — |

The requirement is the oracle. If the code does something the requirement does not say, that is a question for the lead (`inbox/lead.md` or STATUS Open questions), not a new expected result.

## 2 Basis items and IDs

Every item gets one row in `basis:` with `id`, `kind`, `text` (verbatim where the source is the user or spec), `priority`, `source` (`file:line`).

| kind | ID | From |
|---|---|---|
| `ac` | `AC-n` (same number as the plan) | the plan's acceptance criteria; standalone: write EARS-style criteria from the ask and mark `source: DERIVED` |
| `ask` | `A-n` | ASKS.md items / the user's own scenarios, verbatim |
| `keep` | `K-n` | keep-working list: existing behaviour that must not break |
| `impact` | `IMP-n` | impact analysis (§3), with `changed:` paths and `reaches:` entry points |
| `spec` | `R-n` (same number as spec/spec.md) | each rule of the behaviour spec; every `- Kịch bản:` line of its section is a row of a table or a check in a flow (the limit, just past it, the messages and permissions it names) |
| `rule` | `PR-n` | project rules that apply to this feature (CLAUDE.md: audit-log row per self-mutation, owner-only gates, identity from session, never-fabricate, UI style guide…). `R-n` before 5.3: it now names the spec's rules |
| `quality` | `Q-n` | the brief's quality bar, as the measurable check it names |
| `place` | `P-<id>` (the place id in `concept/storyboard.json`) | each place of the approved prototype; one walk (below), run by the case that passes through it; `walk: "n/a: <why>"` when the build has no way to open it. A screen of `concept/req.md` that nobody drew because the product has its parts already is a `place` too, with a case and no walk: compare it with the screen it follows |
| `risk` | `RISK-n` | product risks you found (likelihood × impact high) that no AC states: concurrency, double submit, data migration of old rows, timezone, offline. In a wave, read the gaps table of `.wave/<slug>/evidence/review/fidelity-r<n>.md` first: each row names a wrong build your data should tell apart from the right one |

**Prototype walks.** The prototype approved at Gate 2 is a second reference next to the rules: it shows the order, the wording, the defaults and the controls that a sentence leaves open. The method (what must stay, what is judged, what is free) is in `<feature-wave skill>/prototype-use.md`.
1. `node <feature-wave skill>/scripts/proto-walk.mjs --init .wave/<slug>/evidence/review/proto-check.json --walks .qa/<slug>/walks.json` drafts one walk per screen and state, with the steps that reach it and its approved words. Run it again after the prototype changes: it only adds.
2. Fill `open` (the address, from spec.md "Màn và trạng thái"). For a state no click reaches, prepare the data it `needs`; `"hold"` or `"fail"` keeps a request waiting or makes it fail, for loading and error. The build gets there another way → a step `{"prototype", "build", "why"}`. Not walkable at all → `"skip": "<why>"` and a case or a person checks it.
3. Add walks for spec scenarios the prototype can show (a second item, a limit reached). Seed the build with the prototype's own data; `mask` only for data that cannot be seeded, never for a word, a limit or a result of a rule.
When prototype and spec.md disagree, stop and ask the lead: do not pick one. A walk proves nothing about stored data, permissions, other users or speed; the R-n cases do.

User scenarios beat invented ones: a flow of an `ask` with a scenario replays it word for word.

## 3 Impact analysis (affected features)

Goal: list every existing user-facing entry point the change can alter, with evidence.

1. **Changed set.** Wave: the stage plan's owned paths + contracts (planned) — refresh with `git diff --name-only <BASE>` as stages land. Standalone: `git diff --name-only <BASE>..HEAD` (+ uncommitted).
2. **Trace to entry points.** For each changed symbol: `codegraph callers <symbol>` (or `codegraph explore "<symbol>"`: exact names only, it matches words, not questions) → follow callers up to a route/page/screen/API handler/cron job. Without `.codegraph/`, use grep for imports. Shared packages (DTOs, shared helpers, api-client, db schema) fan out to every app that imports them — check each app.
3. **Data impact.** Migrations, backfills, changed enums or defaults: old rows must still display and behave (a flow or a row with data from before the change, not only fresh data).
4. **Write IMP items**, one per entry point group:
   ```yaml
   - id: IMP-3
     kind: impact
     text: "ReportDialog is also used by the chat-report and profile-report flows"
     changed: [apps/web/components/ReportDialog.tsx]
     reaches: ["/k/[id] chat → Báo cáo", "/ho-so/[username] → Báo cáo"]
     evidence: "codegraph: ReportDialog ← ChatHeader (apps/web/components/chat/ChatHeader.tsx:88) ← ProfileActions (…:41)"
     priority: P1
   ```
   No evidence → `evidence: ASSUMPTION — <why>`; say so in your last message, and look there first when the app runs.
5. **Screens approved in earlier waves.** For each screen the change touches, run the earlier wave's `.qa/<old slug>/walks.json` against the new build. A Must difference the new spec names → `"skip": "replaced by <wave> P-x"` on that walk; any other is a regression.
6. `changed:` entries are path prefixes or globs; `qa.mjs select` uses them to pick regression TCs after each fix, and warns about changed files no IMP covers — so keep them accurate.

## 4 Which cases

Do not go down the list of basis items: an ask, its criterion, its rule and its screen are mostly one thing told four times, and a case for each is how one feature gets a hundred. Start from how the feature is used. Three kinds, in this order:

1. **Flows.** What does somebody do with this feature, from start to end, and what do they have then? One case per goal, on the running program, the way the person does it, with an example in which the new rule changes the result. On its way it looks at everything that must be true: the state, the amounts, the message, what the next person sees, what is stored. A refusal the person can run into is a flow too, and goes on until they have got past it. A second way to the same goal (staff form, import, job) is a flow only when it runs other code.
2. **Rule tables.** A rule whose result depends on values (price, limit, role, date) is one case with a row for each example: the normal value, both sides of a limit, each combination that gives another result. Rules with the same action and the same kind of result share one table. Take the cheapest entry that runs the real program (API, command, job), and do not run the rows again in the browser, except one refused value where the screen has an input of its own. What no screen offers but somebody can send (another user's id, a role without the button) is a row here.
3. **What was there before.** One case per old flow this change can reach (K-n, IMP-n), with old data where the change reads old rows. Typecheck, the project's own tests and searches in the code are together one case.

**Then** go through the basis items and note in `covers:` which case shows each one. One is not shown → a further check in a flow, or a row in a table; a new case only when neither can show it.

**What stays.** For each case, row and check: which wrong build would only this one catch? None → out. A builder's test of the same rule is no reason: yours comes from the requirement (in one real run 9 of 28 defects sat in rules the builders had tests for). What often breaks, take what this change makes likely: the value just past a limit, the middle of a range and not only its end, something half done (part paid, part returned), a forbidden transition, double submit, two people at once, another user's object, a role without permission, old rows, long or empty text, loading and error state, reload and back.

**Is it cut too fine?** One feature mostly ends with three to ten cases; there is no minimum, a small rule may need two. Many more: it was cut by items, by screens or by expected lines, so put it together again; or it is several features. A flow goes on after a failed check (soft assertions), and `qa.mjs collect` says when fewer rows ran than the table has, so putting things together hides nothing.

**What you leave out on purpose** stands in `test-basis.md` under `Left out`, one line each with why, and in your last message: the lead tells the person.

## 5 Techniques (ISTQB black-box + experience-based)

| Technique | Use when | Example |
|---|---|---|
| Equivalence partitioning (EP) | input has classes treated alike | price: empty / 0 / normal / non-numeric |
| Boundary value analysis (BVA) | ordered limits | max 3 photos → 2, 3, 4 |
| Decision table | ≥2 conditions combine | owner? × listing expired? × logged in? |
| State transition | lifecycle (draft→open→full→over) | invalid jump full→draft is rejected |
| Use case / scenario | end-to-end user goal | user's own scenario from ASKS |
| Error guessing | known failure classes of this codebase | memory notes, past BUG files, CLAUDE.md gotchas |
| Checklist-based | UI and project rules | §4 list, style guide |
| Exploratory (charter) | the free use before the cases is this already (test-execution.md §3); a case of its own only for a charter somebody asked for | `type: exploratory`, `automation: manual: charter` |

Record the technique in each TC (`technique:`).

## 6 Writing a test case

Fields follow the test case specification of ISO/IEC/IEEE 29119-3 (formerly IEEE 829) as the usual written format names them: an ID, the objective (`title`), traceability (`covers`), priority, preconditions, test data, steps and the expected result, decided before the run. A case is clear when two people running it get the same verdict without asking anything. `qa.mjs lint` refuses what makes a case unclear:
- a vague `title` or `expected` (works, correctly, properly, as expected, thành công, phù hợp, nhanh … without a quoted text or a number);
- a step that checks instead of acting (`Check …`, `Verify …`, `Kiểm tra …`): act in `steps`, assert in `expected`;
- a placeholder (`TBD`, `???`, `TODO`, `<value>`) in title, steps, expected or preconditions; `{name}` defined in `data:` is fine;
- a ready P0 case with no `preconditions:` or `data:` (who, which records, which state);
Lint cannot judge two things, so read `testcases.md` once for them: that each case tests what the requirement says, and that a person who has not seen the yml understands it.

- One goal per TC: a flow with its checks on the way, or one rule with its table. A long flow stays one case; split it only where the second half can start without the first. A `data:` table → the spec loops over it.
- Steps in user language with the exact UI text the user clicks (`Click "Gửi báo cáo"`). Paths/ids as placeholders `{listing}` defined in `data:`/`preconditions:`.
- `expected:` lines start with a kind: `ui:` `url:` `net:` `db:` `audit:` `console:` `file:` `visual:`. Each is observable and specific: quoted text, a number, a row predicate. Banned without a quote or number: "đúng", "bình thường", "ok", "works", "correctly", "properly", "as expected", "hiển thị đầy đủ".
- The oracle comes from the requirement, not from the code: never copy the implementation's current output as the expected value.
- `preconditions:` say which role/session, which data exists (seeded with the profile prefix), feature flags/settings.
- `automation:` the spec file that will implement it (`tests/<area>.spec.ts`), or `manual: <reason>` (e.g. native OS dialog, physical device) — manual is the exception and needs a reason.
- `stage:` (wave mode) the stage whose gate makes the TC runnable.
- `status: draft` until the case is finished: lint clean, and its expected values worked out by hand from the requirement; then `ready`. Removed by a spec change → `obsolete` (keep the row).

## 7 Priorities and size

- **P0**: when it fails there is no hand-over: money, lost data, access to what is not yours, or a main path with no way round. Decide it for the case: a P0 criterion does not make its cases P0. Each stage has at least one, its main path. A flow over several stages belongs to the last one it needs; a stage that only prepares has the rule table or the API call that shows it works.
- **P1**: everything else that was asked for or must keep working. **P2**: cosmetic, rare edges, exploratory.
- The size follows from §4. `qa.mjs lint` prints the number of cases and the share of P0. Above 12 cases, or above 8 with more than 4 in 10 P0: put them together, or write the reason in `test-basis.md`, one line `Size: <several features, or what makes this one larger>`.

## 8 Designing in parallel with the build (wave mode)

- Start as soon as the plan is final (after `wave check-spec`, the intent check and the plan check), while the builders work: `wave start` does not wait. You need no running app; everything except locators can be written now. `wave verify` of a stage refuses until the cases are ready and its P0 cases pass.
- Order your work by stage: S1's cases first, so they are `ready` when S1's gate turns `TREE CLEAN`.
- Regression TCs for existing screens (IMP/K) come early: automate and run them **before** the stage touching them lands — that run is the baseline for later comparison.
- A testability gap (control with no accessible name, no way to seed a state) → `build/inbox/lead.md` (`inbox/lead.md` before 5.3); never ask builders directly and never design around it silently.
- After each plan or spec change: `qa.mjs lint <slug>` (it reads the linked wave's task.md, plan and spec/spec.md) lists ACs added/removed/reworded and rules short of cases; update basis + cases, add a `changes:` line to each touched TC, then the lead stamps the test cases in the trace chain (`wave trace <slug> testcases --reason …`, or `--no-change`).

## 9 Changing cases, and what a defect adds

**After a defect or a complaint**, first look for the case, row or unit test that should have caught it, and correct that one (cite the requirement line). A case or a test that found the defect did its work: nothing is added. Write a new one only when none covers the behaviour: one per cause, a row before a case, at the level where the cause sits. It counts when the same command was red on the broken build and green on the fixed one. Is the fix already in? The owner of the code takes the fixed line out, sees red and puts it back.

**Every reported defect has a check that shows it, and that check shows nothing else.** A line or a row is enough. It is red until the repair and green after it, so it does not depend on the fault (for instance data it clears away only while the fault is there). What you only remark on, and do not report as a defect, gets no check. A defect that stays open with the person's OK (`deferred`): take its check out into a case of its own, P2, so that its old case turns green and a new fault there can be seen.

**When a finished case changes:** edit in place and append to the TC's `changes:` list `"<ISO> <who>: <what> — <why>"`; a changed `expected` names the requirement line that asks for it. `qa.mjs lint` refuses an expected value that changed after a run while `changes:` got no new line. In a wave the lead stamps the change (`wave trace <slug> testcases --reason …`). A review, when there was one, counts only for the set of cases whose `Cases:` line it cites. `testcases.md` is regenerated by every `qa.mjs lint`; `wave verify` refuses a map older than the yml or edited by hand.
