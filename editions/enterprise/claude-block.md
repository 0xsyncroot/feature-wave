## Feature Wave {{version}} (enterprise edition)
- New features, or changes to behavior, flows or business rules: `task-brief` → `feature-wave` Phase A. The PO approves Gate 1 (intent) and Gate 2 (concept and prototype); those are the only gates. Everything after is automatic: independent agents check the plan, review destructive steps and code, and audit.
- Roles, the intents repo and the agent's standing authorization live in the project or organisation CLAUDE.md (from `CLAUDE-snippet.md` in this package).
- Delivery is draft PRs. The agent never merges, approves, deploys, or edits CI/CD or secrets.
- Several sessions may work in this folder at once. Stay on the branch that is checked out (no switch, stash or reset unless I ask), keep to your own files, and tell the other session with `SendMessage` when your change touches its work. A worktree is an option for the same files; a wave that delivers a pull request builds in one, unless this folder is already on its branch: `~/.claude/skills/feature-wave/side-by-side.md`.
- Repo with a `.wave/` folder: before continuing earlier work, run `node ~/.claude/skills/feature-wave/scripts/wave.mjs list --open`; for a wave it lists, start the `feature-wave` skill and run `wave resume <slug>`. A closed session ended its agent team; the wave folder says who stopped where.
{{platform}}
