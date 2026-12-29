#!/bin/bash
# Runs the status line's spellbook block (between its markers) on a fixture transcript holding real records
# plus the decoys that once inflated counts: tool output, call-started and api-request-blob copies, a
# wireToolInputs echo, the same call written twice; and a half-written last line.
SCRIPT=${SCRIPT:-$(dirname "$0")/../statusline/statusline-command.sh}
XP_LOG=$(dirname "$0")/spell-fixture.jsonl
eval "$(sed -n '/# spellbook:start/,/# spellbook:end/p' "$SCRIPT")"
want='[{"kind":"summon","name":"miller","n":2},{"kind":"skill","name":"orient","n":2},{"kind":"summon","name":"general-purpose","n":1},{"kind":"skill","name":"pdf","n":1},{"kind":"skill","name":"ponytail:ponytail","n":1}]'
got=$(echo "$SPELLS" | jq -c 'sort_by(-.n, .name)')
[ "$got" = "$want" ] && echo PASS || { echo "FAIL"; echo " got  $got"; echo " want $want"; exit 1; }
