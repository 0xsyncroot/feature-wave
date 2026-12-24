# Discovery: <slug>
Pack: <pack path, or none> · Help sites searched: <every domain, from the pack README and the product's own links>

## Person and moment
- Who: <the person the request is for, in its words> · Moment: <first use | routine run | after <event> | …> · Source: raw.md:<line>

## Questions to the sources
One whole question per row, answered by one agent per source, who talk to each other (ask-sources.md). Q-1: the whole job today. Q-2: what was asked, built or refused before.
| ID | Question, as asked | Source | Answer |
|---|---|---|---|
| Q-1 | To <the job, start to end>, what has to be done? <…> | <wiki folder, MCP server, help site> | answers/q-1.md |
| Q-2 | What was asked before about <subject>, and what became of it? | <…> | <answers/q-2.md, or n/a: no source keeps it> |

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
Rate each category after the ladder. Clear: sources settle it. Partial: some facts, a gap left. Missing: nothing found yet. A Partial or Missing category goes back up the ladder first (`research: <rung, what>`); only what the ladder cannot settle gets a U-n below and becomes `question: U-n` or `LEAD assumption: U-n` (front.md A3). Evidence: file:line, help page URL or discovery.md line; for Missing, what was searched.
| # | Category | Rating | Evidence | Next |
|---|---|---|---|---|
| 1 | Functional scope & behaviour | <Clear, Partial or Missing> | <…> | — |
| 2 | Domain & data model | <…> | <…> | <research: … / question: U-n / LEAD assumption: U-n> |
| 3 | Interaction & UX flow | <…> | <…> | <…> |
| 4 | Non-functional (performance, scale, reliability, security, privacy) | <…> | <…> | <…> |
| 5 | Integration & external dependencies | <…> | <…> | <…> |
| 6 | Edge cases & failure handling | <…> | <…> | <…> |
| 7 | Constraints & tradeoffs | <…> | <…> | <…> |
| 8 | Terminology & consistency | <…> | <…> | <…> |
| 9 | Completion signals (acceptance, measurable done) | <…> | <…> | <…> |
| 10 | Misc / placeholders | <…> | <…> | <…> |

## Unknown log
- U-1 · <question> · 1 request: <…> · 2 code: <paths or symbols searched> · 3 web: <queries; every product name tried> · 4 app: <screen, or n/a: reason> · 5 decisions/pack: <…> → open
