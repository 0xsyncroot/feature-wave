# Discovery: <slug>
What was found stands in needs.md. These tables show that nothing was forgotten; a fact that stands there is named (`needs.md:<n>`), not repeated.
Pack: <pack path, or none> · Help sites searched: <every domain, from the pack README and the product's own links>

## Person and moment
- Who: <the person the request is for, in its words> · Moment: <first use | routine run | after <event> | …> · Source: raw.md:<line>

## Questions to the sources
One whole question per row. Answer: `needs.md` when you looked yourself, `answers/q-<n>.md` when an agent did. Q-1: the whole job today. Q-2: what was asked, built or refused before.
| ID | Question, as asked | Source | Answer |
|---|---|---|---|
| Q-1 | To <the job, start to end>, what has to be done? <…> | <wiki folder, MCP server, help site> | <needs.md, or answers/q-1.md> |
| Q-2 | What was asked before about <subject>, and what became of it? | <…> | <needs.md, answers/q-2.md, or n/a: no source keeps it> |

## Attach candidates
Where the change could live. C-1 is where that person is at that moment; then every other system or feature that reaches the same goal. The repo you run in is not evidence.
| ID | Where (screen or trigger) | System · owner | Fits the person and moment | Already does for this goal | Source |
|---|---|---|---|---|---|
| C-1 | <…> | <…> | yes / no: <why> | <…> | <help URL, file:line or screenshot> |
| C-2 | <…> | <…> | <…> | <…> | <…> |
<!-- Only one place can host it? Keep C-1 and add the line `Only candidate: <reason>`. -->

## Pack lessons
Every pack lesson that shares terms with the request (`phase-a.mjs lint discovery` lists them).
| Lesson | Verdict |
|---|---|
| lessons.md:<n> | applies: <how it shapes this wave> / does not apply: <reason> / outdated: <what changed, with a source> |

## Existing capabilities close to the request
- <what the product already does, with source>

## Attach point
- <the chosen C-n, exact screen or trigger, screenshot path or `n/a: <reason>`>

## Available controls
- <pack or design system files>

## Affected users and systems
- <who reads, who writes, which systems feed or consume the data, what fails>

## Coverage
Rate each category for this request only, once needs.md is written. Clear: sources settle it, or `not touched: <why>`. Partial: some facts, a gap left. Missing: nothing found yet. A Partial or Missing category goes back to the places of front.md A1 first (`research: <where, what>`); only what they cannot settle gets a U-n below and becomes `LEAD assumption: U-n` or `question: U-n` (front.md A3). Evidence: needs.md or discovery.md line, file:line, help page URL; for Missing, what was searched.
| # | Category | Rating | Evidence | Next |
|---|---|---|---|---|
| 1 | Functional scope & behaviour | <Clear, Partial or Missing> | <…> | — |
| 2 | Domain & data model | <…> | <…> | <research: … / LEAD assumption: U-n / question: U-n> |
| 3 | Interaction & UX flow | <…> | <…> | <…> |
| 4 | Non-functional (performance, scale, reliability, security, privacy) | <…> | <…> | <…> |
| 5 | Integration & external dependencies | <…> | <…> | <…> |
| 6 | Edge cases & failure handling | <…> | <…> | <…> |
| 7 | Constraints & tradeoffs | <…> | <…> | <…> |
| 8 | Terminology & consistency | <…> | <…> | <…> |
| 9 | Completion signals (acceptance, measurable done) | <…> | <…> | <…> |
| 10 | Misc / placeholders | <…> | <…> | <…> |

## Unknown log
- U-1 · <question> · 1 request: <…> · 2 code: <paths or symbols searched> · 3 web: <queries; every product name tried> · 4 app: <screen, or n/a: reason> · 5 decisions/pack: <…> → <answer: … (<source>) / assumption: <our pick>, because <what points to it> · against: <the words that pull the other way, quoted, or none> / person: <why nothing points to an answer> · <what a wrong pick costs>>
