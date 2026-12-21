"""Content of the card diagrams. Edit here; tools/card_diagrams.py draws it.
Each card: title, role (who), hl (the key rule), eye (where you can look or step in), icon, tone."""

EYE = "Where you can look or step in"

FLOWS = [
    dict(
        name="flow-build.svg",
        title="Build flow: from the approved brief to hand-off",
        desc="The lead plans; design, architecture and test design run as three tracks; builders work stage by stage; "
             "an independent auditor checks every code stage; failures go back by class; an outcome check on real data comes before hand-off.",
        header=("Build · a feature wave with UI", EYE),
        rows=[
            [dict(title="Approved brief → Lead", role="task.md: every ask is an AC; the Reuse table comes first",
                  hl="Baseline recorded per repo, also for a parent folder", eye="STATUS.md · wave status", icon=None, tone="lead")],
            [dict(title="Spec and stage plan", role="Lead, plus researchers only for real unknowns",
                  hl="S1 probes the riskiest real path end to end", eye="spec.md · Reuse · stages", icon=None, tone="lead")],
            [dict(title="Design", role="UI/UX Designer → UX Reviewer", hl="2 rejections → 3 new directions",
                  eye="Design sheets", icon="design", tone="green"),
             dict(title="Architecture", role="Lead → wave-critic", hl="Round 2 reviews the diff only",
                  eye="Critic report", icon="architecture", tone="blue"),
             dict(title="Test design", role="Test Designer → Test Reviewer", hl="Only if the suite runs now",
                  eye="Approved cases", icon="tests", tone="amber")],
            [dict(title="Lead locks the plan", role="check-spec and reviews pass → stages assigned → one writer per file",
                  hl="check-spec, then the critic; no person approves the plan", eye="You step in only for a missing decision", icon=None, tone="lead")],
            [dict(title="Build stage by stage", role="Frontend, backend, database engineers", hl="Task list first; P0 starts with a failing check",
                  eye="Try the build when ready", icon="code", tone="blue"),
             dict(title="Test automation", role="Test Executor", hl="Triage oracle and env before a bug",
                  eye="QA results", icon="run", tone="amber")],
            [dict(title="Independent QC · wave-auditor", role="Every stage that changes code; a re-audit re-runs every P0 flow",
                  hl="P0 needs E3: the running app on representative data", eye="Audit report · evidence level", icon=None, tone="amber")],
            [dict(title="Outcome check, then hand-off", role="The user's goal on real data · demo · retro report",
                  hl="Ready for UAT: solo demo, enterprise draft PR", eye="You try the build; only your reply counts", icon=None, tone="done")],
        ],
        note="A gap goes back to its owner by failure class; see the repair flow.",
    ),
    dict(
        name="flow-repair.svg",
        title="Repair flow: a failed check goes back to where it started",
        desc="wave retry records each failure with a class. Code, test, solution and requirement failures share the repair budget; "
             "environment and evidence failures have their own bounded budget and never justify a product change.",
        header=("Repair · wave retry --class", EYE),
        rows=[
            [dict(title="A check fails", role="Auditor gap, CI failure, QA defect or the outcome check",
                  hl="Stable issue ID, then wave retry with a class", eye="audit/ · inbox/<owner>.md", icon=None, tone="amber")],
            [dict(title="impl", role="Stage owner fixes the code", hl="Same check re-run",
                  eye="Owner's handoff", icon=None, tone="blue"),
             dict(title="harness", role="Test owner fixes the test", hl="Never lower the bar",
                  eye="Test diff", icon=None, tone="blue"),
             dict(title="solution", role="Lead changes spec.md first", hl="Reopen dependents",
                  eye="Spec change log", icon=None, tone="blue")],
            {"join": False, "cards": [dict(title="requirement", role="Fix req.md or task.md at the source", hl="Phase A review, then reopen",
                  eye="You decide if no safe default", icon=None, tone="green"),
             dict(title="infra", role="Network, quota, port, service down", hl="Bounded retry, no code change",
                  eye="Environment blocker", icon=None, tone="lead"),
             dict(title="evidence", role="Proof is stale or incomplete", hl="Re-run on the current build",
                  eye="New evidence file", icon=None, tone="lead")]},
            [dict(title="Budget and stop", role="2 repair rounds, up to 4 with measured progress; infra and evidence: 3",
                  hl="Round 2 re-diagnoses the root cause from scratch", eye="Blocked: you see the blocker and the evidence", icon=None, tone="amber")],
        ],
        note="Numbers come from policy.json (fix_rounds, autonomy.max_fix_rounds, autonomy.env_retries).",
    ),
    dict(
        name="flow-orchestration.svg",
        title="Orchestration: how the lead runs the work",
        desc="wave route recommends one strategy per work group from the number of independent items and the available features; "
             "the lead records the recommended and actual strategy and announces it in one line.",
        header=("Route · wave route", "The strategy line you see"),
        rows=[
            [dict(title="One work group", role="Count independent items, not files",
                  hl="Lead announces: S2 · subagents ×3 · roles", eye="One line in the conversation", icon=None, tone="lead")],
            [dict(title="Solo", role="The lead does it", hl="Coupled work or one bounded task",
                  eye="Default for S", icon="code", tone="lead"),
             dict(title="Subagents", role="Specialist roles, unnamed, in parallel", hl="Independent items",
                  eye="Default for a feature wave", icon="architecture", tone="blue")],
            {"join": False, "cards": [
             dict(title="Agent Teams", role="Named teammates, interactive sessions only", hl="Peers must talk directly",
                  eye="Experimental flag must be on", icon="research", tone="green"),
             dict(title="Dynamic workflow", role="12 or more similar read-only checks", hl="Batch, aggregate, retry failures",
                  eye="No user input mid-run: never a gate", icon="tests", tone="amber")]},
            [dict(title="Lead stays the single writer of the ledger", role="Notifications wake the lead; no polling, no sleeps",
                  hl="Fallback: ordinary subagents when a feature is missing", eye="STATUS.md: recommended vs actual", icon=None, tone="done")],
        ],
        note="Subagents cannot start subagents or workflows; only the lead dispatches.",
    ),
]
