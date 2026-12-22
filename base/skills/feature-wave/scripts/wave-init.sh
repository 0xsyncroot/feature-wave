#!/usr/bin/env bash
# Create (or re-open) the durable team directory for a feature-wave.
# Usage: wave-init.sh <slug> [repo-root]
# Idempotent: never overwrites an existing file. Prints the paths, BASE and the ports in use.
set -euo pipefail

slug="${1:-}"
[[ "$slug" =~ ^[a-z0-9][a-z0-9-]{1,48}$ ]] || { echo "usage: wave-init.sh <kebab-slug> [repo-root]" >&2; exit 2; }
root="${2:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
W="$root/.wave/$slug"
now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# Layout (layout.json): brief.mjs init writes LAYOUT 2 into a new wave; a wave without it (started before 5.3) keeps
# its flat folders. Only a wave directory that does not exist yet, or is empty, gets LAYOUT 2 here.
if [[ ! -d "$W" || -z "$(ls -A "$W" 2>/dev/null)" ]]; then
  mkdir -p "$W" && echo 2 > "$W/LAYOUT"
fi
if [[ "$(cat "$W/LAYOUT" 2>/dev/null)" == "2" ]]; then
  mkdir -p "$W"/intent/ref "$W"/concept/places "$W"/spec/checklists "$W"/plan/{research,contracts,history} \
    "$W"/build/{handoff,inbox,tasks,design/ref,design/screens} "$W"/evidence/{review,audit,compare,checks,judge} "$W"/work/{scratch,wt}
  plan="$W/plan/plan.md"; inbox="$W/build/inbox"
  # Paths the BRIEF names (W = .wave/<slug>; `wave paths <slug>` prints the full map).
  b_layout="2"; b_req="W/spec/spec.md (each approved rule in build detail; from W/concept/req.md)"; b_plan="W/plan/plan.md"; b_tasks="W/plan/tasks.md"
  b_prog="W/build/tasks"; b_handoff="W/build/handoff"; b_inbox="W/build/inbox"; b_scratch="W/work/scratch"
  b_design="W/build/design"
else
  mkdir -p "$W"/{research,review,audit,handoff,inbox,wt,scratch,compare,evidence,tasks}
  plan="$W/spec.md"; inbox="$W/inbox"
  b_layout="1 (before 5.3: flat files)"; b_req="W/req.md (Phase A waves only)"; b_plan="W/spec.md"
  b_tasks="the code map in your mission"; b_prog="W/tasks"; b_handoff="W/handoff"; b_inbox="W/inbox"
  b_scratch="W/scratch"; b_design="design"
fi
# Engines/tools that scan the project tree must skip wave state (Godot honours .gdignore).
[[ -e "$root/.wave/.gdignore" ]] || : > "$root/.wave/.gdignore"

