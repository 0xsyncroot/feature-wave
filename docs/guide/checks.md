# What is checked, and by whom

[Enterprise](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md) · [Solo](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md) · [Steps](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md) · **Checks** · [Install](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/install.md) · [Background and limits](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md) · [Workflow reference](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md)

Two kinds of checker, on purpose:

- **Script.** A program. The same input always gives the same answer, so it cannot be talked into a pass. It blocks the next step.
- **Independent agent.** A separate agent that did not write the work. It judges what a program cannot, such as whether a design is sound. The author never grades its own work.

What each row means, in plain words:

| Audit | What it catches | How |
|---|---|---|
| Requirement traced | A criterion that got lost between the request and the plan, or that nobody can test | `wave check-spec`: every criterion is in the spec with a test command and a priority |
| Plan and architecture | A wrong design, a missing rollback, a risky data change | `wave-critic` reads the plan before any code; destructive steps need target, backup, dry run and rollback |
| Product UX patterns | A screen that breaks how the product already works | `proto-check --ux` clicks through every state of the prototype and runs each rule from the product's `ux.md`; the reviewer judges the rest |
| Sources are real | An agent inventing a fact or a quote | `lint pack --verify` opens each cited page or file and looks for the exact quote |
| Test this environment cannot run | A wave that stops for a missing database, or one that calls the test passed | `wave limit` records what was tried and what is needed; the wave goes on. The case shows as not run here, a failure stays a failure, and `wave released` refuses until it ran |
| Lessons from every wave | Lessons forgotten, or written from memory | The script writes each event down when it happens (repairs, environment limits, returns, complaints, blocks, extra review rounds); start and verify wait for its cause, close for a lesson or a reason for none. `lessons apply` adds them as small edits and refuses duplicates |
| Lessons stay current | A lesson that no longer holds, or a lessons file too long to read | `lint pack` warns on long or duplicate lessons, missing sources and lessons unconfirmed for 90 days; `lessons apply` confirms the ones a wave used and archives outdated ones |
| Requirements have sources | A rule, limit or message the agent made up | `lint req`: every option, rule and state of `req.md` names a source; cited lines, decisions and UX patterns must exist (code paths and URLs are matched by form only); a rule the agent decided alone may not set a number. The concept reviewer opens each source |
| Questions only after research | A question the code, the help pages or the web could answer | `lint discovery`: each unknown lists the code searched and the web queries with what they found; `lint intent`: a question cites its unknown |
| Build detail for every approved rule | A builder or auditor guessing data, messages or edge cases the prototype did not show | `lint spec` (5.3 waves): `spec/spec.md` has a section per rule of `req.md` with scenarios, a boundary case for a number and a check; no rule `req.md` lacks; a changed `req.md` makes it stale; `spec/checklists/requirements.md` checks the wording |
| Tasks match the plan | Builders splitting work their own way, or two parallel tasks editing one file | `wave check-spec` (5.3 waves): `plan/tasks.md` covers every stage, names owned files, and no `[P]` task shares a file |
| Wave folder stays tidy | Probes, Playwright scripts, copies and stray files spread across the wave | `wave start`, `verify` and `close` refuse a file outside the layout and any script or tool output inside the wave; scripts go to `.qa/<slug>/probes/`, deleted at close; close also refuses loose scripts at the `.qa` root |
| Feedback changes every file | A review comment fixed in the prototype only, so the requirement and the build plan disagree with what was approved | `lint concept`: the storyboard has the requirement's screens, links and rules per screen; the newest reviews carry the fingerprints of the current `req.md` and `prototype.html`; the approved intent has not changed |
| Nothing of the requirement is left out of the prototype | A prototype with only the happy path; a generated draft shown as a design | The draft is made from `req.md` by script; the gate refuses a screen, link, rule or state that is missing, and a screen that is still the draft. The click-through fails on a state no click reaches |
| Real controls, not look-alikes | A pretty screen made of controls the product does not have, or a copy of a screen that has changed since | With a kit, `proto-gen` refuses a hand-drawn button or field and an unknown component, and warns when the kit is older than the code |
| Build keeps what was approved | A build that passes its tests but lost a word, a default, a state or a step people approved; or a team arguing over pixels | One id per screen and state of the prototype runs through spec, plan, build and tests, and each step stops when one is dropped. `proto-walk` takes the same steps on both. A lost step, word or state is a defect; another control, order or look is judged once with its reason; pixels are never compared ([method](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/core/skills/feature-wave/prototype-use.md)) |
| Prototype not hand-made | A prototype edited by hand to look right | `lint concept` rebuilds it from the storyboard and compares the bytes |
| Code quality | Bugs and regressions in the diff | `code-reviewer` reviews every stage; `wave verify` refuses the stage without its PASS |
| Security | A change to login, tokens, permissions, payments, uploads or migrations that nobody reviewed for security | The script sees those file names and refuses the plan until it names the risk; then `security-engineer` must write a PASS before verify |
| Performance | A slow query or job that nobody measured | The script sees queries, jobs, imports or a time/volume limit and requires a budget line; verify needs a file with `Budget:`, `Measured:` and `Result: PASS` |
| Test first | A fix with no proof that the test could fail | Each P0 task records a `RED:` line, the failing check before the fix. The script checks that the line exists; the run itself is in the test transcript the auditor reads |
| Works on real data | Code that passes tests but not the real flow | `wave verify` needs real-data evidence (E3) and one MET row per criterion; `wave-auditor` checks each one |
| Review matches the build | A review of old code used for new code, or a later failing round ignored | Each review and audit cites `Snapshot: <sig>` from `wave snapshot`; `wave verify` counts only rounds for the current build, and all must pass |
| Test result is current | An older passing run collected late over a newer failure; desktop passed but mobile never ran; a test case edited after its run | `qa.mjs start` fixes run order before the run; a test case passes only when every listed viewport (test point) passed; an edited case makes old results stale; `wave close` recomputes the result for this build |
| Approved plan is the built plan | A spec changed after the plan review | Enterprise: the plan review cites `Spec: <sha256>`; init, start, verify and close refuse a later spec without a new Change log line |
| No change outside the plan | A file changed that no stage declared and nobody checked | `wave close` lists every file changed since BASE; each must be declared or explained with `wave scope --reason`, bound to the file's hash |
| Old behaviour still works | A fix that breaks a flow users already rely on | Each keep-working item (K-n) is a spec row with a check; close needs the auditor to mark it MET |
| A person tried it | Software that passes every check but is not what was wanted | After close, an invitation to try the build; only a person's verbatim reply is recorded as acceptance, for that build |

For security and performance, the script only decides **when** a review is required, from file names and criteria. Whether the change is safe or fast enough is still decided by the reviewer or by the measurement.
