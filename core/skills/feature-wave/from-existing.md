# Building a screen from what the product already has

A prototype answers what nobody can see yet. When the product already shows the same kind of screen somewhere, the picture exists: put the parts together and build the real thing. The question is never whether a screen is small or simple. A new screen with twenty fields needs no drawing when the product has that layout, those controls and that way of working already; a single button needs one when nothing in the product behaves like it. Tried on 38 screens of five earlier waves: 15 needed no drawing, and the six blockers that only a picture showed were all on the other 23. What decided was mostly the way of working, seldom the layout.

Look around while you list the screens of the breadboard, because a picker or a dialog that is there already changes the list. Then answer per screen, before anything is drawn (A5). It goes into req.md as the table "Đã có sẵn ở đâu"; the script reads the table and decides, nobody goes by feeling. In light work without a wave the same five questions are asked in your head, and the answer is one line of the plan ([direct.md](../task-brief/direct.md)).

## Five questions per screen

| Part | It exists when the product already has | Proof in the table |
|---|---|---|
| bố cục (layout) | a screen with the same regions in the same order, for the same kind of job: find and list, enter and save, compare and choose, follow a process. Something new beside what is there already has its place too: nothing gets pushed away, and there is no second main button | the component of that screen, `file:line` |
| control | every button, field, table, dialog and message of the breadboard, as a component in use today, and used for this: a notice that vanishes after five seconds is no example for an error the person has to act on, when the product shows such errors in another way elsewhere. New artwork or a new icon does not exist yet | the name in backticks as the code writes it, `file:line` |
| tương tác (interaction) | the same way of working: what a click does, when input is checked, how it is saved, undone and confirmed | the handler `file:line`, or the help page that describes it |
| vào/ra (way in, out and back) | the same kind of way in, and an answer to: the person leaves half-way, or wants to change something afterwards. How do they come back, and what is lost? | the menu, route or button `file:line` |
| trạng thái (states) | how empty, loading, error, no permission and many rows look for this kind of data, and every other thing the screen has to tell apart: chosen or in use, saved or only typed, unfinished. "There is an error state" does not cover a meaning the product never showed | the place that shows them, `file:line` |

All five named, and nobody asked to see it: the screen is built directly. One part that exists nowhere: write `chưa có: <what is missing, and the names you searched, where>` and the screen is drawn; that one row is enough for it. A small dialog that is the same everywhere takes one row, `tất cả`. The other screens of the same request are not drawn because of it. A missing part that can be shown by itself (a bar, a dialog, a mode of a table) is a place of its own in the breadboard: that one is drawn, the screen around it is built and names it with `vẽ ở`. Do several screens need the same missing part? Draw it once: on the others write `vẽ ở <the screen that shows it>`.

## How to look, so that the answer is right

1. **Name the job, not the screen.** "Pick several people and give them one shift", not "the shift assignment screen". Then list the other words the product and its help use for that job.
2. **Wiki and help pages first**, when there are any: they name the screens that do this job, in the words of the business. The pack (`capabilities.md`, `ux.md`, `ui/components.md`, `kit.md`) comes with them. A page tells you that it exists and how it is used; it can be older than the code.
3. **Then the code.** Search the labels and routes you found, open the component behind each (`codegraph_explore` with the exact name, else Grep). Read it whole, with the components it is made of; a pack or a help page is where the search starts, not where it ends. A name that sounds alike is no proof; what the code does is. That something does not exist is shown by a search over the whole code too.
4. **Then the running screen:** go through it once, and keep a screenshot in `I/ref/` for each screen you name. It is the picture everybody looks at instead of a prototype. It cannot be opened here: say so at Gate 2, and the builder's first step is to open it.
5. **Take the one that is the standard today.** Two candidates: the one more screens use and that was changed more recently (count the imports, `git log -1 -- <file>`); when a user would see the difference, end `Khác chỗ đó` with `không theo <the other>: <why>`, so that nobody picks it up again. Never a component marked deprecated, a screen being replaced, or a one-off nobody followed.
6. **Say the difference so that nothing is left to choose.** `không` only when a user could not tell the two apart except by the data. Otherwise one sentence with all of it: the fields or columns in order, in their words · the values of every choice · the words of each new button and message · where a new button or menu entry sits · what of the other screen is left out. If two builders would read it and build two different things, that part does not exist yet: `chưa có`. Existing steps in a new order do exist, when the sentence says what opens after what and what has been saved by then.
7. **What the product does everywhere wins**, also when you would do it better: the new screen does the same, and your doubt goes under "Điểm đáng lo" of req.md. Only what serves this case and exists somewhere may differ.

What looks like a match and is not one:
- the same table, but here people also edit in it: the interaction does not exist until you find a table that is edited like this;
- a screen for one record, used for fifty at once: look at the state "many" again;
- a control stretched to do something it was not made for;
- a screen of another product or another design system in the same repo;
- the same look, for another person: a manager's screen on a desk is no example for a guard with a phone.

## What the script decides

`phase-a.mjs lint req I` prints which screens are built from what exists and which are drawn. It checks that every screen has its five parts, each cited line is there, each name in backticks stands in the file cited beside it (a warning when it is not near that line), and a screen named by `vẽ ở` is really drawn. A row that names no place counts as missing, and its screen is drawn. **PASS means only that the places are there.** Whether they do the same job no script can tell: a table filled in without looking passed too, and the `ux-designer` found every wrong row of it. Nothing is built before that review.

