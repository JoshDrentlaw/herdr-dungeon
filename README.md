# herdr-dungeon

A D&D / roguelike theme for Herdr: every agent session is a party member with a rolled
class, race, name and portrait. Spaces are Realms (towns, dungeons, bounties, camps), tickets are quests,
usage limits are short and long rests, and skills and subagents fill a spellbook.

## Install

```sh
git clone <this repo> ~/dev/herdr-dungeon
~/dev/herdr-dungeon/install.sh
```

`install.sh` symlinks the mods, layout, theme, background and status line into place, and moves anything
already there to `~/.local/share/herdr-dungeon/backup-<date>/`. Then pick the `dungeon` layout and theme in
Herdr. The UI font is [Jersey 10](https://fonts.google.com/specimen/Jersey+10): put the .ttf in
`~/.config/herdr-app/fonts/` and set `"ui_font": "Jersey 10"`.

## What's here

| Path | What |
|---|---|
| `mods/dungeon-side` | Left sidebar: Treasury (rests), Realms, Party roster, Quest Board. Holds the master `party.js`. |
| `mods/dungeon-sheet` | Character sheet: portrait, stats, loot, spellbook. |
| `mods/dungeon-tabs`, `-pane`, `-toast`, `-changes`, `-files` | Tab cards, pane headers, game-event toasts, and the side panels. |
| `layouts/dungeon.json`, `themes/dungeon.json`, `backgrounds/` | The layout, colors and stone wall. |
| `statusline/statusline-command.sh` | Claude Code status line. Writes the XP, rests and spellbook data the mods read. |
| `checks/` | `bash checks/all.sh` runs them all. |

## Editing

`party.js` (classes, races, names, followers) is copied into five mods because Herdr mods can't share
files. Edit `mods/dungeon-side/party.js`, copy it to the other four, and run `checks/party-sync.sh`.
After editing a mod, `herdr-app check ~/.config/herdr-app/mods/<mod>` reloads it.
