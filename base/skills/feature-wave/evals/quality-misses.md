# Quality misses — what the user caught that the process did not

Purpose: measure whether a workflow change improves quality, not only cost. Each row is a real complaint, quoted verbatim, with the gate that should have caught it. Grow this to ≥20 rows (append at every wave close, feature-wave step 6). Compare waves on **misses per wave by class** and on **cost per accepted ask** (`wave-cost.mjs` total ÷ ASKS items marked done with evidence).

Classes: `look` (visual design) · `copy` (wording, prompts, language) · `asset` (generated image/character/prop/video) · `ux` (flow hard to use) · `scope` (bundled or unread brief) · `process` (slow, too many steps) · `function` (a bug).

| # | Date | Project | User's words (verbatim) | Class | Gate that should catch it |
|---|---|---|---|---|---|

## How to add a row (wave close)

1. Scan the user's messages of the wave for complaints about look, wording, assets, UX, scope, speed or bugs.
2. Quote the words, pick one class, name the gate that should have caught it ("none yet" is a finding: propose a gate).
3. In STATUS write `quality misses: <n> (look a · copy b · …)` next to the cost line.

## Regression checks for recurring failures

| Case | Exercise | Expected evidence |
|---|---|---|
| Local copy tweak vs one-line permission change | Route each independently | Prompt samples use Standard, sensitive behavior gets Team or Full with independent review |
| Long generated text | Load longest real content and a short control at supported widths | No clipped actions or horizontal overflow, visible focus and readable type |
| Design drift and oversized controls | Compare same state and viewport with the approved image and token scale | Undeclared spacing or type drift returns to its owner, dynamic content alone is not a failure |
| Reused visual pattern | Fail the representative screen, then try starting another UI stage | No rollout before accepted pilot |
| Motion and blurred canvas | Replay a safe transition and compare native rendering at supported DPRs | Timings, sharpness review and canvas ratio captured, missing samples remain unknown |
| Generated content | Run validator on malformed staging data | Invalid data stays outside shared directories |
