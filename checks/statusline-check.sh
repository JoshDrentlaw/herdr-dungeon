#!/bin/bash
# Runs the whole status line in a throwaway home and checks the file it writes for the mods: the right pid (found
# by parent on Linux and macOS, by session id on Windows), every field, and empty ones staying in their place.
SCRIPT=${SCRIPT:-$(dirname "$0")/../statusline/statusline-command.sh}
unset XDG_CACHE_HOME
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
# The git cache belongs to you alone.
[ -n "$(find "$home/.cache/herdr-dungeon" -prune -perm 700)" ] && [ -f "$home"/.cache/herdr-dungeon/git-* ] || { echo "FAIL git cache isn't private"; exit 1; }
# Claude Code didn't name the agent: only a real --agent argument of the session's process counts (Linux: /proc).
agent_of() {
    HOME="$home" SCRIPT="$SCRIPT" bash -c 'echo "{\"pid\":$$,\"sessionId\":\"s2\"}" > "$HOME/.claude/sessions/$$.json"
        echo "{\"session_id\":\"s2\",\"cwd\":\"/nowhere\"}" | bash "$SCRIPT" >/dev/null; jq -r .agent "$HOME/.config/herdr-app/data/dungeon-tabs/xp/$$.json"' claude "$@"
}
if [ -r /proc/self/cmdline ]; then
    agents="$(agent_of --agent morg) $(agent_of --agent=morg hi) [$(agent_of "how does claude --agent morg start?")] [$(agent_of "--agent=morg starts a role")]"
    [ "$agents" = "morg morg [] []" ] || { echo "FAIL --agent: got $agents"; exit 1; }
fi
[[ "$got" == "$want" && "$line" == *"my repo"*1m5s* ]] && echo PASS || { echo "FAIL"; echo " got  $got"; echo " want $want"; echo " line $line"; exit 1; }
