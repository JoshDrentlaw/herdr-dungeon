#!/bin/bash
input=$(cat)

# ── Extract fields ──────────────────────────────────────────────
WINDOWS=""
if [[ "$OSTYPE" == msys* || "$OSTYPE" == cygwin* ]]; then
    WINDOWS=1
    # A terminal opened before winget installed jq doesn't have it on PATH yet.
    command -v jq >/dev/null || for d in "$(cygpath "$LOCALAPPDATA")"/Microsoft/WinGet/{Links,Packages/jqlang.jq_*}; do PATH="$PATH:$d"; done
    jq() { command jq -b "$@"; } # -b: no CRLF
fi
# One jq call for every field: starting a process is slow on Windows. \u001f separates, as it keeps empty fields.
IFS=$'\x1f' read -r MODEL DIR CWD COST PCT DURATION_MS LINES_ADD LINES_DEL FIVE_H FIVE_H_RESET WEEK WEEK_RESET \
    SESSION_NAME WORKTREE SESSION_ID XP_LOG AGENT_NAME < <(printf '%s' "$input" | jq -r '[
    .model.display_name, .workspace.current_dir, .cwd, (.cost.total_cost_usd // 0), (.context_window.used_percentage // 0 | floor),
    (.cost.total_duration_ms // 0 | floor), (.cost.total_lines_added // 0), (.cost.total_lines_removed // 0),
    .rate_limits.five_hour.used_percentage, .rate_limits.five_hour.resets_at, .rate_limits.seven_day.used_percentage, .rate_limits.seven_day.resets_at,
    .session_name, .worktree.name, .session_id, .transcript_path, .agent.name
    ] | map(. // "" | tostring | gsub("[\n\r\u001f]"; " ")) | join("\u001f")')
[ -n "$WINDOWS" ] && DIR="${DIR//\\//}"

# ── Colors ──────────────────────────────────────────────────────
BOLD='\033[1m'
DIM='\033[2m'
CYAN='\033[36m'
GREEN='\033[32m'
YELLOW='\033[33m'
RED='\033[31m'
MAGENTA='\033[35m'
BLUE='\033[34m'
WHITE='\033[37m'
RESET='\033[0m'

# ── Git info (cached) ──────────────────────────────────────────
# One cache per directory: sessions in different repos would otherwise show each other's branch.
# In a private folder: in /tmp, another user of the machine could put a file or a link there first.
CACHE_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/herdr-dungeon"
[ -d "$CACHE_DIR" ] || mkdir -p -m 700 "$CACHE_DIR"
CACHE_FILE="$CACHE_DIR/git-$(printf '%s' "$CWD" | cksum | cut -d' ' -f1)"
CACHE_MAX_AGE=5

cache_is_stale() {
    [ ! -f "$CACHE_FILE" ] || \
    [ $(($(date +%s) - $(stat -c %Y "$CACHE_FILE" 2>/dev/null || stat -f %m "$CACHE_FILE" 2>/dev/null || echo 0))) -gt $CACHE_MAX_AGE ]
}

if cache_is_stale; then
    if git -C "$CWD" rev-parse --git-dir > /dev/null 2>&1; then
        BRANCH=$(git -C "$CWD" branch --show-current 2>/dev/null)
        [ -z "$BRANCH" ] && BRANCH=$(git -C "$CWD" rev-parse --short HEAD 2>/dev/null)
        STAGED=$(git -C "$CWD" diff --cached --numstat 2>/dev/null | wc -l | tr -d ' ')
        MODIFIED=$(git -C "$CWD" diff --numstat 2>/dev/null | wc -l | tr -d ' ')
        UNTRACKED=$(git -C "$CWD" ls-files --others --exclude-standard 2>/dev/null | wc -l | tr -d ' ')
        echo "$BRANCH|$STAGED|$MODIFIED|$UNTRACKED" > "$CACHE_FILE"
    else
        echo "|||" > "$CACHE_FILE"
    fi
fi

IFS='|' read -r BRANCH STAGED MODIFIED UNTRACKED < "$CACHE_FILE"

# ── Line 1: Dir + Worktree + Session + Duration ────────────────
# (model, git, context, rate limit and lines changed live on the Herdr character sheet)

# Directory
LINE1="${BLUE}${DIR##*/}${RESET}"

# Worktree indicator
if [ -n "$WORKTREE" ]; then
    LINE1="${LINE1} ${DIM}[wt:${WORKTREE}]${RESET}"
fi

# Session name
if [ -n "$SESSION_NAME" ]; then
    LINE1="${LINE1} ${DIM}│${RESET} ${WHITE}${SESSION_NAME}${RESET}"
fi

# Duration
DURATION_SEC=$((DURATION_MS / 1000))
HOURS=$((DURATION_SEC / 3600))
MINS=$(( (DURATION_SEC % 3600) / 60 ))
SECS=$((DURATION_SEC % 60))
if [ "$HOURS" -gt 0 ]; then
    TIME_FMT="${HOURS}h${MINS}m"
elif [ "$MINS" -gt 0 ]; then
    TIME_FMT="${MINS}m${SECS}s"
else
    TIME_FMT="${SECS}s"
fi
LINE1="${LINE1} ${DIM}│${RESET} ${CYAN}${TIME_FMT}${RESET}"

# ── Herdr Dungeon: XP (context %) and level (compactions) for the tab cards, sheet and Treasury ──
# Keyed by the Claude process id, which Herdr knows as the terminal's foreground pid.
if [ -n "$WINDOWS" ]; then
    # Git Bash can't see its Windows parents, so take the newest session file with this session's id.
    XP_PID=$(cat "$HOME"/.claude/sessions/*.json 2>/dev/null | jq -rs --arg id "$SESSION_ID" \
        'map(select(.sessionId == $id)) | max_by(.updatedAt // .startedAt // 0) | .pid // empty')
else
    XP_PID=$PPID
    while [ "${XP_PID:-1}" -gt 1 ] && [ ! -f "$HOME/.claude/sessions/$XP_PID.json" ]; do
        XP_PID=$(ps -o ppid= -p "$XP_PID" 2>/dev/null | tr -d ' ')
    done
fi
if [ "${XP_PID:-1}" -gt 1 ]; then
    XP_N=0
    [ -f "$XP_LOG" ] && XP_N=$(grep -c '"subtype":"compact_boundary"' "$XP_LOG")
    # The session's name, only if a person gave it one: /rename (or --name) writes a custom-title record;
    # session_name also carries Claude's own ai-title, which shouldn't rename anything.
    XP_NAME=""
    [ -f "$XP_LOG" ] && XP_NAME=$(grep '^{"type":"custom-title"' "$XP_LOG" | tail -1 | jq -r '.customTitle // empty' 2>/dev/null)
    # spellbook:start. Spells cast this session: skills (Skill tool calls and typed /commands) and summons
    # (subagents), as [{kind, name, n, casts: [{at, on, out, you}]}], the last cast first. casts holds the newest 8: when,
    # what on (a skill's arguments, a summon's description), out: true while a summon hasn't come back, and you: true
    # for a skill the person asked for: typed as a command, or named in their last message ("tests pass. /submit"),
    # which Claude Code logs as the agent's own call. Another agent's message (<hc from=...>) or a schedule isn't the person.
    # Claude Code writes one call several times (a call-started record, the assistant message, an api-request-blob
    # copy), so grep only finds candidate lines, and jq counts each assistant tool call once, by its id.
    # ponytail: built-in /commands aren't spells, by a hand-kept deny list; a new one shows until it's added.
    BUILTIN='^(add-dir|agents|bashes|bug|clear|compact|config|context|cost|doctor|effort|exit|export|fast|feedback|help|hooks|ide|init|login|logout|mcp|memory|model|output-style|permissions|plugin|privacy-settings|release-notes|reload-plugins|resume|rewind|sandbox|status|tasks|terminal-setup|theme|todos|upgrade|usage|vim)$'
    SPELLS='[]'
    [ -f "$XP_LOG" ] && CASTS=$(command grep -hE '"name":"(Skill|Agent|Task)"|"content":"<command-message>|"kind":"human"' "$XP_LOG" \
        | jq -Rnc --arg builtin "$BUILTIN" 'def line: tostring | gsub("\\s+"; " ") | .[:120];
            def said: (if .type == "user" and .origin.kind? == "human" then .message.content
                elif .type == "attachment" and .attachment.origin.kind? == "human" then .attachment.prompt else null end)
                | if type == "array" then map(.text? // empty) | join("\n") else . end
                | if type == "string" and contains("<hc from=") then "" else . end;
            [foreach (inputs | fromjson?) as $r (null; ($r | said) // .; . as $said | $r
            | if .type == "assistant" then .message.content[]? | select(.type? == "tool_use")
                | if .name == "Skill" then {id, kind: "skill", name: .input.skill, on: (.input.args // "" | line),
                        you: (.input.skill as $s | $said // "" | test("(^|[^\\w/.~<>-])/([\\w-]+:)?" + ($s | split(":") | last) + "(?![\\w/:-])"))}
                  elif .name == "Agent" or .name == "Task" then {id, kind: "summon", name: (.input.subagent_type // "general-purpose"), on: (.input.description // "" | line)} else empty end
              elif .type == "user" then .message.content | strings
                | capture("^<command-message>[^<]*</command-message>\n<command-name>/(?<name>[^<]+)</command-name>(\n<command-args>(?<on>[^<]*))?") | {id: null, kind: "skill", name, on: (.on // "" | line), you: ($r.turnOrigin != "scheduled")}
              else empty end
            | .at = ($r.timestamp // "" | sub("\\.\\d+Z$"; "Z") | (fromdateiso8601? // 0)))]
            | (map(select(.id)) | unique_by(.id)) + map(select(.id | not)) | map(select(.kind == "summon" or (.name | test($builtin) | not)))')
    # Which summons came back: a result that isn't just "launched", or the notification that one finished.
    BACK='[]'
    SUMMONS=$(jq -r '.[] | select(.kind == "summon").id' <<< "${CASTS:-[]}")
    [ -n "$SUMMONS" ] && BACK=$(command grep -hF "$SUMMONS" "$XP_LOG" | jq -Rnc '[inputs | fromjson?
        | if .type == "user" and (.message.content | type) == "array" then select(((.toolUseResult | objects | .status) // "") != "async_launched") | .message.content[] | .tool_use_id? // empty
          else (.content?, .message.content?) | strings | select(startswith("<task-notification>")) | scan("<tool-use-id>([^<]+)")[0] end]')
    [ -n "$CASTS" ] && SPELLS=$(jq -c --argjson back "${BACK:-[]}" 'map(.id as $id | .out = (.kind == "summon" and ($back | index($id) | not)))
        | group_by([.kind, .name]) | map(sort_by(-.at) | {kind: .[0].kind, name: .[0].name, n: length, casts: (map({at, on, out, you: (.you // false)}) | .[:8])}) | sort_by(-.casts[0].at)' <<< "$CASTS")
    # spellbook:end
    # The agent Claude was started as (`--agent house` = a Dr. House review, shown as a Cleric).
    # Only a real argument counts: a prompt may talk about --agent too.
    XP_AGENT=""; PREV=""
    if [ -r "/proc/$XP_PID/cmdline" ]; then
        while IFS= read -r -d '' ARG; do
            [ "$PREV" = --agent ] && XP_AGENT=$ARG
            [[ "$ARG" == --agent=* ]] && XP_AGENT=${ARG#--agent=}
            [[ "$XP_AGENT" =~ ^[A-Za-z0-9_-]+$ ]] && break
            XP_AGENT=""; PREV=$ARG
        done < "/proc/$XP_PID/cmdline"
    fi
    XP_DIR="$HOME/.config/herdr-app/data/dungeon-tabs/xp"
    # Plus the character sheet on the active card: gold (cost), damage (lines),
    # torches (5h limit, back on a short rest), rations (weekly limit, back on a long rest), loot (git counts)
    # and the /rename name, XP_NAME (dungeon-tabs names the session's tab after it).
    # Claude Code names the agent itself; the command line above is only the fallback.
    [ -n "$AGENT_NAME" ] && XP_AGENT=$AGENT_NAME
    mkdir -p "$XP_DIR" && jq -cn --argjson pct "${PCT:-0}" --argjson compactions "${XP_N:-0}" --arg agent "$XP_AGENT" \
        --arg model "$MODEL" --argjson cost "${COST:-0}" --argjson add "${LINES_ADD:-0}" --argjson del "${LINES_DEL:-0}" \
        --arg slots "$FIVE_H" --arg rest "$FIVE_H_RESET" --arg dice "$WEEK" --arg longRest "$WEEK_RESET" --arg branch "$BRANCH" \
        --argjson staged "${STAGED:-0}" --argjson modified "${MODIFIED:-0}" --argjson untracked "${UNTRACKED:-0}" --argjson spells "${SPELLS:-[]}" --arg name "$XP_NAME" \
        '{$pct,$compactions,$agent,$model,$cost,$add,$del,slots:($slots|tonumber? // null),rest:($rest|tonumber? // null),dice:($dice|tonumber? // null),longRest:($longRest|tonumber? // null),$branch,$staged,$modified,$untracked,$spells,$name}' > "$XP_DIR/$XP_PID.tmp" \
        && mv "$XP_DIR/$XP_PID.tmp" "$XP_DIR/$XP_PID.json"
fi

# ── Output ─────────────────────────────────────────────────────
printf '%b\n' "$LINE1"