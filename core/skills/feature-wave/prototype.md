# Drawing the prototype (Phase A6)

Input: approved intent.md, req.md (breadboard, rules, states), `I/ref/` screenshots of the real attach point, the product pack or design system. Output: one self-contained `I/prototype.html` (`I` per gates.md), `I/review/proto-check.json` and per-place screenshots.

## Rules

1. **Materials, not scenarios.** CSS, fonts, icons and component markup come from the product pack ([packs.md](packs.md)) or the project's design system. The journey comes only from req.md. A pack never supplies screens or flows.
2. **Start from the real screen.** The first place reproduces the real attach point from `I/ref/` with real controls; without a live screenshot use the pack's closest captured screen and say so at the gate. Mark every added element `class="fw-new"` (badge Mới) and every relabelled or modified existing element `fw-changed` (badge Đã đổi). Existing controls outside this change get `data-static`.
3. **Missing material is reported, not invented.** No matching control → closest pack primitive with `fw-approx` (badge ≈), including inside a new block; list each in the hand-off. Layout glue the pack lacks goes in `<style id="proto">`, never in the product block. No pack and no design system → neutral styling, said at the gate.
4. **Mock data only.** Invented but realistic values with extremes (long names, many rows, zero rows). Never customer data, secrets or real identifiers. Steps the prototype cannot perform (picking a file, a server call, another role's action) are buttons with `fw-sim` and a `[Giả lập]` / `[Simulated]` label.
5. **Every path clickable.** Each breadboard connection is a working control. Include success, error, recovery and empty paths. Include a permission-denied path only when req.md has a role that can reach the place without the right; otherwise write `n/a — <reason>` in the states table.
6. **Traceability.** Each place has a `fw-note` with its rule IDs (hidden until the reviewer toggles notes). Every R-n is shown on at least one reachable place; a rule that cannot be shown (server-only, another role) says `no-proto: <reason>` on its req.md line. proto-check `--req` enforces this.

## Markup and state

The shell ([templates/prototype-shell.html](templates/prototype-shell.html)) documents the contract in a comment. In short: one `<section class="place" data-place data-title>` per place; `data-go` navigates; `data-set="k=v;k2=v2"` changes state; `data-enter` sets state when a place opens; `data-show-if` / `data-hide-if` take `k=v,k2=v2` (all must hold; `*` any value, `!v` not v); `<body data-init>` is the starting state; `data-capture` and `data-bind` carry typed values. Prefer one place with conditional parts over duplicated places when only data differs. Reset keys a place does not need with `data-enter` to keep the state space small; raise proto-check `--limit` only when the warning appears. `prototype.html?place=<id>&state=k=v;k2=v2` opens any place in any state (for design-compare and screenshots); `&clean=1` hides prototype chrome; the bar's "Dấu thay đổi" switch hides only the review marks. Widgets whose CSS targets a shadow root are rebuilt in light DOM from the pack's light-DOM CSS (packs.md); fixed-position product layers start below `var(--fw-bar-h)`.

## Steps

1. Storyboard: from req.md list places in order with affordances, targets and rule IDs; mark the happy path.
2. Copy the shell to `I/prototype.html`, paste the pack CSS files whole and unedited into `<style id="product">` (never retype, trim or summarise them; overrides go in `<style id="proto">`), build the places.
3. Self-check: `node ${CLAUDE_SKILL_DIR}/scripts/proto-check.mjs --file I/prototype.html --places <ids from req.md> --req I/req.md --main <happy path a>b>c> --out I/review/`. It explores every reachable (place, state), clicks every control, and fails on missing or unreachable places, wrong targets, controls never visible, inert buttons, horizontal scroll at 390 px, console errors and rules no reachable place cites. Screenshots follow the happy path. Fix until it passes; a stop at the state limit is a warning to simplify state.
4. Structure check of the first place: `design-compare.mjs --ref I/ref/<screen>.png --url "file://…/prototype.html?clean=1" --out I/review/compare-<screen>.png`. `?clean=1` hides the prototype bar and badges. The ratio is a signal only; reviewers judge regions, components and order.
5. Hand to the A7 reviewers: storyboard, proto-check output, screenshots, ref images, approximations.
6. Publish or attach the prototype as gates.md "Design tooling" says. Elements the pack lacks are designed with the `frontend-design` skill, then marked `fw-new` and listed.
