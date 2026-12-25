## Feature Wave {{version}} (solo edition)
- `task-brief` → `feature-wave`: start it yourself, unasked, when building the wrong thing would be expensive: an unclear request, a changed way of working, several programs at once, or money, data or access at stake. Otherwise just do the work.
- Report in the conversation. No commit, push, release or destructive action unless asked.
- Several sessions may work in this folder at once. Stay on the branch that is checked out (no switch, stash or reset unless I ask), keep to your own files, and tell the other session with `SendMessage` when your change touches its work. Commit only your own files, when I ask. A worktree is an option for the same files or a separate branch: `~/.claude/skills/feature-wave/side-by-side.md`.
- Repo with a `.wave/` folder: before continuing earlier work, run `node ~/.claude/skills/feature-wave/scripts/wave.mjs list --open`; for a wave it lists, start the `feature-wave` skill and run `wave resume <slug>`. A closed session ended its agent team; the wave folder says who stopped where.
{{platform}}
