# Test implementation & execution (T3–T5) — for test-engineer

## Contents
- 1 Setup once per repo
- 2 Start / reuse the app
- 3 Implementing a TC as a Playwright test
- 4 Healing rules
- 5 Run sequence and speed
- 6 Collect results; manual and mobile lane
- 7 Defect reports
- 8 Fix loop: confirmation + regression
- 9 Visual comparison
- 10 Hygiene

## 1 Setup once per repo

- `qa.mjs init <slug>` wrote `.qa/profile.yml`, `.qa/playwright.config.ts`, `.qa/lib/evidence.ts`. `bash <skill>/scripts/pw-setup.sh` installs the pinned `@playwright/test` + `yaml` into `.qa/node_modules` and the Chromium build it needs (already cached → no download).
- Project helpers live in `.qa/lib/` and are reused by every run: `auth.ts` (session per role → `storageState` files), `db.ts` (query helper from `profile.db`), `data.ts` (seed + cleanup with `profile.test_data.prefix`). Write them once from the profile; extend, never fork per feature.
- Auth: a `setup` step logs in / mints a session once per role and saves `.qa/.auth/<role>.json`; tests use `test.use({ storageState })`. Never log in through the UI in every test unless login is what the TC tests.

## 2 Start / reuse the app

- If the lead says the dev stack is running (wave mode usually), use it; check the profile `health` URLs first (`curl -sf`). Otherwise start with the profile `start` commands in the background with a known PID, wait on the health URL with `timeout`.
- Never build into a directory a running dev server uses. Never point at production.

## 3 Implementing a TC as a Playwright test

**Use it freely first**, before any test code: whole journeys, going back, twice, as another person, with odd text and at phone width ([`SKILL.md`](SKILL.md) step 2, about a third of the work). Report what is wrong as a defect (§7).

Explore before writing (Playwright "generator" pattern): open the page in the state the TC needs, read the accessibility tree (`page.locator('body').ariaSnapshot()`), then write the steps with what is really there. Read a screenshot only when the tree cannot show the state (canvas, video, image content), and then a viewport shot, not a full page (see §6 Looking at screenshots).

```ts
import { test, expect } from '@playwright/test';
import { shot, watchPage } from '../../lib/evidence';

test('TC-W-003 owner sees report evidence thumbnails', { tag: ['@TC-W-003', '@P0', '@AC-4'] }, async ({ page }, info) => {
  const watch = watchPage(page);                       // console errors + 5xx
  await page.goto('/k/' + data.listingId);
  await page.getByRole('button', { name: 'Báo cáo' }).click();
  await expect(page.getByRole('dialog', { name: 'Báo cáo đánh giá' })).toBeVisible();
  await shot(page, info, 'dialog-open');               // evidence for "ui:" expected
  expect.soft(await db.count(`... = $1`, [data.reviewId])).toBe(1);   // "db:" expected
  watch.assertClean();                                  // "console:" expected
});
```

- One `test()` per TC, for a data table one per row; title starts with the TC id; tags `@<TC-id>`, `@<priority>`, `@<basis ids>`. `qa.mjs lint --impl` checks every `ready` TC has its tag in `tests/`.
- Locators: `getByRole` / `getByLabel` / `getByText` with the exact UI text from the TC. CSS/XPath only for things without a role (a map canvas) — comment why.
- Web-first assertions (`await expect(locator).toBeVisible()`); `expect.soft` so one run reports every failing expected line. Compare what that line names, field by field: one comparison of a whole export, table or page goes red for the first fault and stays silent about the next. No `waitForTimeout` except a commented, measured reason.
- Every `ui:`/`visual:` expected gets a `shot()` at that moment; `db:`/`net:`/`audit:` expected are asserted in code, and the value is attached (`info.attach('db', { body })`).
- A case that covers a prototype place (`P-<id>`) runs its walks: `execFileSync('node', ['<feature-wave skill>/scripts/proto-walk.mjs', '--walks', '.qa/<slug>/walks.json', '--only', 'W-<id>', '--build', baseURL, '--out', '.qa/<slug>/evidence/walks/'])` inside its `test()`; exit 1 (a `MUST` difference) fails the case. `review` differences do not fail it: look at the picture, then write one `accept` line `{"has", "why"}` in walks.json or file a defect; `qa.mjs status` stays open until none is left. A `MUST` is accepted only with a `why` citing the line that approved it (`spec.md:<n>`), which the lead writes, not the executor. Attach the side-by-side `W-<id>.png`. `prototype: step … (the walk itself is wrong)` is a walk to fix, not a defect. Never add an `accept` line to get green.
- Data: seed in `beforeAll`/`beforeEach` with the prefix, clean in `afterAll` even on failure. Tests must not depend on each other's data or order. Use production-length text in fixtures (long court names, long notes): short fixture text hid a real layout overflow for a whole release.
- **When the environment cannot run a case** (no database, no emulator, a service that is not there): try to repair it, then record a `blocked` row in `manual.yml` with `actual:` (what you tried and what it answered), `needs:` (what must be there) and an evidence file. The case is then *not run here*: neither pass nor failure, listed first in the report and the hand-off. Never fake it. Without all three it counts as a failure, and so does a case that failed the last time it ran. In a wave the lead adds `wave limit` for the stage.
- Data-driven TC: loop over the `data` rows read from `testcases.yml`, one `test('TC-W-003 row 1: <what it is>', { tag: … })` per row, all with the tags of the case. Then each row is red or green by itself: when they share one test, a row that is red for a known defect hides a new fault in the next. Rows that need one long common setup may be steps of one test instead (`test.step('row 1: …')`, soft assertions). `qa.mjs collect` counts the rows by that name (`row 1`, `row 2`, …; steps inside a row do not count): fewer than the rows of the table is no pass.

