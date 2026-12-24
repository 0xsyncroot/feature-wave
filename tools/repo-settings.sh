#!/usr/bin/env bash
# The GitHub settings of this repository that no file in it can switch on. Needs `jq`, and `gh` signed in as an admin.
#   tools/repo-settings.sh            show what it would send, change nothing
#   tools/repo-settings.sh --apply    send it; safe to run again
# Run it after the workflows are on main: the branch rule waits for the check "CI passed".
set -euo pipefail
cd "$(dirname "$0")/.."

apply=false
case "${1:-}" in
  "") ;;
  --apply) apply=true ;;
  *) echo "usage: tools/repo-settings.sh [--apply]" >&2; exit 2 ;;
esac

repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)
send() { # send WHAT gh-api-arguments…
  echo "- $1"; shift
  if $apply; then gh api --silent "$@"; else echo "    gh api $*"; fi
}

echo "$repo ($($apply && echo applying || echo 'dry run, nothing is sent'))"

label() { # label NAME COLOUR DESCRIPTION
  echo "- label \"$1\""
  if $apply; then gh label create "$1" --repo "$repo" --color "$2" --description "$3" --force > /dev/null; fi
}
label "area: skills" 1d76db "Skill texts, templates and agents"
label "area: scripts" 1d76db "Scripts, installer and build tools"
label "area: tests" 1d76db "Tests"
label "area: docs" 1d76db "Documentation"
label "area: ci" 1d76db "Workflows and repository settings"
label "review: security" b60205 "Runs on users' machines or shapes the package: read every line"
label "quality miss" d93f0b "A defect that a wave passed"

send "private vulnerability reports" -X PUT "repos/$repo/private-vulnerability-reporting"
send "alerts for vulnerable dependencies" -X PUT "repos/$repo/vulnerability-alerts"
send "pull requests that fix vulnerable dependencies" -X PUT "repos/$repo/automated-security-fixes"
send "delete a branch once it is merged" -X PATCH "repos/$repo" -F delete_branch_on_merge=true

id=$(gh api "repos/$repo/rulesets" --jq '.[] | select(.name == "main" and .source_type == "Repository") | .id')
if [ -n "$id" ]; then
  send "branch rule for main (update)" -X PUT "repos/$repo/rulesets/$id" --input .github/rulesets/main.json
else
  send "branch rule for main (new)" -X POST "repos/$repo/rulesets" --input .github/rulesets/main.json
fi

# GitHub blocks pull_request_target in public repositories. This policy allows it for label.yml and no other workflow.
api="X-GitHub-Api-Version: 2026-03-10"
policy=.github/rulesets/label-workflow.json
id=$(gh api -H "$api" "repos/$repo/actions/policies" --jq ".policies[] | select(.name == $(jq .name "$policy")) | .id")
if [ -n "$id" ]; then
  send "Actions policy for label.yml (update)" -H "$api" -X PUT "repos/$repo/actions/policies/$id" --input "$policy"
else
  send "Actions policy for label.yml (new)" -H "$api" -X POST "repos/$repo/actions/policies" --input "$policy"
fi
