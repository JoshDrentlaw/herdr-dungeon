# herdr-dungeon

A D&D / roguelike theme for Herdr, for people who run a lot of coding agents at once. Every agent session
becomes a party member with a class, race, name and portrait. Your repos become a map of towns and dungeons,
tickets become quests, usage limits become torches and rations, and the skills and subagents a session uses fill its
spellbook. The point isn't just the costume. "Thorgrim the Dwarf Fighter" is far easier to keep track of
than "the third Claude tab", and the game words make the state of a dozen sessions readable at a glance.

![The whole party: 11 races × 13 classes](docs/party.png)

## Features

### A party that rolls itself

Each new session rolls a **hero** at random: a **class**, a **race** and a **name**, behind a tumbling d20. Heroes are kept on a
roster, so a session keeps its character through moves, restarts and `cd`, and a hero outlives the
session that rolled it. Right-click a party member and choose from **Become…** to have that session put on
any hero on the roster (or roll a new one). A free hero is simply put on, and the old one goes back on the
roster; a hero another session wears is traded, so the two sessions swap. There are
13 classes and 11 races (143 dressed sprites) and 24 names per race, all unique, so names stay a reliable
handle ("I had that conversation with Thorgrim").

**Bonds turn a hero into a role.** Like a session and want more of it? Run **`/recruit infra guy`** in it: the
session writes itself up as a Claude Code agent (`~/.claude/agents/morg.md`, shown to you first) and bonds
the hero it wears to it. (Or write the agent yourself and pick **Bond Morg to --agent morg** from Become….) From then on every
`claude --agent morg` session wears Morg, several at once if you like (*Morg*, *Morg II*…), and roles
aren't offered to other sessions to trade. One bond is built in: **Dr. House** review sessions
(`claude --agent house`) are always *House the Human Cleric*, the one class rolls never make.

### The character sheet

Select a session and its sheet opens beside it:

- **A hi-res portrait.** It's built in layers on a 64×64 grid: race body, class outfit, and random extras
  rolled per character (capes, pets, wings, scars, beards, hats, a second item in hand).
- **Level and XP.** XP is how full the session's context window is. Each compaction is a level gained.
- **Gold** is what the session has cost, counted out in D&D coins at their real exchange rates
  (1 gp = $1, so $63.69 is 6 pp 3 gp 6 sp 9 cp). **Damage** is lines added and removed.
- **Loot** is the uncommitted work in its checkout (staged, modified, untracked).
- **A name.** The sheet and the tab take the session's `/rename` name.
- **Spellbook:** every skill the session cast (`/orient ×3 · 40m`: three times, last 40 minutes ago), gold when you asked for the last one and purple when the agent cast it by itself, and every
  subagent it summoned, the latest first. A subagent that's still out glows. Hover one for what each cast was for.
- **Quest:** the ticket or PR it's working on, with its title.

<p>
  <img src="docs/sheet.png" width="360" alt="A character sheet">
  <img src="docs/portraits.png" width="760" alt="Ten rolled portraits">
</p>

### Realms: your repos as a map

The sidebar draws your workspaces as a map, built from git rather than folder layout, so it works however
your projects are arranged:

- **Region:** a machine (this computer, or a remote one).
- **Town:** a repo's main checkout.
- **Dungeon:** a worktree, nested under its town. **Bounty:** a PR-review worktree, one whose folder
  name contains "review" (`app-review-482`).
- **Infirmary:** a bounty where House is treating the patient (the PR).
- **Camp:** a space outside any repo (a Tavern in the Combined sidebar).

Each session's sprite appears where its terminal actually *is*. If an agent `cd`s into a worktree that has no
space of its own, it shows up as a visiting dungeon row under its town, and clicking the row takes you to
it. Right-click a worktree for its menu, including tearing it down. When a session is drawn on a worktree but
its tab lives in another space, the menu offers **Move … here** (a visiting row: the session gets its own
space there) or **Bring … here** (a worktree with a space: it joins as a new tab). The session keeps running,
history and hero included, and its old tab closes.

### Quests and the party roster

Sessions are grouped by **quest**: a ticket key found in the branch, the session's title, or its tab. PR
reviews are bounties, and sessions with no ticket gather in the **Tavern**. Each row shows a cast bar: it
charges while the agent works, is full when it's done, and pulses red when it needs you. A session that's
only waiting on a background task shows as *on watch* instead of working. The most urgent session floats
to the top.

