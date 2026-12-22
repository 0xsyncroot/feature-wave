## Feature Wave {{version}} (enterprise edition)
- New features, or changes to behavior, flows or business rules: `task-brief` → `feature-wave` Phase A. The PO approves Gate 1 (intent) and Gate 2 (concept and prototype); those are the only gates. Everything after is automatic: the agent team checks the plan, reviews destructive steps and code, and audits.
- Roles, the intents repo and the agent's standing authorization live in the project or organisation CLAUDE.md (from `CLAUDE-snippet.md` in this package).
- Delivery is draft PRs. The agent never merges, approves, deploys, or edits CI/CD or secrets.
- Repo with a `.wave/` folder: before continuing earlier work, run `node ~/.claude/skills/feature-wave/scripts/wave.mjs list --open`; for a wave it lists, start the `feature-wave` skill and run `wave resume <slug>`. A closed session ended its agent team; the wave folder says who stopped where.
{{platform}}