## 4 Healing rules

Allowed without asking: a locator that changed name/role while the user-visible behaviour is the same; a wait for a real async state. Not allowed: changing or deleting an `expected` line, loosening an assertion, adding `test.skip`/`fixme` to get green. If the behaviour itself differs from the TC → it is a defect (§7) or the case misreads the requirement: then whoever has job `design` changes the case with the requirement line that shows it (test-design.md §9). Never a heal.

## 5 Run sequence and speed

```
node <skill>/scripts/qa.mjs start <slug> --run <run-id> [--build-id "$bid"]   # BEFORE the run
cd .qa && QA_SLUG=<slug> QA_RUN=<run-id> timeout <budget> npx playwright test <filters>
node <skill>/scripts/qa.mjs collect <slug> --run <run-id>
```
Run ids: `r01-dry`, `r02-smoke`, `r03-full`, `r04-retest-BUG-002`… (unique). `qa.mjs start` registers the run: its order, the build (`--build-id`, wave final run) and the version of each case. Runs are ordered by registration, not by name or collect time. `collect` refuses results produced before registration and a build that changed since. A new execution needs a new run id; `collect` refuses to re-write a run from changed result files. A registered run keeps QA not ready until it is collected. A run that produced no result files at all (setup broke) is closed with `qa.mjs abort <slug> --run <id> --reason "<why>"`; a run with results is collected, failures included. The one exception: raw results of a run whose wave build has since changed (the CLI checks it) may be aborted instead of collected. In a wave-linked QA every run is registered; `collect` refuses an unregistered one. The wave closes on the verdict as of the build's own last run (`qa.mjs status --json --upto <run>`): a later smoke for no build may fail it, never complete it.
File filters are regexes over the whole path: `npx playwright test report` also matches `.qa/<slug>/…` if the slug contains "report". Filter with `report.spec` or `--grep`.

**Parallel executors on one DB:** give each its own data scope (e.g. `QA_SCOPE=web` / `QA_SCOPE=adm`, prefix `e2e-qa-<scope>-`) and make the project teardown clean only that scope — otherwise one executor's teardown deletes the other's data mid-run. Manual cleanup without tests: `QA_SCOPE=<s> QA_SLUG=<slug> QA_RUN=cleanup npx playwright test --grep @__none__ --pass-with-no-tests` (global teardown still runs).

**Final run = one run id with every ready TC** (all specs, one scope; in a wave `qa.mjs start --build-id` prints what is left to run: always the P0 cases, and every case whose earlier pass no longer holds because its files, its test, a shared helper or the environment changed; `collect` adds the other results) plus a `manual.yml` that carries the manual/blocked rows (gates, mobile lane, branches the environment cannot reach) — that is the run the exit criteria read.