A quest's line says what the ticket is about, never the session's name (that's under its character): the
words in its branch after the key (`feature/ABC-12-fix-login` → *fix login*), or the real title from a
**quest hook**. That's an executable `~/.config/herdr-app/quest` that gets the quest's id (`ABC-12` or
`PR 34`) in a session's folder and prints a title. It's asked at most every 10 minutes per quest. Link
an example from `quests/`: `jira` (ticket summaries) or `github` (PR titles via `gh`). For another
tracker, write a few lines of your own. The theme itself never talks to a tracker.

Run `quests/jira ABC-12` once by hand and it walks you through setup. Keep the token safe: make a
**scoped** token that can only read tickets (`read:jira-work`) and keep it in the **OS keyring**
(`secret-tool` on Linux, Keychain on macOS), not in a file. Coding agents run as you and can read any
file you can, and a classic token can do everything your account can. The script hands the token to
curl on stdin, so it never shows in `ps`.

**Sidebar: Combined** (the default; Separate is in Settings > Look) merges Realms and the Party into one tree. Each realm lists the
sessions in its main checkout, then its worktrees, each named by its quest, with their sessions under
them. Followers stay under their leader and say which realm they work in; a worktree only followers work in gets no row of its own. Realms stay in the order you
put them: drag a realm row up or down (its worktrees come along), and a space outside any repo is a Tavern. Every level folds: a machine, a realm (its
worktrees and sessions), a worktree (its sessions) and a leader (its followers). A folded row shows how
many sessions it hides, in the color of the one that most needs you. The **+** on This computer asks for
the new space's folder.

The filter button beside the heading's **+** folds every level at once (Open all, Fold all realms,
quests or followers) and filters the tree: show only sessions in some states (Needs you, Done, Working,
On watch, Idle) and/or in that state for under 10 minutes, 30m+, 2h+ or 1d+. Only realms and worktrees
that still hold a match stay. A line under the heading says what's filtered; its × clears it.

### Followers and summons

Agents can start helper agents. A helper that runs in its own terminal is a **follower**: it nests under its
leader, wearing its own sprite and the name its leader's class gives it. A Cleric's helpers are
**acolytes**, a Wizard's are **apprentices**, a Warlock's are **imps**. Quick built-in subagents that come
and go are **summons**, and they show up in the spellbook instead.

A follower that is a full session of its own wears its own hero, rolled in its leader's class (a
Rogue's helpers are Rogues; race and name still roll): its row shows that hero's name, in its
class color, and the realm it works in. Click a follower without a pane to peek at it. The peek's **Keep as tab** puts
it beside its leader, and **Keep in `<realm>`** (or **Own realm**) puts it in the space for its own folder.
Either way it stays under its leader in the party. Right-click a follower to go to or peek at it, keep it,
or dismiss it (a second click confirms). Each session's terminal carries its hero's name as the `dungeon.hero`
label, so an agent can tell which helper is "Ellywick" (`hc get <t>`). The whole hero rides along as
`dungeon.look`, so a Herdr window on another computer connected to that machine shows the same hero, and
its character sheet reads the session's status line from that machine. Change a hero (Become…) from the
window on the machine the session runs on; the other window follows.

![Realms and followers](docs/legend.png)

### Files and Changes: a wide side panel

**Files** and **Changes** need more room than the character sheet, so opening one folds the sidebar and gives its
width to the panel. Your terminal keeps its size. **Sheet** puts everything back.

- **Files** has the tree beside an editor with syntax highlighting. Ctrl+S (or **Save**) saves. A file an agent
  changes updates as you watch; if you have unsaved edits it warns you instead, and never saves over the agent's
  version. Unsaved edits survive switching files and realms, but not restarting Herdr. Files on another machine,
  over 400 KB, or with mixed line endings are read-only.
- **Changes** has the changed files beside the diff. Its **Commit** button commits everything it lists.

### The Temple: reviews your Head Cleric runs

If a script or daemon of yours runs PR reviews, the Temple shows how they're going: what's **At the Altar**
(being reviewed), what **Calls for You**, what's **Awaiting Omens** (queued, or holding a verdict for others), what
rests in the **Sanctuary** (reviewed, still watched) and the **Blessed & Departed**. Click a PR for its chart: every
visit, the verdict and the full report. The healer is the hero bonded to your review agent, so `/recruit` your own.

The four rooms are one ward, with each PR a patient in bed. A room lights up when someone is in it, the altar's candles
flare during a review, a patient who needs you waves, and an approved one wears a halo. Hover a bed for its title.

A PR with news since you last clicked it lights up: an orange name tag on its bed, or an orange square in the list of the departed. If your hook supports it, you can also follow a review
**Live**, or **Take over** its session: the automation leaves that PR alone while you talk to your healer yourself.
**Hand back** on the character sheet closes the session and lets the automation go on. The one in the Temple only
works once you've closed the session, so you can't end one by accident.

The **Temple** button beside Sheet, with a `!` while there's a PR you haven't clicked yet and a red count of the cases that need you, appears once there's a **temple hook**: an executable
`~/.config/herdr-app/temple` that prints the cases as JSON. The format is at the top of
`mods/dungeon-temple/temple.js`. The theme never talks to your git host itself. Restart Herdr after adding the hook.

### Supplies

Usage limits are shared by every session, so they're party gear in the **Treasury**, not character stats.
The 5-hour limit is a pack of five **torches** (a D&D torch burns for an hour), relit at the *short rest*.
The weekly limit is seven days of **rations**, restocked at the *long rest*. They burn and get eaten down
as you use them, with the countdown beside them, and a row only speaks up when it runs low: *guttering*,
*down to hardtack*.

### Game-event toasts

When a session finishes, its hero *returns from the quest* ("Fitch returns from the quest", with the ticket below).
When it hits a permission prompt, its hero *calls for aid*, and for a simple yes/no request the toast carries **Yes** and **No** buttons, so you can answer
without switching tabs.

