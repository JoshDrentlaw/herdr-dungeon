#!/bin/bash
# Runs the whole status line in a throwaway home and checks the file it writes for the mods: the right pid (found
# by parent on Linux and macOS, by session id on Windows), every field, and empty ones staying in their place.
SCRIPT=${SCRIPT:-$(dirname "$0")/../statusline/statusline-command.sh}
home=$(mktemp -d); trap 'rm -rf "$home"' EXIT
mkdir -p "$home/.claude/sessions"
echo "{\"pid\":$$,\"sessionId\":\"s1\",\"updatedAt\":2}" > "$home/.claude/sessions/$$.json"
echo '{"pid":999999,"sessionId":"other","updatedAt":3}' > "$home/.claude/sessions/999999.json"
line=$(HOME="$home" bash "$SCRIPT" <<'JSON'
{"session_id":"s1","cwd":"/nowhere","workspace":{"current_dir":"/some/my repo"},"model":{"display_name":"Opus"},"agent":{"name":"morg"},
 "cost":{"total_cost_usd":1.25,"total_duration_ms":65000,"total_lines_added":3},"context_window":{"used_percentage":12.7},
 "rate_limits":{"seven_day":{"used_percentage":30,"resets_at":1798700000}}}
JSON
)
want='{"pct":12,"compactions":0,"agent":"morg","model":"Opus","cost":1.25,"add":3,"del":0,"slots":null,"rest":null,"dice":30,"longRest":1798700000,"branch":"","staged":0,"modified":0,"untracked":0,"spells":[],"name":""}'
got=$(cat "$home/.config/herdr-app/data/dungeon-tabs/xp/$$.json")
[[ "$got" == "$want" && "$line" == *"my repo"*1m5s* ]] && echo PASS || { echo "FAIL"; echo " got  $got"; echo " want $want"; echo " line $line"; exit 1; }