1. **Dry**: `--list` — every ready TC has a test; tests compile.
2. **Smoke**: `--grep @P0 --max-failures=<n>` — the whole P0 set, fail fast on environment breakage. In wave mode: per stage, right after its gate, `--grep "@P0.*@S<n>|@S<n>.*@P0"` or the TC list from `qa.mjs select <slug> --stage S<n>`.
3. **Full**: all ready TCs, only after the smoke is clean (or its failures are filed). In a wave: in the last stage, at the same time as `wave stage-check`, all ready cases but that stage's P0 ones, which the QA engineer runs. Use your own account and records. A case that changes what others read (a limit, a switch, the clock) waits until the audit has ended, and one that fails while the audit is on the app runs once more alone before it is filed. No product file is touched until both have ended.
4. **Flaky check**: a failure you cannot explain → `--repeat-each 3 --grep @<TC>`; report the ratio.

Speed levers (use them; record which in STATUS):
- File each defect **as soon as it reproduces twice** — do not wait for the run to finish. In a wave the lead gathers them with the findings of the reviews into one repair round.
- `workers` from `profile.run.workers` (default 1). Raise it only when every test seeds its own data and no test asserts global counts.
- Reuse `storageState`; reuse the running dev stack; one browser (Chromium) unless the profile lists more.
- Re-runs use `qa.mjs select` (confirmation + regression), not the full suite; the full suite runs once at the end on the hand-over build.
- Look for what makes a run long before you repeat it: a case that waits out a real limit (60 seconds, a day) sets a short limit through the product's own setting where it has one, and stays alone in waiting for the real one; the project's whole check command (build, lint, unit tests) is CI and no case; cases that wait and share no data run beside each other.
- A red case is read before the product is touched: is the test wrong or the product? A repaired test needs its own case again, not the suite.
- Long run (> 30 min) → tell the lead the ETA first and run it in the background with a completion line to wait on.

## 6 Collect results; manual and mobile lane

- `qa.mjs collect` reads `runs/<id>/pw.json` (+ `manual.yml`), maps tests to TC ids by tag, and writes `runs/<id>/results.json` (status per TC per viewport, error excerpt, evidence paths). The report reads only `results.json`. `qa.mjs status --json` prints the verdict for scripts (`wave close`).
- A TC that lists `viewports` passes only when each listed viewport passed in the latest run that covered it. A manual row must then name one of them as `viewport:`; `collect` refuses a row without one. A failure the latest run saw on any other viewport still counts. Editing a case's steps, expected results, viewports, data, role, surface, `covers`, `type` or `priority` makes its earlier results stale: run it again.
- `manual.yml` (TCs marked `manual:`, the mobile lane, and API, job or CLI cases that cannot run in Playwright; prefer a spec in `tests/` tagged `@api` that uses `request` or child_process, so it runs in project `api` and pw.json reports it; omit viewports):
  ```yaml
  - tc: TC-M-004
    status: pass        # pass | fail | blocked | skipped
    viewport: android-1080x2400
    actual: "Sheet shows '3/3 ảnh'; 'Gửi báo cáo' disabled"
    evidence: [evidence/TC-M-004/sheet.png, evidence/TC-M-004/db.txt]
  - tc: TC-M-005
    status: blocked
    viewport: android-1080x2400
    actual: "adb devices: list is empty; the emulator image is not installed"
    needs: "an Android emulator or a phone"     # without actual, needs and evidence it counts as a failure
    evidence: [evidence/TC-M-005/adb.txt]
  ```
- Mobile lane (Android emulator): `adb exec-out screencap -p > evidence/<TC>/<step>.png`, `adb shell uiautomator dump` for the node tree (assert on text/enabled from the dump, not on the picture alone), `adb shell input tap/text`. iOS simulator only if the profile says it exists. The installed build must be the hand-over build — record its version.
- **Looking at screenshots (context cost).** Every image you Read stays in your context for every later turn. The `shot()` files (full page) are evidence for the report and for humans; do not Read them. Prove each P0 result from the DOM first: the TC's `ui:` text, role and state in the ariaSnapshot, plus a layout check (`toBeInViewport`, bounding boxes not overlapping or overflowing). Read an image only when (a) the TC failed or is flaky, (b) the TC has a `visual:` expectation, or (c) the DOM cannot show the result (canvas, video, generated image). Then take a viewport shot at the TC's viewport (`page.screenshot({ fullPage: false })`, ≤1440 px wide) into `runs/<id>/peek/`, Read it once, and write what you saw into the result. One image per TC per run. A green assertion with a broken screen is still a FAIL; the layout check is how you catch it without an image.
- Something wrong outside any TC (free use) → a defect like any other: reproduce it twice, name the requirement line it breaks, file it; add a row or a line for it when no case covers that behaviour (test-design.md §9). No requirement line speaks about it, or it is a matter of taste → a remark in your last message, no BUG and no check; the lead decides.

