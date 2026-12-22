#!/bin/sh
# PreToolUse hook (Write, Edit) of the feature-wave and acceptance-testing skills and of the agents that write files.
# Refuses a script inside a wave folder (.wave/<slug>/, LAYOUT 2) and says where it belongs. `wave start`, `verify` and
# `close` check the same rule for files made any other way (Bash, a tool's output).
# Exit 2 blocks the call. Anything unclear passes with exit 0: this hook must never stop normal work.
file=$(sed -n 's/.*"file_path" *: *"\([^"]*\)".*/\1/p' | head -n 1 | sed 's/\\\\/\//g')
case "$file" in
  */.wave/*/wt/*|*/.wave/*/concept/*) exit 0 ;;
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
echo "Not written: a wave folder keeps documents and evidence, not scripts. Write ${file##*/} to $root/.qa/$slug/probes/<your name>/ (throwaway; deleted at close) or, for an acceptance test, to $root/.qa/$slug/tests/." >&2
exit 2
