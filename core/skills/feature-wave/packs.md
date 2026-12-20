# Product packs — knowledge and materials per product

A pack makes prototypes look like the real product and gives Phase A facts it would otherwise ask about. It holds data only. It never holds a journey, a scenario, a validator or code that decides behavior.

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
  lessons.md       domain lessons learned from past waves, each with date and source wave
  ux.md            the product's settled UX patterns (entry points, import steps, dialogs, states, tables, assistant, wording), each with a source; new designs apply them, reviewers check against them
  ui/
    tokens.css     colors, fonts, spacing, radius extracted from the running product
    components.css component styles extracted from the running product
    components.md  catalog: component name → markup snippet → where it appears (screenshot)
    fonts.css      @font-face pointing at assets/ (optional)
    <widget>.css   CSS of an embedded widget scoped to its own shadow root, kept apart (optional)
    <widget>-light.css  the same CSS rewritten for light DOM under a wrapper class (`:host` → `.<widget>`), so prototypes can host and test it
    assets/        fonts, icons, images referenced by the CSS
    sample.html    static page showing the shell and every component; the pack's smoke test
    screens/       screenshots named <module>-<screen>-<width>.png; CAPTURED.md gives date and source
```

## Rules

- `ux.md` tables: `| ID | Pattern | Rule | Where | Check | Source |`. ID is `UX-n`. Check holds proto-check rules (grammar in the header of `scripts/proto-check.mjs`) or `review: <what a person must look at>`. Every row with a primary source carries a «verbatim quote» from it; a row with only screenshots or simulation is `unverified`, and its failures are warnings.
- `python3 -I <skill>/scripts/phase-a.py lint pack <pack> --verify --repo <code root>` checks that every «quote» appears in its own source: the help page (fetched and cached), or the repo file within the cited lines. An agent cannot pass it with a made-up source. Run it after every pack edit; without network it reports what it could not check.
- `python3 -I <skill>/scripts/phase-a.py lint pack <pack>` must pass: the help-sites line, and in every table whose last column is the source, a URL, repo path or `screens/` path, or the word `unverified`.

- Capture materials from the running product (DevTools CSS, DOM snippets, screenshots), with the capture date. A pack bootstrapped from an earlier capture or simulation is allowed: label it `captured simulation, not live` in README and CAPTURED.md, and replace it with live captures when access exists. Re-capture when the product changes visibly; old screenshots stay with their date.
- `capabilities.md` is updated at the end of each wave that adds, changes or removes a capability. Remove lines only with evidence the capability is gone.
- Domain lessons (for example how totals and line items must reconcile) go to `lessons.md` of that pack, never into the skill.
- Every fact in a pack cites a primary source (code path, help URL with date, screenshot). A note an agent wrote without one is a lead to verify, marked `unverified`, never evidence.
- No customer data, credentials or personal data anywhere in a pack.