## Add your own menu items

Put a `dungeon.local.json` in `~/.config/herdr-app` to add rows to the sidebar's right-click menus. Git ignores
it, so each computer can have its own. This one adds a deploy to every repo, and swaps Herdr's **Remove
worktree** for your own script on folders like `~/code/shop-12`:

```json
{
  "menus": {
    "realm": [
      { "label": "Deploy", "run": ["make", "deploy"] }
    ],
    "worktree": [
      { "label": "Tear down {1}", "icon": "x", "replaces": "Remove worktree",
        "folder": "~/code/shop-(\\d+)", "run": ["~/bin/teardown", "{1}"], "then": "close-space" }
    ]
  }
}
```

- **Menus:** `realm` (anything in a git repo, worktrees included), `worktree` (linked worktrees only) and
  `follower`.
- **What a row does:** `run` starts a command in a new tab, which closes itself if the command succeeds.
  `dialog` opens one of your own mods instead.
- **`folder`** is a regex. The row shows only where it matches, and its groups fill `{1}`, `{2}` and so on.
- **`"newMenu": "my-menu"`**, at the top level, makes the tab bar's **+** open your own mod.

Menu edits apply the next time you open a menu; `newMenu` needs a restart. A mistake in the file shows as a toast,
and the other rows keep working. Every option is listed at the top of `mods/dungeon-side/local.js`.

## Install

```sh
git clone https://github.com/JoshDrentlaw/herdr-dungeon ~/dev/herdr-dungeon
~/dev/herdr-dungeon/install.sh
```

`install.sh` symlinks the mods, layout, theme, background, status line and the `/recruit` skill into place (moving anything
already there to `~/.local/share/herdr-dungeon/backup-<date>/`), and adds the status line to Claude Code's
`settings.json` unless you already have a different one. Then pick the `dungeon` layout in Herdr: it brings
its theme and its font, [Jersey 10](https://fonts.google.com/specimen/Jersey+10) (SIL Open Font License,
bundled in `mods/dungeon-side/fonts/`).

The sheet's XP, gold, damage, loot and spellbook, and the Treasury's supplies, come from the included
Claude Code status line (`statusline/statusline-command.sh`, linked as `~/.claude/dungeon-statusline.sh`),
which needs `jq`.

**On Windows**, install [Git for Windows](https://gitforwindows.org) and jq (`winget install Git.Git jqlang.jq`),
then run the two commands above in **Git Bash**. `install.sh` copies the files instead of linking them, so run it again
after each `git pull`; a copy that differs is moved to the backup folder first.

**On Windows with WSL** (Settings → Machines → This computer), run the two commands in **WSL**, with `jq` installed there.
The app itself still runs on Windows, so `install.sh` copies its files to the Windows `~/.config/herdr-app`, and links the
status line and `/recruit` in WSL. Run it again after each `git pull`.

**To use both,** run `install.sh` once on each side. They share the app's files, and each side has its own status line and
data, so you can switch between them in Settings. Keep both clones on the same version: the last one to install wins.

`RECIPE.md` describes the whole layout for an agent to rebuild it from scratch, the way Herdr's gallery
installs layouts.

## What's here

| Path | What |
|---|---|
| `mods/dungeon-side` | Left sidebar: Treasury (coins and supplies), Realms, Party roster with its quests. Holds the master `party.js`. |
| `mods/dungeon-sheet` | Character sheet: portrait, stats, loot, spellbook. |
| `mods/dungeon-tabs`, `-pane`, `-toast`, `-changes`, `-files` | Tab cards, pane headers, game-event toasts, and the side panels. |
| `mods/dungeon-temple` | The Temple: the review board, fed by your temple hook. |
| `mods/dungeon-peek` | The peek over a follower's terminal: Keep as tab, Keep in `<realm>`, Own realm. |
| `layouts/dungeon.json`, `themes/dungeon.json`, `backgrounds/` | The layout, colors and stone wall. |
| `statusline/statusline-command.sh` | Claude Code status line. Writes the XP, gold, supplies and spellbook data the mods read. |
| `checks/` | `bash checks/all.sh` runs them all. |
| `docs/` | README images. |

## Editing

Herdr reloads a mod live when its files change, but it doesn't follow symlinks, so a symlinked install
only picks up edits after a restart. To hack on the theme, make Herdr's config folder the clone instead:

```sh
cd ~/.config/herdr-app
git init -b main && git remote add origin https://github.com/JoshDrentlaw/herdr-dungeon
git fetch origin && git reset origin/main   # keeps your other config files; .gitignore tracks only the theme
git checkout -- .                           # writes the theme's files
./install.sh                                # links just the status line and /recruit
```

`party.js` (classes, races, names, followers, coins) is copied into five mods because Herdr mods can't
share files. Edit `mods/dungeon-side/party.js`, copy it to the other four, and run `checks/party-sync.sh`.
`herdr-app check ~/.config/herdr-app/mods/<mod>` test-loads a mod in a hidden window, which catches load
and render errors; it doesn't reload the running app.
