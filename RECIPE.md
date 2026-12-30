# Dungeon

A D&D / roguelike Herdr layout for running many coding agents at once. Every agent session becomes a
party member with a rolled class, race, name and pixel portrait; repos become a map of towns and
dungeons, tickets become quests, the account's usage limits become torches and rations, and a character
sheet beside the focused session shows its level, gold, loot and spellbook. Pixel font (Jersey 10) on a
stone wall, in warm torchlight colors.

![Dungeon](preview.png)

## What you see

Left to right: a **sidebar** (268px, 44–480) and the **work area**. The background everywhere is
`backgrounds/stone2.png` (cover), a dark stone wall that shows between the pieces.

Theme `dungeon`: chrome `#120d0a`, canvas `#0e0a08`, surface `#1f1812`, border `#4a3828`, muted
`#a8957a`, dim `#6b5d4d`, accent (torchlight orange) `#ff9f1c` on `#1a1410`; status colors working
`#ff9f1c`, blocked `#e03c2c`, done `#50c878`, idle `#6b6358`. UI font Jersey 10: at least 16px in the sheet, panels and toasts;
the sidebar, tabs and pane headers scale with the Label size option instead.

**Sidebar**, top to bottom:

1. **Top** (46px): the title bar area.
2. **Treasury** (94px). Header row: "Treasury" and, right-aligned, what the open sessions have cost as
   colored D&D coins at real exchange rates with 1 gp = $1 (`10 pp 7 gp 9 sp 8 cp`; pp `#e5e4e2`, gp
   `#ffd700`, sp `#c0c0c8`, cp `#d2804a`). Under it the party's **Supplies**: *Torches*, five torch
   icons for the 5-hour usage limit (20% each), and *Rations*, seven ration icons for the weekly limit
   (one per day), each with its countdown on the right ("short rest in 2h 8m", "long rest in 5d 17h").
3. **Realms** (weight 1, min 90): the spaces as a map, grouped by git, not folders. Region = machine,
   Town = a repo's main checkout, Dungeon = a worktree under its town, Bounty = a PR-review worktree,
   Infirmary = a bounty a Cleric (reviewer) is in, Camp = a space outside any repo. Each row has a realm
   icon, a color or letter mark, and the sprites of the sessions whose terminal is there.