## 7 Defect reports

Template `templates/defect.md` → `.qa/<slug>/defects/BUG-<nnn>.md`. Fields follow ISTQB CTFL v4 §5.5: id, title, date, author, test object (build/commit) and environment, context (TC, run, role, viewport), steps to reproduce, expected vs actual, evidence (screenshot, trace, console, network, DB excerpt), severity, priority, status, references (TC, basis ids), owner.

- Severity (impact): **S1** blocker — data loss, security hole, P0 flow impossible · **S2** major — a P0/P1 rule wrong, no workaround · **S3** minor — workaround exists / cosmetic on a key screen · **S4** trivial.
- Priority (fix order): P0 now · P1 this round · P2 may defer (user OK).
- Reproduce twice before filing. One defect per file. Neutral wording, facts only; a root-cause hint (`file:line`) is welcome, a fix is not.
- Owner: wave mode → the owner of the path from BRIEF §2; append to `W/build/inbox/<owner>.md` (`W/inbox/` before 5.3): `## <ISO> FROM <your handoff ID> — BUG-nnn <title>` + the BUG path + the exact re-run command (from `qa.mjs select <slug> --bug BUG-nnn`). Standalone → `owner: dev`, listed in the report's hand-off section.
- Lifecycle: `new → open → fixed → retest → closed` · `retest → reopened → fixed…` · `deferred` (S3/S4 only, with the user's verbatim OK as a quoted string in `user_ok:`; without it the defect counts as open). A defect file whose front matter has no valid `severity` (S1–S4) and `status` stops `qa.mjs status` · `rejected` (works as specified — lead decision with reason). Append a `history:` line on every change.

## 8 Fix loop: confirmation + regression

1. A builder/dev marks the fix (wave: inbox `RESOLVED by …: <commit or files>`; the builder already re-ran the TC command from the BUG file — required before claiming fixed). The BUG file's `test:` line says which test was corrected or added, and its red and green run (test-design.md §9).
2. Lead/executor: `qa.mjs select <slug> --since <BASE-or-last-retest-commit>` → TC list + reasons + `--grep` pattern:
   - **confirmation**: TCs of every `fixed`/`reopened` BUG;
   - **regression**: TCs covering IMP items whose `changed:` match files changed since the given revision, TCs sharing a basis item with the confirmation TCs, and what failed or was blocked last time. Not all P0: the stage smoke and the final run hold those;
   - **warning**: changed files no IMP covers → add the IMP item before the run and say which case reaches it already; a new row or case only when none does.
3. Register a new run (`qa.mjs start`), run, collect, set each BUG `closed` (pass, evidence) or `reopened` (fail, new evidence, `reopen_count+1`). `reopen_count` 3 → the lead: a fresh diagnosis and another approach. The person only for what belongs to them (feature-wave autonomous.md "Settle it yourself").
4. Batch: one retest run per fix batch, not per bug, unless a P0 blocks everything.
5. Final: when no S1/S2 is open → one full run of all ready TCs on the hand-over build → `qa.mjs report`.

## 9 Visual comparison

- Built in: the report shows, for every TC that failed earlier and passes now, the last failing and the latest screenshot side by side, and for every BUG its evidence vs the confirmation evidence.
- Optional baseline of existing screens (IMP/K regressions): capture them once before the change lands (wave mode: before the stage that touches them; standalone: a `git worktree` at BASE on other ports, only when the lead approves the extra build time). Use `expect(page).toHaveScreenshot({ mask: [dynamic regions], maxDiffPixelRatio: 0.01 })`; snapshots go to `.qa/<slug>/baseline/`. Same OS/browser for baseline and compare.

## 10 Hygiene

`timeout` on every run; own ports only; wait on background runs with `tail -f <log> | grep -m1 '<final line>'`; never `pkill -f` a pattern your own command contains; delete prefixed test data at the end (`profile.test_data.cleanup`) and confirm 0 rows remain; leave nothing running. Before ending each run, rewrite `.qa/<slug>/handoff/<name>.md` (≤60 lines): STATUS · done · open · next · EVIDENCE (run ids, counts, BUG ids).
