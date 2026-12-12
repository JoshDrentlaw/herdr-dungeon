#!/bin/bash
# Links this repo into place: the mods, layout, theme and background into Herdr's config, and the
# status line into ~/.claude. Anything already there that isn't our link is moved to a dated
# backup folder first (outside the mods folder, so Herdr never loads a backup as a mod).
set -euo pipefail
repo="$(cd "$(dirname "$0")" && pwd)"
herdr="${HERDR_CONFIG:-$HOME/.config/herdr-app}"
backup="$HOME/.local/share/herdr-dungeon/backup-$(date +%Y%m%d-%H%M%S)"

link() { # link <repo path> <target>
  local src="$repo/$1" dst="$2"
  if [[ -L "$dst" && "$(readlink "$dst")" == "$src" ]]; then echo "ok      $dst"; return; fi
  if [[ -e "$dst" || -L "$dst" ]]; then
    mkdir -p "$backup/$(dirname "$1")"
    mv "$dst" "$backup/$1"
    echo "backup  $dst -> $backup/$1"
  fi
  mkdir -p "$(dirname "$dst")"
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
link statusline/statusline-command.sh "$HOME/.claude/statusline-command.sh"

[[ -f "$herdr/fonts/Jersey10-Regular.ttf" ]] || echo "note    Jersey 10 isn't in $herdr/fonts: get it from fonts.google.com/specimen/Jersey+10"
