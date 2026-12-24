# Understand the need before the intent

For a request nobody can turn into work yet: a customer's ticket, rows of a sheet, one line about a screen. The words are there, the wish is not. Is it a fault, a setting nobody switched on, something new, or only a question? Whoever picks a solution now picks the one nearest to the words, and the person has to point out every mistake afterwards.

**When.** For each ask, finish this sentence from the request alone: *"<who> needs <what they will have>, for example <one real case>, and the software will <explain, set, fix, add>."* One ask you cannot finish, or can finish in two ways that lead to different work: do the steps below before any route, brief or intent. The same for a list of asks from one customer, because the rows explain each other. Every ask finished: skip this file.

The result is `needs.md` ([template](templates/needs.md); beside raw.md, `wave paths SLUG` prints where): one page on which the person finds each of their rows and says "yes" or "no, this one is wrong". An intent comes after it, and only for what the software cannot do yet.

Measured on 7 rows of a real ticket, one run each (2026-12-23): without these steps the lead wrote 6 intents, one of them for a row nobody understood, and a fresh reader found 1 of 8 answers at once. With them: this page and 2 intents, and 6 of 8.

## 1. Say each ask back as one case

Read all the asks first and join those about the same thing. Then write one case for each: a person, a moment, what goes in, what should come out, exact enough to check. "Shipping on cancelled orders is wrong" is no case. "An order of ₫520,000 with ₫15,000 shipping, paid, then cancelled before it left the shop: the July report shows ₫0 shipping" is one. Label each statement, not the whole row.

Then look for holes with 5W1H: **who** does it and for whom · **what** goes in and what should come out · **when** in their work · **where**, on which screen or report · **why**, what they do with the result next · **how** they get by today. A hole goes to step 2 as a question; never fill it with what sounds likely. The six words show what is missing, not whether the rest is understood right: steps 2 and 3 do that. Do not ask a person "why do you want this", which invites a solution; ask about the last time it happened.


| Label | Means | Then |
|---|---|---|
| RÕ (clear) | the request's own words give this result | nothing to ask about it |
| ĐOÁN (guess) | you inferred it | write the other result that may be right, and ask it at the end |
| CHƯA HIỂU (not understood) | you cannot write a case | step 2; still so after it: a question, never an intent |

## 2. Find out before you ask the person

Write whole questions, and put one agent on each source you have (wiki, code, help pages and web), as a team that talks: [ask-sources.md](ask-sources.md) sections 2 and 3 hold the prompt, with everything the agent must know about the product, the repo, its index and the wiki. Then read the answers as its section 4 says: open the source behind every decision yourself, and the page around it. Ask about a group of rows together when they are one job; more jobs than its four questions, one question per job. Size it to the request: for one short ask about code you have here, look yourself first (the word on the screen, the function behind it, one run in a temporary folder) and hand out only what is still open.

- **The meaning**, for each ask that is not clear: "Somebody who <does this job> wrote: '<the ask, word for word>'. What are they doing at that moment, what do these words mean in this work, and what do they want to have at the end? Give every reading that fits, and what speaks for each."
- **The case in today's software**, for each case: "Take this case: <the case>. What does <product> do with it today, step by step? Which screens and settings change the result, and what comes out with each?"
- **How others do it**, when a law or a trade has its own way, or the first two leave more than one reading: "How do <this kind of organisation> and other products handle <the job>, and what goes wrong there?"

Where to look is the ladder of [front.md](front.md) A1: the wiki, the code (`codegraph_explore` when `.codegraph/` exists), the help pages under every name of the product, the running screen, earlier decisions. Help pages and old tickets age: look for the newest page and the release notes too, and when two answers disagree, the newer source or the running screen settles it. A source that does not exist is skipped and named, it stops nothing. Send no customer name or personal data to the web.

What a law or another product does explains what the words may mean. It does not prove what this person wants: that case stays ĐOÁN. Then write the cases again with what you found.

## 3. Put the case through today's software

For each case write what comes out today, by which setting, with its source, and where that differs from what the person wants. Where a copy can run without touching anybody's data, run the case once: that settles more than reading. Only read about it: say so, and name what to try. When the result depends on what the person did, each way is a case of its own. Nothing found: `chưa biết: <where you looked>`.

Two traps, both walked into on real tickets whose outcome was known:

- **"It is wrong" is what the person sees, not yet a fault.** First look for what makes a correct program show exactly that: another view, filter, period or option of the same screen, a step not done, a record entered twice. List the options of that screen and say what the case shows under each.
- **"It is missing" is what the person did not find, not yet a gap.** First look for what already does the job under another name, on another screen, as a print, an export, a copy.

## 4. Decide each ask

| Decision | When | Where it goes |
|---|---|---|
| hướng dẫn (explain) | the right result is already there, or something near enough to do the job with | the steps, in needs.md; near enough: ask what is still missing after using it |
| thiết lập (set) | a setting gives the right result, **also for the cases of the other asks it touches** | the steps, and what to try first |
| sửa lỗi (fix) | code, spec or help promise this result, and you saw another one come out or found the line or formula that does it. Not seen: hỏi lại, with what to run or look at to see it | task-brief I2, no intent; it waits for no answer when it is wrong in every reading |
| làm mới (add) | nothing there does the job, and you can name what is missing. A smoother way to do what already works is new only when the person has seen the present way and says it is not enough; until then: hướng dẫn | Phase A: an intent |
| hỏi lại (ask) | still CHƯA HIỂU, or two readings left that lead to different work | the question list; the other asks go on |

Try every setting on the neighbours' cases too. "Leave out cancelled orders" mends the order above, and loses the one cancelled after dispatch, whose shipping the shop did pay: so it is not a setting, it is new. A way to get by until then (correct it by hand, sort the export) is told under `Sẽ làm`; it does not change the decision.

## 5. Check, show, go on

1. Every ask of raw.md is in needs.md. Nothing is asked that the request already says. Every ĐOÁN and every CHƯA HIỂU has its question, and the question says who can answer: the person here, or somebody they must ask (a customer). Ask when it last happened and what they did then, not "do you want A or B".
2. `node ${CLAUDE_SKILL_DIR}/../feature-wave/scripts/phase-a.mjs lint needs <I>` until PASS.
3. Tell it in the conversation: one line per ask (its row, the decision, what can be told to the person today), the questions, the path. Then go on; it is no approval step. Questions for the person here go out as one card. Questions for somebody else stay at the end of the page, ready to send; nobody waits for them, only their asks do.
4. Send each decision where the table says. Asks that share one outcome share one intent. This wave keeps the whole page and takes the first intent or fix; each further outcome gets its own `.wave/<slug>/`, with its rows of raw.md and its sections of needs.md under the same numbers.
5. Phase A starts from here: discovery.md takes over the answers and sources, nothing is researched twice, and intent.md tells the problem and the outcome with **the same case and the same numbers**. Its ĐOÁN stand there as assumptions.
