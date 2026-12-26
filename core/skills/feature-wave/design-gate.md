# Design gate — UI work (feature-wave step 2) and the likeness check (steps 3–5)

Why: approved designs were often built differently, because no one exported them as images, builders re-interpreted a text design, the visual audit checked rules instead of likeness, and tests used short fixtures. This gate makes the approved design a contract with images and checks the build against them, screen by screen, on real data.

When: the brief says `UI: yes`, or a stage touches screens, components, styles or copy. Skip for back-end-only waves and say so in STATUS.

## 1 Design source and decision

Use project tokens and the Design System. A canvas of Phase A (`I/canvas/`, prototype-canvas.md) is the wave's Design artifact: do not make a second one for the same screens. When supplied, follow the actual reference. For established `system` patterns or `provided` references, use an existing approved reference or prepare a Design artifact from the project system, export the target states and obtain independent UX PASS. Register `wave design-check SLUG Sn --review evidence/review/design-Sn.md` (`review/design-Sn.md`). This records review evidence only. Never generate the reference from the implementation being judged.
For `needed`, new identity or conflicting material choices, create the content, real states and a representative Design artifact, review independently and get one actual user direction. Use `wave approve` with the authentic quote and required review. Reuse only within the explicitly covered pattern. Manual mode and explicit sample gates retain user approval. If required tools or reference images are unavailable, proceed on unrelated work and report the exact missing input. Never substitute a standalone mock board.
Phase A waves: the prototype approved at Gate 2 (front.md) fixes the journey, places, states and copy. For new places its screenshots `<place>-<w>.png` in the Phase A review folder (front.md) are the structural reference (layout regions, components, order), not a pixel target: controls marked Approximate are rebuilt with the real design system. Existing places use real screenshots. Because it is built from the product's own controls, it is not a standalone mock board. A prototype drawn with a kit (prototype.md) also fixes the controls: the build uses the same components and props, and acceptance testing walks both side by side (`scripts/proto-walk.mjs`: steps, wording, states, look). What must stay the same and what may differ: [prototype-use.md](prototype-use.md).
Paths follow `wave paths SLUG`. Below, `<D>` is the design folder: `W/build/design` in a wave started with 5.3, the repo-root `design` folder in an older wave. Compare sheets go to `W/evidence/compare/` (`W/compare/`), builder sheets to `W/work/scratch/<builder>/` (`W/scratch/`). “Approved” means reviewed against the supplied pattern or expressly chosen by the user, as recorded in the ledger.

## 2 Design handoff (before any UI builder starts)

For every screen × viewport the stage plan builds:
- **`<D>/ref/<screen>-<w>.png`** — the approved board exported at that width. How: `Artifact` read of the user's artifact saves its page locally; render it with Playwright at width `<w>` and screenshot each board element (by its id, heading or `data-*` attribute). If the boards cannot be isolated (a canvas), ask the designer session to export one PNG or one standalone page per board. **No ref PNG → that screen is not built.** A screen built from what exists ([from-existing.md](from-existing.md)): the picture is a screenshot of the running screen it follows, at that width, and its rows of req.md stand for the contract below.
- **`<D>/screens/<screen>.md`** (≤40 lines) — the build contract: artboard name and viewports · regions top→bottom, each with component (from the DS), spacing and type token · states (empty, loading, error, 0/1/many) · **real-data state**: the longest real values the screen must hold (query the DB for max lengths, or real generated text — e.g. a 232-character question, a 3,000-character critique) and how to load them (seed script or real account) · interactions.
- Lock both like the API contracts: a change needs a Change log line, a new export and the affected builders' inboxes.

## 3 Likeness check (builder, verifier, user)

Tool: `node ${CLAUDE_SKILL_DIR}/scripts/design-compare.mjs --ref <D>/ref/<screen>-<w>.png --url <url> --out W/evidence/compare/<Sn>/<screen>-<w>.png [--storage <state.json>] [--wait <selector|ms>] [--full]` → one sheet DESIGN | BUILD | DIFF (red = differs) and a JSON line with `mismatch` (share of differing pixels). Playwright comes from `.qa/node_modules` (acceptance-testing `pw-setup.sh`) or the project.
- **Builder** (before DONE): runs it on the real-data state for each owned screen × viewport, fixes visible drift, lists sheets + mismatch in EVIDENCE.
- **Verifier** (step 4): re-runs it, looks at each sheet once; visible drift in layout, spacing, type, component, colour, or a broken long-text state = P1 gap. Mismatch is a signal, not an oracle: dynamic data differs by nature; judge the structure.
- A screen built from what exists: put both pictures side by side and go through the list of from-existing.md; the content differs, so the number of differing pixels says nothing.
- **User** receives the demo and links to sheets at handoff. In manual mode request acceptance. A designer session, when there is one, signs the same sheets (`DESIGNER` line in STATUS).

