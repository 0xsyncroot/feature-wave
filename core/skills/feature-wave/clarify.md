# Make the request clear first

Do this before you open another guide, template or form. What you understand here decides everything after it; the forms of Phase A only look for what is still missing.

**When.** Every request, except a question, and a small fix or text change whose cause you can already name. A customer's ticket, rows of a sheet or one line about a screen need it most: whoever picks a solution now picks the one nearest to the words. For work that turns out small the result goes into task.md ("Go on" below), else into `needs.md` ([template](templates/needs.md); beside raw.md, `wave paths SLUG` prints where). The person gets it together with the intent, and every later step is built from it.

## The prompt

Answer this with your whole attention on the request, as you would answer a good colleague:

> Make this request clear from the wiki, the code, the running program and what was decided before. Write for two readers: the person who asked, and the one who builds it tomorrow without talking to you.
>
> What does each ask come down to: is it there already, is it a setting, a fault, or something new? Which rules hold for it already, and who said so? Then put it into today's program as if it were there, and go through it step by step with real data. Run what can be run; try the case next to it, the moment before and after a limit, and what somebody does next. What breaks? Which number comes out wrong? What would a screen tell somebody that is not true? Which function or setting cannot be used as it is, and why? What do you pick yourself, and what points to it? What can only the person say, and what does a wrong guess cost? How will one see that it works: which case, with which numbers?

Read all of the wiki, the decisions and the code around the request when they are small enough to read. When they are not, or sit in several repos or systems, [ask-sources.md](ask-sources.md) "Who looks" says who reads what; putting the request into the program stays with you, because only you hold all the answers. Help pages under every name of the product and the newest release notes count too; old pages age, and the newer source or the running screen settles a difference. No customer name or personal data goes to the web.

**Keep nothing back.** What you found goes into needs.md with its source, also when a later step will need it: a rule, a trap or a fault that stays in your notes is lost for everybody else. Say each thing once, the worst trap first, and with each trap whether this change deals with it. Where your own pick departs from what the wiki, the code or a decision says today, say so, here and on the page: the person agreed to the old rule, not to yours. The template shows the parts readers look for. Measured on three invented products (2026-12-24): an agent with little more than this prompt told 43 of 47 facts that change the work; the process that filled forms first told 19, and had found half of the others without saying so.

## When an ask is not clear

Read all the asks first and join those about the same thing. Write one case for each: a person, a moment, what goes in, what should come out, exact enough to check. "Shipping on cancelled orders is wrong" is no case. "An order of ₫520,000 with ₫15,000 shipping, paid, then cancelled before it left the shop: the July report shows ₫0 shipping" is one. Look for holes with 5W1H: **who** does it and for whom · **what** goes in and should come out · **when** in their work · **where**, on which screen or report · **why**, what they do with the result next · **how** they get by today. Fill a hole from the sources, never with what sounds likely. Ask a person about the last time it happened, not "why do you want this", which invites a solution.

Label each statement of the case: **RÕ** (clear): the request's own words give this result · **ĐOÁN** (guess): you inferred it; say what points to it (`vì …`) and the other result that may be right · **CHƯA HIỂU** (not understood): you cannot write a case; still so after the research: a question, never an intent. What a law or another product does explains what the words may mean; it does not prove what this person wants.

Two traps, both walked into on real tickets whose outcome was known:

- **"It is wrong" is what the person sees, not yet a fault.** First look for what makes a correct program show exactly that: another view, filter, period or option of the same screen, a step not done, a record entered twice.
- **"It is missing" is what the person did not find, not yet a gap.** First look for what already does the job under another name, on another screen, as a print, an export, a copy.

## Decide each ask

| Decision | When | Where it goes |
|---|---|---|
| hướng dẫn (explain) | the right result is already there, or something near enough to do the job with | the steps, in needs.md; near enough: ask what is still missing after using it |
| thiết lập (set) | a setting gives the right result, **also for the cases of the other asks it touches** | the steps, and what to try first |
| sửa lỗi (fix) | code, spec or help promise this result, and you saw another one come out or found the line or formula that does it. Not seen: hỏi lại, with what to run or look at to see it | task-brief I2, no intent; it waits for no answer when it is wrong in every reading |
| làm mới (add) | nothing there does the job, and you can name what is missing. A smoother way to do what already works is new only when the person has seen the present way and says it is not enough; until then: hướng dẫn | built directly when its counts are small (SKILL.md "Routes"), else Phase A: an intent |
| hỏi lại (ask) | still CHƯA HIỂU, or two readings left that lead to different work | the question list; the other asks go on |

A way to get by until then (correct it by hand, sort the export) is told under `Sẽ làm`; it does not change the decision. Advice the person can follow today is tried to its end first, on every screen and in every role that may press it: what does the next bill, report or day show when they do it? The message you prepare for them says that too.

## Go on

1. Count how big it is (SKILL.md "Routes"). Direct work: what you found goes into task.md, and `../task-brief/direct.md` goes on; the rest of this list is for a wave. Every ask of raw.md is in needs.md. Each guess and each hole goes through [front.md](front.md) A3: your own best answer first, a question only when nothing points to one. It says who can answer: the person here, or somebody they must ask (a customer).
2. `node ${CLAUDE_SKILL_DIR}/../feature-wave/scripts/phase-a.mjs lint needs <I>` until PASS.
3. Tell it in the conversation: one line per ask (its row, the decision, what can be told to the person today) and the path. Then go on; it is no approval step and no stop. Questions for the person here wait for the one stop of front.md A3; stop at once only when no ask can go on without an answer. Questions for somebody else stay at the end of the page, ready to send; nobody waits for them, only their asks do.
4. Send each decision where the table says. Asks that share one outcome share one intent. This wave keeps the whole page and takes the first intent or fix; each further outcome gets its own `.wave/<slug>/`, with its rows of raw.md and its sections of needs.md under the same numbers.
5. Later answers and facts go back into needs.md, so it stays the one text that tells everything. intent.md tells the problem and the outcome with **the same case and the same numbers**.
