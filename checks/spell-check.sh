#!/bin/bash
# Runs the status line's spellbook block (between its markers) on a fixture transcript holding real records
# plus the decoys that once inflated counts: tool output, call-started and api-request-blob copies, a
# wireToolInputs echo, the same call written twice; and a half-written last line.
# Each line wanted: kind name xcount, then its casts, newest first: the second it was cast, what on, "out" if it's still away,
# "you" if the person asked for it.
SCRIPT=${SCRIPT:-$(dirname "$0")/../statusline/statusline-command.sh}
XP_LOG=$(dirname "$0")/spell-fixture.jsonl
eval "$(sed -n '/# spellbook:start/,/# spellbook:end/p' "$SCRIPT")"
want='skill named x5 | 26 | 24 | 22 | 20 you | 18
skill sentry:seer x1 | 16 you
skill queued x1 | 14 you
skill pic x1 | 12 you
skill steward x1 | 11
skill ponytail:ponytail x1 | 10
skill orient x2 | 9 you | 1 ABC-1 you
summon general-purpose x1 | 6
summon miller x2 | 4 | 3 trace x out
skill pdf x1 | 2 a long note'
got=$(jq -r '.[] | "\(.kind) \(.name) x\(.n)" + (.casts | map(" | \(.at % 60)" + (if .on == "" then "" else " " + .on end) + (if .out then " out" else "" end) + (if .you then " you" else "" end)) | join(""))' <<< "$SPELLS")
[ "$got" = "$want" ] && echo PASS || { echo "FAIL"; diff <(echo "$want") <(echo "$got"); exit 1; }
