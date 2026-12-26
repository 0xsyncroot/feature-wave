# Product packs — knowledge and materials per product

A pack makes prototypes look like the real product and gives Phase A facts it would otherwise ask about. It holds data only. It never holds a journey, a validator or code that decides behavior; scenarios appear only as the living spec's record of approved behaviour.

## Location

First match wins (say which pack was used in discovery.md):
1. `<product parent>/.product/` (shared with the team, next to the repos)
2. `${CLAUDE_CONFIG_DIR:-~/.claude}/packs/<product>/`

Pick a pack by the product actually named in discovery (repo names, app URL), not by keywords in the request. No pack → use the project design system; none either → say so at the gate.

## Layout

```
<pack>/
  README.md        product in 10 lines: users, main modules, URL, how to log in for screenshots, and `- Help sites:` with every help domain and product name
  capabilities.md  what the product already does, one line each, with a source (help URL, screen, repo path)
  glossary.md      domain terms, their meaning, and terms that are easy to confuse
  lessons.md       domain lessons from past waves: groups with a `Summary:` line, one row each `situation → what to do`
  lessons-archive.md  lessons moved out as outdated or unconfirmed (written by `phase-a.mjs lessons apply`; waves do not read it)
  specs/<domain>/spec.md  living spec: how the product behaves today, rules + scenarios (templates/living-spec.md)
  ux.md            the product's settled UX patterns (entry points, import steps, dialogs, states, tables, assistant, wording), each with a source; new designs apply them, reviewers check against them
  ui/
    tokens.css     colors, fonts, spacing, radius extracted from the running product
    components.css component styles extracted from the running product
    kit/           React products: the product's own components, built by scripts/proto-kit.mjs (prototype.md, "The kit"); kit.config.json is edited, the rest is generated
    components.md  catalog: component name → markup snippet → where it appears (screenshot)
    fonts.css      @font-face pointing at assets/ (optional)
    <widget>.css   CSS of an embedded widget scoped to its own shadow root, kept apart (optional)
    <widget>-light.css  the same CSS rewritten for light DOM under a wrapper class (`:host` → `.<widget>`), so prototypes can host and test it
    assets/        fonts, icons, images referenced by the CSS
    sample.html    static page showing the shell and every component; the pack's smoke test
    screens/       screenshots named <module>-<screen>-<width>.png; CAPTURED.md gives date and source
```

## Living spec

How the product behaves today, one file per domain (after OpenSpec). It is product behaviour, not a design doc: no architecture, APIs or tables.
- Where: `<pack>/specs/<domain>/spec.md` when discovery.md names a pack, else `<repo>/docs/specs/<domain>/spec.md`.
- Read it first: in Phase A, before code, run `node <skill>/scripts/living-spec.mjs show <domain>` (`--pack P` or `--root R`). spec/spec.md, written after Gate 2, then carries `Domain: <domain> · base: <fingerprint it printed, or new>`; the domain defaults to the wave slug.
- Each `### R-n · …` rule heading of spec/spec.md is a delta: ADDED by default, or ends with `· delta: MODIFIED <domain>-<k>` / `· delta: REMOVED <domain>-<k>`, citing an id `show` printed.
- `wave close` merges the deltas (`living-spec.mjs merge W`, `--dry-run` to preview). Another wave may have closed on the same domain meanwhile: the merge goes through and lists what that wave changed, so read those rules against yours. It refuses an unknown id, a rule both waves change, and a file changed by hand: read it again, reconcile, update the base. Removed rules move to `## Removed`; nothing is deleted; a second merge adds nothing.
- Never edit it by hand: a change of behaviour goes through a wave.

## Rules

- `ux.md` tables: `| ID | Pattern | Rule | Where | Check | Source |`. ID is `UX-n`. Check holds proto-check rules (grammar in the header of `scripts/proto-check.mjs`) or `review: <what a person must look at>`. Every row with a primary source carries a «verbatim quote» from it; a row with only screenshots or simulation is `unverified`, and its failures are warnings.
- `node <skill>/scripts/phase-a.mjs lint pack <pack> --verify --repo <code root>` checks that every «quote» appears in its own source: the help page (fetched and cached), or the repo file within the cited lines. An agent cannot pass it with a made-up source. Run it after every pack edit; without network it reports what it could not check.
- `node <skill>/scripts/phase-a.mjs lint pack <pack>` must pass: the help-sites line, and in every table whose last column is the source, a URL, repo path or `screens/` path, or the word `unverified`.

- **On the default set** (the short way to a product's own controls when it is not React): `ui/theme.css` sets the `--ui-*` values measured on the running product and restyles only what differs; `ui/components.md` holds only the patterns the product draws its own way (shell, page head, grid, dialog), which win over default patterns of the same name. Everything else, with lists, dates, dialogs and checks, comes from [default-ui](default-ui/components.md). proto-gen picks this up from `theme.css`. Put a generated picture next to a real screenshot of the same screen before use.
- Capture materials from the running product (DevTools CSS, DOM snippets, screenshots), with the capture date. A pack bootstrapped from an earlier capture or simulation is allowed: label it `captured simulation, not live` in README and CAPTURED.md, and replace it with live captures when access exists. Re-capture when the product changes visibly; old screenshots stay with their date.
- `capabilities.md` is updated at the end of each wave that adds, changes or removes a capability. Remove lines only with evidence the capability is gone.
- Domain lessons (for example how totals and line items must reconcile) go to `lessons.md` of that pack, never into the skill.
- `lessons.md` stays short enough to use: each `## ` group has a `Summary:` line; a table `| Date | Lesson | Confirmed | Source |` (Confirmed is optional until a wave confirms a row); each lesson is one line `situation → what to do`, at most 200 characters, its story in the cited file; at most 40 lessons. `lint pack` warns on each of these, on near-duplicate pairs to merge, and on a lesson not confirmed for 90 days.
- Lessons come from the retro (ledger.md "Retro"): its events are explained during the wave, its lessons drawn at the end, never from memory. They stay current through the waves that use them: `phase-a.mjs lessons apply` adds and sharpens rows, stamps the date and wave on each lesson a wave confirmed, and moves to `lessons-archive.md` each one marked `outdated` (with its evidence) or unconfirmed for 180 days. Nothing is deleted; a row comes back from the archive with a fresh source.
- `lint pack --repo <code root>` (repeatable) also warns when a cited file no longer exists: re-check that fact.
- Every fact in a pack cites a primary source (code path, help URL with date, screenshot). A note an agent wrote without one is a lead to verify, marked `unverified`, never evidence.
- No customer data, credentials or personal data anywhere in a pack.
