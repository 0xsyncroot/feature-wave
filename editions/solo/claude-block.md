## Feature Wave {{version}} (solo edition)
- New features, or changes to behavior, flows or business rules: `task-brief` → `feature-wave`. Phase A comes first: intent, concept, clickable prototype (`~/.claude/skills/feature-wave/front.md`).
- Solo has no approval checkpoints. The agent researches, self-checks intent and concept with independent reviewers and `proto-check`, then builds. A business decision research cannot settle (who qualifies, amounts, limits, scope, permissions) is asked, one question at a time, at most 5; reversible design choices become `LEAD assumption`s, reported at Gate 2.
- Bug fixes, refactors and test-only work skip Phase A; `task-brief` routes them.
- Prototypes use the product's real controls: a pack in `~/.claude/packs/<product>/` or the project design system.
- Report in the conversation. No commit, push, release or destructive action unless asked.
- Repo with a `.wave/` folder: before continuing earlier work, run `node ~/.claude/skills/feature-wave/scripts/wave.mjs list --open`; for a wave it lists, start the `feature-wave` skill and run `wave resume <slug>`. A closed session ended its agent team; the wave folder says who stopped where.
{{platform}}
