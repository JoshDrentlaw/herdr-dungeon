---
name: recruit
description: Turn this session into a reusable role. Writes a Claude Code agent file (~/.claude/agents/<name>.md) from what this session has learned, then bonds the hero it wears in herdr-dungeon to that agent, so every `claude --agent <name>` session is that character. TRIGGER when the user says "/recruit", "recruit this session", "make this my X guy", or "keep this one as <role>".
argument-hint: "[role, e.g. infra guy] [agent name]"
---

# /recruit

The user liked this session and wants more of it: the same character, the same know-how, on demand.
A Claude Code agent file is the reusable part (`claude --agent <name>` starts a session as it). In
herdr-dungeon, a *bond* gives that agent a face: every session started as it wears this session's hero
(several at once are numbered, *Morg*, *Morg II*…).

## 1. Who am I

Inside Herdr (`$HC_TERMINAL_ID` is set), find the hero this session wears. Run it as its own command:

```bash
jq -r --arg t "$HC_TERMINAL_ID" '."dungeon.heroes" as $h | $h.roster[$h.worn[$t].id] | "\(.name) the \(.race) \(.cls)"' "${HERDR_APP_HOME:-$HOME/.config/herdr-app}/shared.json"
```

The agent name defaults to the hero's name in lowercase (`morg`), unless the user gave one. Names are
`[a-z0-9-]+`. If `~/.claude/agents/<name>.md` already exists, stop and ask: update it, or pick another name.
Outside Herdr, or with no hero, skip the hero parts and ask for a name.

## 2. Draft the agent file

Write it from **this conversation**: what was actually learned or verified here, not general knowledge.
The role comes from the user's words ("infra guy"); if they gave none, ask in one line.

```markdown
---
name: <name>
description: <Hero>, the user's <role>. <One sentence on what they handle>. Started directly with `claude --agent <name>`; not for delegating small lookups.
memory: user
---

You are <Hero> the <race> <class>, the user's <role>.

## What you look after
<the systems, repos, folders and services this session worked on, with paths>

## What you know
<facts this session established: how things are wired, commands that work, where config lives>

## How the user likes it
<preferences and corrections the user gave in this conversation>

## Watch out
<pitfalls this session hit, and what fixed them>
```

Rules:
- Keep it under ~80 lines. Facts with paths and commands beat adjectives.
- Leave out `tools:` and `model:` so the role keeps every tool and the user's default model, unless the
  user asks otherwise.
- `memory: user` gives the role its own memory folder (`~/.claude/agent-memory/<name>/`) to keep lessons
  across sessions. Mention that once.
- No secrets, tokens, passwords or production credentials, and no task state that only mattered today
  ("currently fixing X").
- The description is also what other sessions see when they might hand this agent a task, so keep it
  specific to the role.

Show the user the full draft and wait for their OK before writing. It's their config.

## 3. Write it

Write `~/.claude/agents/<name>.md` with the Write tool (it may ask for permission; that's expected).

## 4. Bond the hero (Herdr only)

Run this as the WHOLE Bash command (no pipes, no `&&`), or Herdr's `hc` fails inside the sandbox:

```bash
hc label "$HC_TERMINAL_ID" dungeon.bond=<name>
```

The theme's next scan (within about 10 seconds) bonds the hero this session wears to `<name>` and clears
the label. Check it took:

```bash
jq -r '."dungeon.heroes".bonds' "${HERDR_APP_HOME:-$HOME/.config/herdr-app}/shared.json"
```

## 5. Tell the user

In two or three lines: the file written, the bond, and how to call the role up again:
`claude --agent <name>` (the next one is *`<Hero> II`* while this session is still open). This session
keeps its hero. Unbonding is in the party row's right-click Become… menu.