4. **Party** (weight 1, min 90): the agents grouped under **quests** (a ticket key such as `ABC-123`
   found in the branch, session title or tab name), PR reviews as bounties, the rest in the **Tavern**.
   A quest's title is the quest hook's answer (`quests.js askQuests`: `~/.config/herdr-app/quest <id>`,
   first stdout line, asked every 10 min per id from a 60 s sidebar timer, shared as `dungeon.quests`),
   else the branch's words after its key; never the session's label. Examples in `quests/` (jira, github).
   Each row: the character's sprite in its class color, "Name the Race Class", and a cast bar. Helper
   agents nest under their leader as **followers** with a full-color follower icon and a word from the leader's
   class (a Wizard's apprentice, a Cleric's acolyte, a Warlock's imp). A follower rolls its leader's class (party.js settle gets `parents`). A follower wearing a hero of its
   own keeps the follower icon and shows that hero's name in its class color, plus its realm when that isn't its leader's.
   Clicking a paneless follower opens a dialog (half width, 80% tall): the `dungeon-peek` bar (40px)
   over its terminal, with Keep as tab (`terminal.keep` in the leader's space) and Keep in `<realm>` /
   Own realm (the move: park, then `herdr.space` labels for the space whose folder is its cwd, or a new one).
   Right-click a follower: Go to / Peek, Keep as tab, Keep in `<realm>` / Own realm, Dismiss (`hc kill`,
   `hc wait`, `hc rm`; a second click confirms), then the person's own rows
   (`dungeon.local.json`, see Watch out). `dungeon-tabs` labels every agent's
   terminal `dungeon.hero=<hero name>` and `dungeon.look=<cls>|<race>|<name>|<seed>` on its scan. Labels live
   in the core, so a Herdr window on another computer sees them: for a session on another machine (address
   `machine/t7`) it wears the `dungeon.look` hero and never rewrites it (it labels one only while it has none),
   and reads that session's XP file there (`readTextFile(path, {on})`, `hc exec --on <machine> pgrep`).
5. **Footer** (32px).

**Work area**: a **tab row** (72px) of inventory-card tabs, one per tab, with the session's sprite; a
"+" button for a new tab. Below it, 8px margins around the **pane** (`dungeon-pane` headers on each
terminal) and a **side panel** (368px, 280–1400) that stacks three views: the **character sheet**
(default), **Files** and **Changes**. Files and Changes fold the sidebar and take its width (list left, file or
diff right); going back to the sheet restores both sizes.

**The character sheet**: a 64×64 layered portrait (race body, class outfit, rolled extras: capes, pets,
wings, scars, beards, hats, a second item), "Name the Race Class", Level and an XP bar (context window
use; each compaction is a level), GOLD in coins, DAMAGE (lines added/removed), LOOT (staged, modified,
untracked files in its checkout) and SPELLBOOK (skills cast and subagents summoned, the last cast first, with counts and how long ago; a skill is gold when the person asked for its last cast, by typing it or naming it in their last message, and purple when the agent cast it by itself; a subagent still out glows; hovering lists what each cast was for), then its quest, branch and folder.

## How it behaves

- **Characters are heroes on a roster.** A new session rolls one at random (class, race, name, and a
  seed for the portrait's extras) and wears it; the roster lives in shared state as `dungeon.heroes`
  (`roster` by id, `worn` by terminal address with the terminal's `created_ms`, so a reused address
  never inherits a hero). Heroes outlive their sessions. Until `dungeon-tabs` has handed a session its
  hero, it shows a spinning d20 (`dice/d20.svg`, at least 2 s) with
  names flicking past, never a stand-in. dungeon-tabs `tend` scans as soon as a session with no hero shows up; shared
  `dungeon.rolling` holds when each roll began (0: its terminal couldn't be read, so it falls back to a roll from its address).
- **Become…**: right-clicking a party row opens a popup (360×320) with *Roll a new hero*, then, below a
  divider, every hero no session is wearing, then, below another, every hero other sessions wear, marked
  *trade · `<their space>`*. All by name, each with its class icon in its class color. Choosing a free one
  makes that session wear it and its old hero stays on the roster, free; choosing a worn one swaps the two
  sessions' heroes. Below those, *Bond `<hero>` to `--agent <name>`* for each file in `~/.claude/agents/`
  (or *Unbond* once bonded). 13 classes × 11 races, 24 names per race.
- **Bonds** (`dungeon.heroes.bonds`, agent → hero): a session started as `claude --agent <name>` (from its
  command line, or the status line's export for a wrapped Claude) wears that agent's bonded hero. Several
  can at once, numbered by start (*Morg*, *Morg II*). A bonded session's Become… only names its role, and
  bonded heroes aren't offered to trade. A session can ask for a bond itself by labelling its terminal
  `dungeon.bond=<agent>`: the next scan bonds the hero it wears and clears the label. The `/recruit` skill
  (`skills/recruit/SKILL.md`, a Claude Code skill, not a mod) does that after writing the agent file. Built in: `house` → *House the Human Cleric of Knowledge*
  (the Cleric is never rolled).
- **Agent status** shows on the party row's cast bar: *working* charges in orange, *done* is full green,
  *blocked* (needs you) pulses red and floats the row to the top, *idle* is grey. A session waiting only
  on a background task reads *on watch*.
- **Clicks**: a realm row shows that space; a party row shows that agent; right-click a realm row for its
  menu (Rename, Open/Remove worktree, Color, Close). If an agent `cd`s into a worktree that has no space,
  a *visiting* row appears under its town; clicking it goes to the agent. A worktree row whose sessions
  have their tab in another space offers *Move … here* (visiting row: a new space there) or *Bring … here*
  (a space: a new tab in it). The move parks the terminal (`terminal.park`) and relabels it
  (`herdr.space`/`herdr.tab`), so it keeps running.
- **Names**: a session's `/rename` or `--name` (the transcript's last `custom-title` record, not Claude's
  automatic `ai-title`) renames its tab once per name.
- **Supplies** burn down: a torch at half or more is lit, below half it's a low flame, at zero a
  charred stick; rations go full, half-eaten, empty. Only a row on its last item speaks up, in red:
  *guttering* / *down to hardtack*, then *torches out* / *rations gone*. Hover shows the exact percent.
  With the sidebar folded to a rail, the Treasury is one icon and a count per supply.
- **Toasts** are game events led by the hero's name, with its quest (else its space) below: a finished session *returns from the quest*, a permission prompt *calls
  for aid*, and a simple yes/no prompt gets **Yes** / **No** buttons that answer it in place.
- **New sessions open their character sheet** in the side panel.
- Layout options (Settings > Look): pane gaps, sidebar button (fold to rail / hide), space marks (color /
  letter), helpers (shown / folded), **Sidebar** (separate / combined) and **Label size** (100–160%),
  which scales the sidebar's text. Sidebar swaps which blocks show: `spaces` + `agents` (Separate), or one
  `realms` block (part `realms`, `realms.js`), the default. Combined uses the realm list's rows with two hooks:
  `arrange` keeps the space order and names worktree rows by their members' quest (dragging a realm row
  runs `space.move`; in Combined, worktree rows neither drag nor take drops, and follow their realm); `compose` puts each row's leaders (and their followers) under it. A space outside any repo shows
  the tavern icon; leaders no row holds go in a Tavern group at the end. `checks/realms-check.mjs`.
  Combined's heading has a filter button (`filter.svg`) opening the `realm-view` popup (menus.js). Fold-alls go out as shared `realms.do` `{action, n}` (`open` / `realms` / `quests` / `followers`; the sidebar ignores one older than itself); the filter is shared `realms.filter` `{states, age}`, matched on a leader's status with its followers counted and its `since`. Filtered-out sessions still follow the shown ones in `setAgentOrder`.

## Built from

- `layouts/dungeon.json`: root row with `theme: "dungeon"`, `ui_font: "Jersey 10"`, the stone
  background, `titlebar: "none"` and `toast: "dungeon-toast"`. `sidebar` column of `dungeon-side` blocks
  with `props.part` = `top`, `treasury`, `realms`, `spaces`, `agents`, `foot`; `work` column with the
  `dungeon-tabs` block, then `dungeon-pane` as `main` and the `panel-body` stack of `dungeon-sheet`,
  `dungeon-files`, `dungeon-changes` (each `props.bare: true`).
- `themes/dungeon.json`, `backgrounds/stone2.png`, `mods/dungeon-side/fonts/Jersey10-Regular.ttf` (OFL).
- `mods/dungeon-side/party.js` holds the rolls (classes, races, names, followers, coins) and is copied
  into dungeon-pane, -sheet, -tabs and -toast because mods can't share files; `dungeon-side/move.js`
  is copied into dungeon-peek the same way (checks/party-sync.sh checks both). Sprites and portrait
  layers are plain SVG rects (`svg`/`g`/`rect` only) in each mod's folders.
- Data: the sheet, gold and supplies read `shared("dungeon.xp")`, which `dungeon-tabs` fills from files
  the **Claude Code status line** (`statusline/statusline-command.sh`) writes to
  `~/.config/herdr-app/data/dungeon-tabs/xp/` on every reply (a fixed path: it doesn't follow
  `HERDR_APP_HOME`): context use, cost, lines, the 5-hour and weekly
  `rate_limits`, and the skills/subagents counted from the transcript.
- Herdr API: `agents()`, `terminals()` (with `parent`, for followers), `spaces()`, `panes()`,
  `layoutOptions()`, `openOverlay`, `run` (`space.close`, `tab.new`, `agent.focus` …).
- Programs: `git` (reads toplevel, branch, status, diff, ahead/behind; the Changes panel's Commit button
  runs `git add -A` and `git commit`) and `hc` (`read`, `keys` to answer a toast's Yes/No, `get`, `label`
  to pin, to move a session and to clear a `dungeon.bond` request, `machine ls` / `add` / `rm` from the Realms menu, `exec pgrep`), and the person's optional quest hook
  (the only path to the network: whatever their hook calls).

## Watch out

- **Copy more than `layouts/` and `mods/`.** The look also needs `themes/dungeon.json` (to `themes/`)
  and `backgrounds/stone2.png` (to `backgrounds/`), and the sheet needs the status line:
  `statusline/statusline-command.sh` copied to `~/.claude/dungeon-statusline.sh`. The optional `/recruit`
  skill goes to `~/.claude/skills/recruit/`. The repo's `install.sh` does all of it.
- **The status line is part of the theme.** Without it in Claude Code's `settings.json`
  (`"statusLine": {"type": "command", "command": "bash ~/.claude/dungeon-statusline.sh"}`) the sheet and
  gold stay empty and the supplies always read full. It needs `jq`. On Windows it runs in Git Bash; name that
  `bash.exe` by its full path, as a bare `bash` can be WSL's (`install.sh` does).
  When Herdr on Windows runs its terminals in WSL, the mods stay on Windows but the status line runs, and writes its
  data, in the WSL home: `dungeon-tabs` reads it from there when `settings().wsl` is set.
- Herdr's live reload doesn't follow symlinks: copy files into place, or reload with `app.restart`.
- A person's own menu rows come from `~/.config/herdr-app/dungeon.local.json` (gitignored; the format is at the
  top of `mods/dungeon-side/local.js`). It can also name the mod "+" opens. Without it the menus show only
  Herdr's own worktree items and "+" opens `new-menu`. `checks/local-check.mjs`.
- Claude Code passes the status line only the 5-hour and weekly limits; the diamond icons in
  `mods/dungeon-side/supplies/` wait for a per-model weekly limit.
- Gold adds up the open sessions only; closing a session drops its cost from the Treasury.
- At large label sizes the Treasury's 94px gets tight; the supply labels are kept to one line so it fits.

## Done when

- `herdr-app check` passes for all eight `dungeon-*` mods and `herdr-app status` shows no errors with the
  `dungeon` layout selected.
- The window shows the stone wall, Jersey 10 text and the dungeon colors without touching settings.
- A new Claude Code session gets a party row with a sprite and "Name the Race Class", the same one after
  `app.restart`, and its sheet opens beside it.
- After one reply, the sheet shows Level/XP and gold, the Treasury shows coins, and Torches/Rations show
  the account's usage with countdowns.
- An agent waiting on a permission prompt pulses red at the top of the Party and raises a *calls for aid*
  toast; a yes/no prompt's **Yes** answers it.
- `bash checks/all.sh` passes.