base="(not a git repo)"; dirty="n/a"
if git -C "$root" rev-parse --git-dir >/dev/null 2>&1; then
  # Keep wave state out of git status without touching the tracked .gitignore.
  ex="$(git -C "$root" rev-parse --git-path info/exclude)"
  [[ "$ex" = /* || "$ex" =~ ^[A-Za-z]:[/\\] ]] || ex="$root/$ex"   # C:/… = absolute on Windows (Git Bash)
  mkdir -p "$(dirname "$ex")"
  grep -qxF '/.wave/' "$ex" 2>/dev/null || echo '/.wave/' >> "$ex"
  base="$(git -C "$root" rev-parse --verify HEAD 2>/dev/null || echo '(no commits)')"
  dirty="$(git -C "$root" status --short 2>/dev/null | wc -l | tr -d ' ')"
else
  # A parent folder holding several repos: record each child repo's baseline.
  repos=""
  for d in "$root"/*/; do
    d="${d%/}"; [[ -e "$d/.git" ]] || continue
    h="$(git -C "$d" rev-parse --verify HEAD 2>/dev/null || echo '(no commits)')"
    n="$(git -C "$d" status --short 2>/dev/null | wc -l | tr -d ' ')"
    repos="$repos${repos:+ · }$(basename "$d")@$h dirty $n"
  done
  [[ -n "$repos" ]] && base="(parent folder) repos: $repos"
fi

put() { [[ -e "$1" ]] || cat > "$1"; }

put "$W/STATUS.md" <<EOF
# Wave status: $slug — lead-owned ledger (source of truth after compaction or a session limit)
Started: $now · Repo: $root · Wave dir: $W

## Triage
Route: feature-wave — fast lane: yes/no · plan check: <reason or none> · researchers: <UNKNOWN rows> · builders per stage: · destructive: yes/no

## Baseline (before any edit)
BASE: $base · dirty files at start: $dirty (separate pre-existing edits from wave edits)
typecheck / lint / test:
Commit policy: none unless explicitly authorized

## Keep-working list (existing behaviours this wave must not break)
- K1 …

## Stage log (append: ISO time · stage · event · evidence · next step)
- $now · 0 · wave dir created

## Roster (name · role · model · owns · state: running/waiting/done/stopped/replaced · handoff)

## AC board (AC-id · stage · state: open/built/audited/verified · evidence pointer)

## Open decisions / escalations

## Cost (wave-cost.mjs at close)
EOF

put "$W/ASKS.md" <<EOF
# Asks ledger ($slug) — the user's words, verbatim. Final report goes item by item.
# ID · time · verbatim ask/issue/task · status: open/in-stage Sn/done/parked · evidence

- A1 · $now · "<the user's ask, verbatim>" · open ·
EOF

if [[ ! -e "$W/BRIEF.md" ]]; then
put "$W/BRIEF.md" <<'EOF'
# Team brief — read fully before touching anything

Repo: <root> · Wave dir: W = .wave/<slug>/ · Layout <layout>: paths follow `wave paths <slug>`
Behaviour spec: <req> · Plan: <plan> · Tasks: <tasks>
Your progress: <prog>/<Sn>-<you>.md · Handoff: <handoff>/<you>.md · Inbox: <inbox>/<you>.md · Notes: <scratch>/<you>/ · Scripts: .qa/<slug>/probes/<you>/
Design refs: <design>/ref/<screen>-<w>.png · Screen specs: <design>/screens/<screen>.md
The wave folder keeps documents and evidence only. Notes go in <scratch>. Probes, Playwright and other one-off scripts go in .qa/<slug>/probes/<you>/ (deleted at close); acceptance tests in .qa/<slug>/tests/. A script inside the wave stops start, verify and close (layout 2).
Goal (ASKS IDs): <A1, …>
State at start (verified by the lead): <BASE, typecheck/lint/test baseline, known-red list>

## 0. Read first
- The project's CLAUDE.md (binding; the stricter rule wins), the technical spec's Contracts + your stage section, and your handoff note if one exists (continue from it, do not redo).
- Your tasks come from <tasks>. Copy yours, with the same IDs, into your progress file before the first edit. Do not split, merge or reword them. Resumed after a stop: continue from your handoff note and your unticked tasks.
- `<inbox>/<you>.md`: every item without a RESOLVED line is yours.

## 1. Binding rules
- Intent guard: lead messages are info/questions; only "CHANGE MISSION" or "STOP" changes your mission.
- Edit only paths you own (§2) or were granted in §2. Re-read a file right before editing it.
- Lead-only: installs/lockfile, migrations/schema apply, root configs, CLAUDE.md, shared service restarts, git mutations.
- Keep the shared tree typecheck-clean after each edit batch; scoped checks only; big refactors in your scratch dir, land in one step.
- No stubs/TODOs/mocks in product code; root-cause fixes that address the class of failure; reproduce → fix → re-run the same check.
- No timers/sleeps/polling. Blocked only on a teammate → finish the rest, end your run with "WAITING ON <x>".
- <project-specific rules copied from CLAUDE.md that matter for this wave>

## 2. Ownership (one owner per path; unit tests follow their code's owner) and grants
| Teammate | Role | Stage | Owns (may edit) |
| --- | --- | --- | --- |
| lead | lead | all | root configs, CLAUDE.md, requirement, technical spec, tasks, STATUS.md, ASKS.md, contracts, anything unowned |

Grants (lead only): <time · teammate · path · why>

## 3. Coordination
- Need a change in someone else's file → append to `<inbox>/<owner>.md`: `## <ISO-time> FROM <you> — <title>` + problem, evidence (command + output), exact diff. Then continue with other work.
- Re-read only your own inbox at every milestone; act; append `RESOLVED by <you>: …`.
- Timestamps: always `date -u +%Y-%m-%dT%H:%M:%SZ`, never guessed.

## 4. Runtime & tooling
| Teammate | Private ports | Scratch dir (<scratch>/<name>/) |
| --- | --- | --- |
Gate / scoped check / focused test / dev server commands: <exact commands, same as CI>
Hygiene: `timeout` on anything that can hang; wait with `tail -f <log> | grep -m1 '<final line>'`; never `pgrep -f`/`pkill -f`
a pattern your own command contains; kill only your own trees by PID or unique string; check `ss -ltnp` (macOS: `lsof -nP -iTCP -sTCP:LISTEN`; Windows: `netstat -ano -p tcp | grep LISTENING`) before binding;
long `test.setTimeout` ≠ hang; leave nothing running.

## 5. Lead decisions (reversible by the owner)
- L1 …

## 6. Definition of done (every teammate)
1. Every AC you own is met and proven by a real run.
2. Regression tests next to the code for every product fix.
3. Scoped checks green: <typecheck / lint / tests commands>.
4. After EACH task, not only at the end: tick it in `<prog>/<Sn>-<you>.md`, append one line under it (files · check · result), and rewrite `<handoff>/<you>.md` with `STATUS: IN PROGRESS`, done, next, files and the evidence so far. A run can stop at its turn limit at any time; work not in these two files is lost.
5. `<handoff>/<you>.md` (≤60 lines) rewritten before EVERY run ends:
   `STATUS: DONE | WAITING ON <x> | BLOCKED <why> | IN PROGRESS` · done · open · next · files ·
   `EVIDENCE:` one line per AC — command → exit code + ≤10 lines of output (or DOM/HTTP excerpt).
6. Final message ≤6 lines: STATUS, files changed, checks with exact results, inbox items filed, open items. Never claim an unobserved pass.
EOF
# -i.tmp: the only in-place form GNU and BSD (macOS) sed both accept.
sed -i.tmp -e "s|<root>|$root|; s|<slug>|$slug|g; s|<layout>|$b_layout|; s|<req>|$b_req|; s|<plan>|$b_plan|" \
  -e "s|<tasks>|$b_tasks|g; s|<prog>|$b_prog|g; s|<handoff>|$b_handoff|g; s|<inbox>|$b_inbox|g" \
  -e "s|<scratch>|$b_scratch|g; s|<design>|$b_design|g" "$W/BRIEF.md" && rm -f "$W/BRIEF.md.tmp"
fi

put "$inbox/lead.md" <<EOF
# Inbox: lead ($slug) — append only; format in BRIEF.md §3
EOF

put "$plan" <<'EOF'
# Plan: <title>
<!-- How it is built (Spec Kit's plan.md, plus stages, verification and risks). What it does lives in task.md and
     spec/spec.md: cite their IDs (A1, AC-1, K-1, R-1), never copy their text. Budget: policy.json plan.spec_lines.
     Rules: spec-phase.md "Plan". -->
## Summary — the approach chosen and 1–2 rejected (why); the asks and ACs it serves (IDs); a refactor states before → after
## Technical context — only what this change touches: language/framework, storage, test runner, constraints, scale (file:line)
## Reuse — capability | REUSE/EXTEND/CREATE/UNKNOWN | source file:line · tests: existing → extend → new on the real handler
## Contracts and data model — interfaces, signatures, API shapes, schema, migrations (expand → contract); large ones in plan/contracts/, plan/data-model.md
## Project rules check — rule | source file:line | how this plan honors it (whenever the project has a CLAUDE.md or a pack)
## Stages — per stage "### Sn: <behaviour>" · Blocked by · Owns: paths → owner (with docs of a changed contract) · ACs: IDs · Screens: P-ids of the approved prototype · fits one fresh context
## Verification — AC-n or K-n | verify: command / manual steps | stage | P0/P1 (IDs only: the sentence stays in task.md)
## Technical decisions — D-n | decision | why, rejected | source: LEAD / USER (time, verbatim) / CRITIC r<n>
## Risks and rollback — `security: S1 — why` · `performance: S2 — budget (p95 < 300 ms on 10k rows)` · or `security: none — reason`; how to roll back
## Change log — time · change · why · ACs/owners affected
EOF

echo "wave dir: $W"
ls -1 "$W"
echo "BASE: $base (dirty files: $dirty)"
echo "--- listening TCP ports (avoid when assigning private ports):"
if command -v ss >/dev/null 2>&1; then
  (ss -ltnH 2>/dev/null | awk '{print $4}' | sed 's/.*://' | sort -n | uniq | tr '\n' ' '; echo) || true
elif command -v lsof >/dev/null 2>&1; then  # macOS: no ss
  (lsof -nP -iTCP -sTCP:LISTEN 2>/dev/null | awk 'NR>1{print $9}' | sed 's/.*://' | sort -n | uniq | tr '\n' ' '; echo) || true
else  # Windows (Git Bash): neither ss nor lsof
  (netstat -ano -p tcp 2>/dev/null | tr -d '\r' | awk '$4=="LISTENING"{print $2}' | sed 's/.*://' | sort -n | uniq | tr '\n' ' '; echo) || true
fi
