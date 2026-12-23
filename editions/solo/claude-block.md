## Feature Wave {{version}} (solo edition)
- New features, or changes to behavior, flows or business rules: `task-brief` → `feature-wave`. Phase A comes first: intent, concept, clickable prototype (`~/.claude/skills/feature-wave/front.md`).
- Solo has no approval checkpoints. The agent researches, self-checks intent and concept with independent reviewers and `proto-check`, then builds. A business decision research cannot settle (who qualifies, amounts, limits, scope, permissions) is asked on a card with options; reversible design choices become `LEAD assumption`s, reported at Gate 2.
- Bug fixes, refactors and test-only work skip Phase A; `task-brief` routes them.
- Prototypes use the product's real controls: a pack in `~/.claude/packs/<product>/` or the project design system.
- Report in the conversation. No commit, push, release or destructive action unless asked.
- Several sessions may work in this folder at once. Stay on the branch that is checked out (no switch, stash or reset unless I ask), keep to your own files, and tell the other session with `SendMessage` when your change touches its work. Commit only your own files, when I ask. A worktree is an option for the same files or a separate branch: `~/.claude/skills/feature-wave/side-by-side.md`.
- Repo with a `.wave/` folder: before continuing earlier work, run `node ~/.claude/skills/feature-wave/scripts/wave.mjs list --open`; for a wave it lists, start the `feature-wave` skill and run `wave resume <slug>`. A closed session ended its agent team; the wave folder says who stopped where.
{{platform}}
