#!/bin/bash
# Links this repo into place: the mods (with the font), layout, theme and background into Herdr's config,
# and the status line and the /recruit skill into ~/.claude, then names the status line in Claude Code's settings. Anything already there
# that isn't our link is moved to a dated backup folder first (outside the mods folder, so Herdr never
# loads a backup as a mod).
# On Windows (run it in Git Bash) it copies instead, as symlinks there need admin rights: run it again after a git pull.
# In WSL with Herdr on Windows, the app's files are copied to its Windows folder, and Claude's are linked here in WSL.
# Run it on both sides to use both: they share the app's files, and each has its own status line.
set -euo pipefail
repo="$(cd "$(dirname "$0")" && pwd)"
backup="$HOME/.local/share/herdr-dungeon/backup-$(date +%Y%m%d-%H%M%S)"

windows=""; [[ "$OSTYPE" == msys* || "$OSTYPE" == cygwin* ]] && windows=1
herdr="${HERDR_APP_HOME:-}"
if [[ -z "$herdr" ]]; then
  herdr="$HOME/.config/herdr-app"
  if command -v wslpath >/dev/null && command -v cmd.exe >/dev/null; then
    win="$(cmd.exe /c 'echo %USERPROFILE%' 2>/dev/null </dev/null | tr -d '\r')" || win=""
    [[ -n "$win" ]] && win="$(wslpath -u "$win")/.config/herdr-app"
    [[ -n "$win" && -d "$win" ]] && herdr="$win" && echo "note    WSL: installing the app's files for Herdr on Windows, in $win"
  fi
fi
# Windows can't follow WSL's symlinks, so the app's files are copied there too.
copy="$windows"; [[ -n "${win:-}" && "$herdr" == "${win:-}" || "$herdr" == /mnt/[a-z]/* ]] && copy=1

link() { # link <repo path> <target>
  local src="$repo/$1" dst="$2"
  # Herdr writes its typings and a jsconfig.json into each mod, so they don't count as a difference.
  if [[ -n "$copy" ]] && diff -rq -x '*.d.ts' -x jsconfig.json "$src" "$dst" >/dev/null 2>&1; then echo "ok      $dst"; return; fi
  if [[ -L "$dst" && "$(readlink "$dst")" == "$src" ]]; then echo "ok      $dst"; return; fi
  if [[ -e "$dst" || -L "$dst" ]]; then
    mkdir -p "$backup/$(dirname "$1")"
    mv "$dst" "$backup/$1"
    echo "backup  $dst -> $backup/$1"
  fi
  mkdir -p "$(dirname "$dst")"
  if [[ -n "$copy" ]]; then cp -R "$src" "$dst"; echo "copied  $dst"; return; fi
  ln -s "$src" "$dst"
  echo "linked  $dst"
}

# Cloned straight into Herdr's config folder (best for editing: Herdr's live reload doesn't follow
# symlinks), the theme is already in place and only the status line needs linking.
if [[ "$repo" != "$(cd "$herdr" 2>/dev/null && pwd)" ]]; then
  for m in "$repo"/mods/dungeon-*/; do m="$(basename "$m")"; link "mods/$m" "$herdr/mods/$m"; done
  link layouts/dungeon.json "$herdr/layouts/dungeon.json"
  link themes/dungeon.json "$herdr/themes/dungeon.json"
  link backgrounds/stone2.png "$herdr/backgrounds/stone2.png"
fi
copy="$windows" # Claude Code's own files: in WSL they stay on the Linux side, where links work.
# Its own file name, so an existing ~/.claude/statusline-command.sh is never touched.
link statusline/statusline-command.sh "$HOME/.claude/dungeon-statusline.sh"
# /recruit: turns a session you like into a Claude Code agent and bonds its hero to it.
link skills/recruit "$HOME/.claude/skills/recruit"

# Claude Code runs the status line only when its settings name it. Add it if there's none; never replace another.
command -v jq >/dev/null || { echo "note    install jq: the status line needs it"; exit 0; }
settings="$HOME/.claude/settings.json" want='bash ~/.claude/dungeon-statusline.sh'
# On Windows a bare `bash` can be WSL's. Short (8.3) paths have no spaces, so this runs in any shell without quotes.
if [[ -n "$windows" ]]; then
  root="$(cygpath -ms /)"
  want="${root%/}/bin/bash.exe $(cygpath -ms "$HOME")/.claude/dungeon-statusline.sh"
fi
have="$(jq -r '.statusLine.command // empty' "$settings" 2>/dev/null || true)"
if [[ -z "$have" ]]; then
  [[ -f "$settings" ]] || echo '{}' > "$settings"
  if jq --arg c "$want" '.statusLine = {type: "command", command: $c}' "$settings" > "$settings.tmp" 2>/dev/null; then
    mv "$settings.tmp" "$settings"; echo "set     statusLine in $settings"
  else rm -f "$settings.tmp"; echo "note    couldn't read $settings: add \"statusLine\": {\"type\": \"command\", \"command\": \"$want\"}"; fi
elif [[ "$have" != *dungeon-statusline.sh* ]]; then
  echo "note    $settings already has a status line ($have): set \"statusLine.command\" to \"$want\" to use the theme's"
else echo "ok      statusLine in $settings"; fi