- **Drawn all the same:** `- Vẽ: <screen> — <why>` under the table, when the person wants to see it, or when two ways would both work and only looking can decide.
- **Some screens drawn:** storyboard and prototype hold only those. A button that leads to a screen that is not drawn gets `data-static`. Rules only the others have need no showing.
- **No screen drawn:** no storyboard, no prototype, no proto-check. The stamps say `prototype.html none`. Skip A6 and go on with A7.
- **It turns out wrong later** (a reviewer or a builder finds that a part does not exist): change the row to `chưa có`, draw that screen, and let the reviewers see it. The rest goes on.

## Review and Gate 2

The two reviewers of A7 stay, on the same `Reviewed:` line. The `ux-designer` opens every place the table names and answers per screen: does it do the same job for the same person · is it what the product does today · is the difference complete · what would a builder still have to make up? Anything in the last answer that a user would see is a blocker. The `business-analyst` checks rules, paths and states in req.md as always.

At Gate 2 the person sees, for each such screen, the screenshot of the screen it follows and one sentence: "Màn này làm giống màn X, chỉ khác …". They can ask to see it drawn. In task.md: `Design: system <the main place it follows>`. A project rule that asks for an approved design of every new screen (CLAUDE.md) is settled here, before the build: the place it follows is the design source; a rule that wants a drawing of its own is kept (`Vẽ:`) unless the person lifts it. The first of these screens that runs is shown to the person at once, as a picture in the conversation; nobody waits for an answer.

## Prompt for the builder

`wave mission` adds it, with the rows of the screens, for whoever builds a stage that has such a screen. Without a wave, follow it yourself; give it unchanged to an agent you hand the work to, with the rows and the paths. When the handoff comes, read its `Open:` before the stage check: it holds what the builder chose for you (an icon, an order, a default). Accept it or answer in one message.

<!-- builder -->
Nobody drew these screens, because everything on them is in this product already. You put it together. It is right when somebody who works with this product every day cannot tell the new screen from the ones beside it. The standard is the code that runs today, not your taste and not what is usual elsewhere.

**Before you write code**
1. Open every place named above, whole: the component, its styles, the hooks and helpers it uses. When the program runs, use that screen: fill it in right, fill it in wrong, leave half-way and come back, look at it empty, slow, without permission, with many rows and in a narrow window.
2. Follow every control you will use to where it is defined. Read which props, variants and events it has, and look at two other places that use it. That is how it is meant to be used.
3. Find out how this code base does each of these that your screen has, with `file:line`: page frame and spacing · labels, required marks, when input is checked, words of an error · order of buttons, the main one, disabled while sending · dialogs and confirming · tables: sorting, paging, long text, number and date formats · empty, loading, error, no permission · the message after saving · fetching and saving data · texts and translation keys · permission check · where files go, what they are called, how such a screen is tested.
4. Hold that against the project's rules (CLAUDE.md, the design system). Where they differ, the written rule wins; say so. A rule that asks for a design before the build is the lead's to settle, not a reason for you to stop.
5. Write it at the top of your handoff as `Standard:`, at most 20 lines, each with its `file:line`. Tell a teammate who builds a screen of the same kind.

**While you build**
- Use the components. Do not build a second one that does nearly the same. One that is private to the other screen: export it and change nothing else in it. Something that screen writes out in place, without a component: write it the same way, same elements and same classes.
- No new component, colour, size, spacing, icon or library. The project's tokens and variants cover it, or a part is missing (below).
- Take the structure of the screen from the place named for the layout, and only what is different from req.md. Leave out what that screen has and yours does not need.
- Labels and messages come from req.md, in the words the product uses. Where req.md is silent, use the words of the screen you follow.
- Build every state listed above, not only the filled one, and try the longest real text and the most rows people have: does it still fit where the screen you follow puts it? Keyboard, focus and narrow windows work as they do on the screen you follow.

**When a part is missing**
A part that no place above shows, or a place that turns out to work differently: do not make something up. Leave that part, go on with the rest, and tell the lead (a message when you are on a team, else `Open:` in your handoff) what is missing, where you looked and what comes nearest. It is then drawn or decided; that costs less than a screen nobody recognises.

**Before you hand over**
1. Open your screen and the one it follows side by side, at the same width, wide and narrow, filled with the longest real content and in each state. Go through the list of step 3 line by line. Fix what differs without a reason. The program cannot run here: compare by reading and say so; the stage check takes the pictures.
2. Search your diff for what the screen you follow does not have in the same place: colours and sizes written as numbers, buttons and inputs made by hand, text written into the code where the others use keys, and new dependencies.
3. Hand over both pictures when there are any, `Standard:`, `Differs:` with every difference that stays and the rule of req.md that asks for it, and `Open:` with what req.md does not say (order of a list, a limit, an icon: what you chose) and the faults of the other screen that yours now has too. Repair none of those there.
<!-- /builder -->

## Prompt for whoever checks it

`wave stage-check` adds it for the `qa-engineer` of the stage.

<!-- checker -->
Nobody drew these screens; they follow the places named above. Open the new screen and the one it follows side by side, at the same width, wide and narrow, filled with the longest real content and in each state listed. Compare: page frame and spacing, controls and their variants, order and words of buttons, when input is checked and what the error says, dialogs, tables, formats, the message after saving, keyboard and focus. A difference that no rule of req.md and no `Differs:` line of the builder asks for is a finding. So is a control made by hand, or a size written as a number, where the screen it follows has neither. Say which places you opened and keep a picture of both.
<!-- /checker -->
