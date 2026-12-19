# Feature Wave 5.0

A skill set for [Claude Code](https://claude.com/claude-code): agree on intent and a clickable prototype first, then plan, build and verify on its own.

Skills: `task-brief` (intake), `feature-wave` (Phase A intent → prototype, then the build), `acceptance-testing` (browser acceptance tests), plus the agents they use.

```
Request → discover (code, docs, real screens, product pack) → frame X/Y → only real questions
→ intent.md ─ Gate 1: "did we understand the problem?"
→ req.md (options, breadboard, EARS rules, states, affected users/systems) + prototype.html (product controls, mock data)
→ independent UX + QA review ─ Gate 2: "is the proposal and scenario right?"
→ task.md → plan → build → verify → hand-off (enterprise: + plan gate and PR)
```

## Editions

| | solo | enterprise |
|---|---|---|
| Who approves Gate 1/2 | nobody waits: independent reviewer agents + `proto-check`; you check the result and correct when it drifts | product owner (Gate 1 intent, Gate 2 concept + prototype); policy owners resolve concerns |
| Where intent lives | `.wave/<slug>/` | `intents/<slug>/` Git repo at the product parent |
| Build plan | independent critic agent | Gate 3: independent `wave-critic` agent, no human |
| Delivery | demo; no commit/push unless asked | PR per repo; agent never merges or deploys |

The only file that differs is `skills/feature-wave/gates.md` (+ enterprise `CLAUDE-snippet.md` and `managed-settings.example.json`).

## Install

```
python3 tools/build.py                 # writes dist/solo, dist/enterprise and their zips
python3 dist/solo/install.py           # into $CLAUDE_CONFIG_DIR or ~/.claude, backs up what it overwrites
python3 dist/solo/install.py --dry-run
```
Restart Claude Code afterwards. Enterprise: paste `CLAUDE-snippet.md` into the project or organisation CLAUDE.md and fill in the role names.

## What is new versus 3.x

- `skills/feature-wave/front.md` — Phase A procedure: research ladder before asking, question classes, X/Y framing, gates.
- `templates/intent.md`, `templates/req.md`, `templates/decisions.md`, `templates/prototype-shell.html`.
- `prototype.md` + `scripts/proto-check.mjs` — draw the prototype from the product's own controls and check every path; `--req` checks that every rule R-n appears on a reachable screen. The prototype bar has a "Dấu thay đổi" switch that hides the review marks (Mới / Đã đổi / ≈); `?clean=1` hides all prototype chrome.
- `packs.md` — per-product knowledge and UI materials, never scenarios.
- `task-brief` routes journey/behavior changes to Phase A instead of asking its own questions.

## Maintainers

`base/` is the 3.x build machinery, `core/` the shared Phase A overlay, `editions/` the per-edition files.
```
python3 tools/build.py && python3 tools/lint.py dist/solo/.claude solo && python3 tools/lint.py dist/enterprise/.claude enterprise
node tools/test_prototype_shell.mjs core/skills/feature-wave/templates/prototype-shell.html
```
Put private product or project names that must never appear in the shared skill in `tools/private-terms.txt` (one per line, git-ignored); lint then fails on them.

Rule: a lesson about one product goes into that product's pack. Change the shared skill only when a defect reproduces on two products.

## License

MIT, see [LICENSE](LICENSE).
