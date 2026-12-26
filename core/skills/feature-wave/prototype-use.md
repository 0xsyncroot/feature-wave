# From the approved prototype to the build

The prototype approved at Gate 2 is the design intent, not a picture to copy. A real build differs: other components, real data, another screen width, later changes. So the build is checked against what was approved, not against pixels. The method follows ISO 9000 (a defect is an unmet stated requirement; a departure is allowed before building by a deviation permit, after it by a concession, and both are recorded) and visual test practice (a reference changes only when someone accepts the change). No source gives a percentage of likeness or a pixel tolerance, so none is used here.

## What the build must keep

| Level | What | When it differs |
|---|---|---|
| **Must** | the rules; every step of the journey; every screen and state; the words of headings, buttons, fields and messages; whether a control is off, open or chosen by default | a defect, unless a line of decisions.md, spec.md or req.md approved it |
| **Judge** | the same words on another kind of control; another order; something added; plain text that differs; another look than the product's kit | look at the two pictures: does the user still reach the goal with the same information, no harder, with the product's own controls? Yes → one `accept` line with the reason. No → a defect |
| **Free** | pixels, spacing within the design system, sample data, code | nothing to do |

- A control of the real design system beats the one drawn in the prototype (`fw-approx` always does); the words and the result stay. At 320–390 px the layout may change, no information or action may be lost (WCAG 2.2 reflow).
- The builder never approves a departure. They report it with its reason; the lead decides before it is built, or QA judges it after. A departure that changes a rule, a step or a word goes back to req.md and Gate 2 (front.md, Feedback at Gate 2).
- An approved departure is one line under `## Khác bản đã duyệt` of spec/spec.md: `- P-items · <what differs> · vì: <why> · LEAD|USER <date>`. `accept.why` in walks.json cites that line (`spec.md:<n>`).

## One id through every step

A screen that was not drawn ([from-existing.md](from-existing.md)) has the same ids, taken from req.md: spec, plan, mission and test cases know it. It has no walk; it is compared with the screen it follows, by eye and with the list in that guide.

`proto-check` names each screen and state of the prototype: `P-items`, `P-items/error`. The same id is used everywhere, and each step has a check that stops when one is dropped:

| Step | Uses the id for | Stops when |
|---|---|---|
| spec/spec.md, "Màn và trạng thái" | `phase-a.mjs map <W>` prints the lines; add how the build gets into the state | `lint spec`: a state has no line, or other words than approved |
| plan/plan.md, `Screens:` of each stage | which stage builds it; `Unchanged: P-x — <why>` for one that stays | `wave check-spec`: a screen is in no stage |
| Build | `wave mission` gives the links that open each screen in each state | the stage smoke runs its walks |
| Test design, `.qa/<slug>/walks.json` | `proto-walk.mjs --init <proto-check.json> --walks <file>` drafts one walk per id | `qa.mjs lint`: a state has no walk and no reason |
| Test run | `proto-walk.mjs` takes the same steps on both and prints Must and Judge differences | a Must difference fails the case; `qa.mjs status` stays open until every Judge difference has its line |
| Later change | the new wave's prototype draws the changed screens, or req.md names what they follow; older walks run as regression for the screens it touches | an older walk differs and the new spec does not name that change |

## After release

The running product and the living spec say how it works now; the prototype stays as the dated record of what was approved, and nobody edits it to match. A change on purpose goes the usual way: req.md or spec.md first, then a new prototype of the changed screens (their first drawing is the product as it is today), then code and tests. In the older walks.json, a walk the change replaces gets `"skip": "replaced by <wave> P-x"`; the others must still pass. A small fix that alters no word, step or state needs no prototype: the older walks prove it.
