#!/bin/sh
# PreToolUse hook (Write, Edit) of the feature-wave and acceptance-testing skills and of the agents that write files.
# 1. Notes which session writes which file in .wave/touched.log: several sessions share one folder, and git cannot tell
#    them apart. `wave diff`, `wave files` and `wave close` read it (src/wave/touch.ts).
# 2. Refuses a script inside a wave folder (.wave/<slug>/, LAYOUT 2) and says where it belongs. `wave start`, `verify` and
#    `close` check the same rule for files made any other way (Bash, a tool's output).
# Exit 2 blocks the call. Anything unclear passes with exit 0: this hook must never stop normal work.
input=$(cat)
field() { printf '%s\n' "$input" | sed -n "s/.*\"$1\" *: *\"\([^\"]*\)\".*/\1/p" | head -n 1; }
file=$(field file_path | sed 's/\\\\/\//g')
session=$(field session_id | tr -cd 'A-Za-z0-9_-')
dir=$file
while [ -n "$dir" ] && [ ! -d "$dir/.wave" ]; do
  case "$dir" in */*) dir=${dir%/*} ;; *) dir= ;; esac
done
if [ -n "$dir" ] && [ -n "$session" ]; then
  { printf '%s\t%s\t%s\n' "$(date +%s)" "$session" "${file#"$dir"/}" >> "$dir/.wave/touched.log"; } 2>/dev/null || :
fi
case "$file" in
  */.wave/*/wt/*|*/.wave/*/concept/*|*/.wave/*/plan/contracts/*) exit 0 ;;
  */.wave/*/*) ;;
  *) exit 0 ;;
esac
case "$file" in
  *.mjs|*.cjs|*.js|*.ts|*.tsx|*.jsx|*.py|*.sh|*.ps1|*.bat|*.cmd|*.rb) ;;
  *) exit 0 ;;
esac
root=${file%%/.wave/*}
rest=${file#*/.wave/}
slug=${rest%%/*}
[ "$(cat "$root/.wave/$slug/LAYOUT" 2>/dev/null | tr -d ' \r\n')" = "2" ] || exit 0
echo "Not written: a wave folder keeps documents and evidence, not scripts. Write ${file##*/} to $root/.qa/$slug/probes/<your name>/ (throwaway; deleted at close) or, for an acceptance test, to $root/.qa/$slug/tests/. A contract between builders goes to $root/.wave/$slug/plan/contracts/." >&2
exit 2