## 4 Design ACs (add to the spec)

- `AC-n | Where <screen> is rendered at <w> px with the real-data state, it shall match <D>/ref/<screen>-<w>.png in layout, spacing, type and components | verify: design-compare sheet, verifier OK + current design decision | P0`
- One AC per designed state (empty, error, loading, long text).
- Quality floor (P1): no horizontal scroll at 390 px · tap targets ≥44 px · body text contrast ≥4.5:1 · visible keyboard focus · `prefers-reduced-motion` respected.

## 5 Build rules (copy into BRIEF §1 for UI builders)

- Read `<D>/screens/<screen>.md` and look at `<D>/ref/<screen>-<w>.png` once (the BRIEF header gives `<D>` for this wave); load the `frontend-design` skill.
- Copy structure, spacing and type from the screen spec; only DS components and tokens. A missing token or component → the lead's inbox (`W/build/inbox/lead.md`, `W/inbox/lead.md`), never a local invention.
- Copy text from the design, in the user's language; no lorem ipsum.
- Prove layout with DOM checks first (`toBeInViewport`, bounding boxes); read at most one image per screen per round; ≤10 images per slice.

## Anti-slop checklist (from the `frontend-design` skill's calibration — the brief's or design's explicit choices always win)

- [ ] Tokens match design.md exactly; no new colours, fonts, radii or shadows.
- [ ] None of the default clusters unless asked for: cream background + serif display + terracotta accent; near-black + one acid/vermilion accent; identical rounded cards with the same soft shadow; gradient washes as decoration; broadsheet hairlines everywhere.
- [ ] No template chrome: ALL-CAPS eyebrow over every heading, `A · B · C` meta strings, `→` on every link/button, one accented word per headline, 01/02/03 markers on things that are not a sequence, emoji as icons, fade-up on every section, hover effects on every card.
- [ ] One primary action per screen; hierarchy readable in a 3-second glance.
- [ ] Real content and copy: plain verbs, sentence case, errors say what happened and how to fix it; empty states invite the next action.
- [ ] Consistent with existing screens (case B): the same spacing, radius and component for the same role.
- [ ] Every designed state exists in the build (empty, loading, error, long text, 0/1/many).
- [ ] Quality floor holds at 390 px (scroll, tap targets, contrast, focus, reduced motion).

## Visual convergence

Look-class misses are 8 of 17 recorded quality misses. The loop that does not converge is "adjust and resubmit the same direction".
- The lead never passes its own visual work. A UX designer or the user decides, on compare sheets at the reference viewport with real content.
- After two rejections of the same screen, stop iterating: show at least three clearly different directions (frontend-design), each as one representative screen, and ask for one choice.
- Record each rejection with its words in STATUS. Feed the reason into the next direction, not into a patch.

## Significant changes and pilot

For a new visual language or unclear direction, inspect the project and relevant authorized references. Present 2–3 distinct directions only if the choice changes the result. Respect provided designs. For new UX, give ux-designer the user task, token source, real content extremes and references. Use the returned design handoff to create the artifact. Before showing significant changes, send an independent unnamed ux-designer the job, tokens, exported artboards, viewport list, representative data and relevant measurements. The lead saves the returned Markdown unchanged at W/evidence/review/design.md (W/review/design.md). Register significant single-screen changes with `wave plan ... --design-review`. Record the applicable decision from §1 per stage. Use separate review paths when contents differ. Require one final Verdict: PASS line. Resolve blocking findings before the user chooses. Reuse the review on unchanged shared patterns.

For repeated patterns or a redesign, build one end-to-end pilot through actual UI, API and persistence where applicable. Verify long text, failed/empty states, keyboard, narrow viewport, responsive layout and any affected motion or canvas. A fresh VERIFIED pilot unlocks automatic rollout. Manual and legacy waves wait for user acceptance. Freeze the validated components and rerun affected checks if shared tokens change.

Use --wait with a real ready selector to avoid incomplete screenshots. The comparison script writes .metrics.json beside the sheet. Inspect horizontalOverflow, canvas CSS vs backing size and --dpr 1 or 2 as appropriate. For motion, --action '<safe selector>' clicks once and records requestAnimationFrame intervals during the interaction and following second. Use an isolated test account and a non-destructive same-page action. Check sample count, p95, worst interval, and frames over 50ms against a comparable baseline on the same device. Zero samples, navigation or headless-only measurements cannot establish perceived smoothness. Check native and enlarged sharpness by eye. Compare like states. Metrics supplement the real-flow checks.
