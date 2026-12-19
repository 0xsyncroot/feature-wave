## Feature Wave {{version}} (solo edition)
- New features, or changes to behavior, flows or business rules: `task-brief` → `feature-wave`. Phase A comes first: intent, concept, clickable prototype (`~/.claude/skills/feature-wave/front.md`).
- Solo has no checkpoints. The agent researches, self-checks intent and concept with independent reviewers and `proto-check`, then builds. A business question it cannot settle becomes a `LEAD assumption`, reported at Gate 2.
- Bug fixes, refactors and test-only work skip Phase A; `task-brief` routes them.
- Prototypes use the product's real controls: a pack in `~/.claude/packs/<product>/` or the project design system.
- Report in the conversation. No commit, push, release or destructive action unless asked.
{{platform}}
