import { div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { appHome, closeOverlay, exec, home, keys, machines, notify, openOverlay, panes, props, readTextFile, run, setShared, shared, spaces, terminals, window } from "herdr";
import { coreMachines, DEFAULT_COLOR, PALETTE, markFill, place } from "./spaces.js";
import { L } from "./sidebar.js";
import { CLASS_COLORS, bond, nameOf, otherHeroes, rollHero, wear } from "./party.js";
import { moveTerminal } from "./move.js";
import { peekAt } from "./agents.js";
import { localItems, parseLocal, replaceRows, tabCommand } from "./local.js";
import { AGES, STATES, filterOf, filtering } from "./realms.js";

// Your own rows for these menus (local.js), read again each time one opens. Problems in the file are told once.
let told = "";
async function readLocal() {
  const config = parseLocal(await readTextFile(`${appHome()}/dungeon.local.json`), home());
  const problems = config.errors.join("\n");
  if (problems && problems !== told) notify({ title: "dungeon.local.json", body: problems, level: "error" });
  told = problems;
  return config;
}

export function formatShortcut(keys, mac) {
  const labels = mac
    ? { control: "⌃", alt: "⌥", shift: "⇧", platform: "⌘", function: "Fn" }
    : { control: "Ctrl", alt: "Alt", shift: "⇧", platform: "Super", function: "Fn" };
  const modifier = new Map([
    ["ctrl", "control"], ["alt", "alt"], ["shift", "shift"], ["fn", "function"],
    ["cmd", "platform"], ["super", "platform"], ["win", "platform"],
    ["secondary", mac ? "platform" : "control"],
  ]);
  const keyLabels = new Map([...Object.entries(labels), ["escape", "Esc"], ["pageup", "Page Up"], ["pagedown", "Page Down"]]);
  const lowerAscii = text => text.replace(/[A-Z]/g, letter => letter.toLowerCase());

  return (keys ?? "").split(/\p{White_Space}+/u).filter(Boolean).map(stroke => {
    const parts = stroke.split("-");
    const held = new Set();
    let key;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const lower = lowerAscii(part);
      const mod = modifier.get(lower);
      if (mod) {
        held.add(mod);
      } else if (i === parts.length - 1) {
        if (/^[A-Z]$/.test(part)) held.add("shift");
        key = lower;
      } else if (parts[i + 1] === "" && stroke.endsWith("-")) {
        key = "-";
        break;
      } else if (parts[i + 1].length > 1 && parts[i + 1].startsWith(">")) {
        key = part;
        i++;
      } else {
        return stroke;
      }
    }
    // A modifier-only stroke presses the first held key in GPUI's priority order.
    if (key === undefined) {
      key = ["shift", "control", "alt", "platform", "function"].find(mod => held.has(mod));
      if (key === undefined) return stroke;
      held.delete(key);
    }
    const first = [...key][0] ?? "";
    const label = keyLabels.get(key) ?? first.toUpperCase() + key.slice(first.length);
    return [...Object.keys(labels).filter(mod => held.has(mod)).map(mod => labels[mod]), label].join(mac ? "" : " ");
  }).join(", ");
}

export function icon(name, size) {
  return svg(`mods/workspace-chrome/${name}.svg`).size(size).flex_none();
}

export class SidebarMenu {
  constructor(options, cx) {
    this.options = options;
    this.at = 0;
    this.colors = false;
    this.focus = cx.focus_handle();
    this.focus.focus();
    this.local = parseLocal(null);
    if (options.menu === "space" || options.menu === "follower") cx.spawn(async cx => {
      try { this.local = await readLocal(); cx.notify(); } catch {}
    });
    if (options.menu === "become") {
      this.scroll = ScrollHandle.new();
      // The agents a hero can bond to: user-level agent files (~/.claude/agents/<name>.md).
      // ponytail: project-level .claude/agents aren't listed; add them if a bond to one is ever wanted.
      this.agentFiles = [];
      cx.spawn(async cx => {
        try {
          const r = await exec("sh", ["-c", 'ls "$HOME/.claude/agents"']);
          this.agentFiles = r.stdout.split("\n").filter(f => f.endsWith(".md")).map(f => f.slice(0, -3));
          cx.notify();
        } catch {}
      });
      return;
    }
    if (options.menu === "realm-view") { this.scroll = ScrollHandle.new(); return; }
    if (options.menu !== "space") {
      this.scroll = ScrollHandle.new();
      cx.spawn(async cx => {
        try { this.coreMachines = await coreMachines(); cx.notify(); } catch {}
      });
      return;
    }
    // A visitor dungeon row passes its own folder: its menu is that worktree's git items, without
    // Rename/Color/Close, which would act on the host space.
    const space = spaces().find(s => s.id === options.space);
    const cwd = options.folder ?? (space && place(space, panes()));
    this.cwd = cwd;
    if (!cwd) return;
    cx.spawn(async cx => {
      try {
        const on = space?.machine;
        const [top, common] = await Promise.all([
          exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel"], { cwd, on }),
          exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on }),
        ]);
        if (top.code === 0 && common.code === 0) {
          this.git = common.stdout.replace(/\n$/, "") === `${top.stdout.replace(/\n$/, "")}/.git` ? "main" : "linked";
          cx.notify();
        }
      } catch {}
    });
  }

  machines() {
    const close = () => closeOverlay(props().overlay);
    const active = spaces().find(s => s.active)?.machine ?? null;
    const next = machinesFromSpaces();
    const names = new Set([...machines(), ...(this.coreMachines ?? [])].map(m => m.name).filter(Boolean));
    for (const remote of [...names].sort()) {
      if (!next.has(remote)) next.set(remote, null);
    }
    return [
      ...[...next].map(([name, space]) => ({
        label: name ?? "This computer", icon: name ? "server" : "monitor", checked: name === active,
        action: () => {
          close();
          if (space) run("space.select", { id: space.id });
          else run("space.new", { machine: name ?? "" });
        },
      })),
      { label: "Add machine", icon: "plus", action: () => { close(); run("mod.open", { name: "machine-add" }); } },
      { label: "Manage machines", icon: "settings", action: () => { close(); run("app.settings", { section: "machines" }); } },
    ];
  }

  // Your rows for one menu and folder. space: where a dialog or a run's tab opens. tabFolder: where that tab
  // starts, for a run that removes the folder. ends: what tabCommand may close or dismiss.
  localRows(menu, folder, { space, tabFolder = () => folder, ends }) {
    return localItems(this.local, menu, folder, home()).map(item => ({ ...item, icon: item.icon ?? "terminal", go: () => {
      if (item.dialog) openOverlay({ mod: item.dialog, kind: "dialog", width: item.width ?? 440, height: item.height ?? 260, props: { ...item.props, space, folder } });
      else run("tab.new", { space, folder: tabFolder(item), name: item.tab, argv: tabCommand(item, ends) });
    } })).map(row => ({ ...row, action: () => { closeOverlay(props().overlay); row.go(); } }));
  }

  spaceItems() {
    const { space: id } = this.options;
    const command = (label, icon, name) => ({ label, icon, hint: formatShortcut(keys().find(b => b.section === "global"
      && (b.action === name || b.action === `${name}:${id}`))?.keys, window()?.platform === "macos"), action: () => {
      closeOverlay(props().overlay);
      run(name, { id });
    } });
    const worktree = (label, action) => ({ label, icon: "git-branch", action: () => {
      closeOverlay(props().overlay);
      openOverlay({ mod: "worktree", kind: "dialog",
        ...(action === "open" ? { width: 560, height: 480 } : { width: 440, height: 260 }),
        props: { space: id, action } });
    } });
    // A visitor row's menu (options.folder) has no space of its own: its id is the host's, which must stay open.
    const mine = menu => this.localRows(menu, this.cwd, { space: id, ends: { space: this.options.folder ? null : id } });
    const git = [
      ...(this.git ? [...mine("realm"), worktree("Open worktree", "open")] : []),
      ...(this.git === "linked" ? [worktree("Remove worktree", "remove"), ...mine("worktree")] : []),
    ];
    // Herdr's worktree dialog only takes a space, so it would act on the host's checkout: a visitor row
    // keeps just the items that take its folder.
    // Sessions drawn here whose pane is in another space: a visitor row's get a space of their own at this
    // worktree, a space row's join it as a new tab.
    const moves = (this.options.guests ?? []).map(a => ({ label: `${this.options.folder ? "Move" : "Bring"} ${nameOf(a)} here`,
      icon: "chevron-right", action: () => { closeOverlay(props().overlay); moveTerminal(a, this.options.folder ? null : id); } }));
    if (this.options.folder) return [...moves, ...(this.git ? mine("realm") : []), ...(this.git === "linked" ? mine("worktree") : [])];
    return replaceRows([
      ...moves,
      command("Rename", "square-pen", "space.rename"),
      ...git,
      { label: "Color", icon: "circle-check", action: () => { this.colors = !this.colors; this.colorAt = -1; } },
      { ...command("Close", "x", "space.close"), separated: true },
    ]);
  }

  // Become…: a party row's session puts on another hero: a fresh roll, a free one from the roster, or one
  // another session wears, which trades them (that session puts on this one's hero). It can also bond the
  // hero it wears to an agent, making the hero that agent's role. A session started as a bonded agent
  // wears its role and can't trade.
  become(t) {
    const close = () => closeOverlay(props().overlay), address = this.options.address;
    const put = hero => { close(); setShared("dungeon.heroes", wear(shared("dungeon.heroes"), address, hero)); };
    const heroes = shared("dungeon.heroes"), mine = heroes?.worn?.[address];
    if (!mine) return [{ label: "No hero to trade yet", icon: "x", action: close }];
    const hero = heroes.roster[mine.id], bondedTo = Object.keys(heroes.bonds ?? {}).find(a => heroes.bonds[a] === mine.id);
    if (mine.agent && heroes.bonds?.[mine.agent] === mine.id) return [{ label: `${hero.name} is the --agent ${mine.agent} role`, icon: "x", action: close }];
    const setBond = agent => { close(); setShared("dungeon.heroes", bond(shared("dungeon.heroes"), mine.id, agent)); };
    const bonds = bondedTo
      ? [{ label: `Unbond ${hero.name} from --agent ${bondedTo}`, icon: "x", separated: true, action: () => setBond(null) }]
      : this.agentFiles.filter(a => !heroes.bonds?.[a]).map((a, i) => ({ label: `Bond ${hero.name} to --agent ${a}`, icon: "pin", separated: i === 0, action: () => setBond(a) }));
    const ps = panes(), sp = spaces();
    const where = by => { const tab = ps.find(p => p.terminal === by)?.tab; return sp.find(s => s.tabs?.some(x => x.id === tab))?.name ?? by; };
    return [
      { label: "Roll a new hero", icon: "plus", action: () => {
        setShared("dungeon.rolling", { ...shared("dungeon.rolling"), [address]: Date.now() });
        put(rollHero(shared("dungeon.heroes")?.roster));
      } },
      ...otherHeroes(heroes, address).map((h, i, all) => ({
        label: `${h.name} the ${h.race} ${h.cls}`, separated: i === 0 || (h.by && !all[i - 1].by), action: () => put(h),
        hint: h.by ? `trade · ${where(h.by)}` : "",
        pic: svg(`mods/dungeon-side/classes/${h.cls.toLowerCase()}.svg`).size(14).flex_none().text_color(t[CLASS_COLORS[h.cls]] ?? t.foreground),
      })),
      ...bonds,
    ];
  }

  // A follower's menu: see it, keep it (beside its leader or in the space for its folder), or dismiss it.
  // Dismiss ends its session (hc kill, then hc rm); it asks for a second click. Your own rows come last; one
  // that dismisses it first needs a second click too, and the matched folder to itself.
  follower() {
    const close = () => closeOverlay(props().overlay);
    const { address, leader, look } = this.options;
    const k = terminals().find(x => x.address === address && x.state === "live");
    if (!k) return [{ label: `${look.name} is gone`, icon: "x", action: close }];
    const ps = panes(), sp = spaces();
    const spaceOf = a => { const tab = ps.find(p => p.terminal === a)?.tab; return tab && sp.find(s => s.tabs.some(c => c.id === tab)); };
    const mine = spaceOf(address), base = spaceOf(leader) ?? sp.find(s => s.active);
    const realm = sp.find(s => !s.machine && s.folder === k.cwd);
    const busy = root => terminals().some(x => x.address !== address && x.state === "live" && (x.cwd === root || x.cwd?.startsWith(`${root}/`)));
    const mineRows = this.localRows("follower", k.cwd, { space: base?.id, ends: { follower: address },
      tabFolder: item => item.root?.replace(/\/[^/]*$/, "") || k.cwd }).filter(r => !r.first || !r.root || !busy(r.root));
    const end = `hc kill "$0"; hc wait "$0" >/dev/null 2>&1; hc rm "$0"`;
    const confirm = (id, label, act) => this.confirming === id
      ? { label: `Click again: ${label[0].toLowerCase()}${label.slice(1)}`, icon: "x", separated: true, action: () => { close(); act(); } }
      : { label, icon: "x", separated: true, action: () => { this.confirming = id; } };
    return replaceRows([
      mine ? { label: `Go to ${look.name}`, icon: "chevron-right", action: () => { close(); run("pane.focus", { terminal: address }); } }
        : { label: `Peek at ${look.name}`, icon: "search", action: () => { close(); peekAt(address, look); } },
      ...(!mine && base ? [{ label: "Keep as tab", icon: "plus", action: () => { close(); run("space.select", { id: base.id }); run("terminal.keep", { terminal: address }); } }] : []),
      ...(realm?.id !== base?.id && (!mine || mine.id !== realm?.id) ? [{ label: realm ? `Keep in ${realm.name}` : "Own realm", icon: "folder-plus",
        action: () => { close(); moveTerminal(address, realm?.id ?? null); } }] : []),
      confirm("dismiss", `Dismiss ${look.name}`, () => exec("sh", ["-c", end, address])),
      ...mineRows.map((r, i) => r.first ? confirm(`mine-${i}`, r.label, r.go) : { ...r, separated: i === 0 }),
    ]);
  }

  // The Combined sidebar's view menu (main.js openView): fold-alls, which close it, and the filter, which
  // stays open while you pick. realms.js reads both from shared state.
  realmView(t) {
    const close = () => closeOverlay(props().overlay);
    const f = filterOf(shared("realms.filter")), counts = this.options.counts ?? {};
    const set = next => setShared("realms.filter", filtering(next) ? next : null);
    const fold = (label, glyph, action, heading) => ({ label, icon: glyph, heading,
      action: () => { close(); setShared("realms.do", { action, n: Date.now() }); } });
    const dot = s => h_flex().w(14).flex_none().justify_center()
      .child(div().size(8).rounded_full().bg(s === "watching" ? t.ansi6 : t[s] ?? t.dim));
    return [
      fold("Open all", "chevron-down", "open", "Fold"),
      fold("Fold all realms", "chevron-right", "realms"),
      fold("Fold all quests", "chevron-right", "quests"),
      fold("Fold all followers", "chevron-right", "followers"),
      ...STATES.map(([s, label], i) => ({ label, pic: dot(s), heading: i === 0 ? "Show only" : null,
        checked: f.states.includes(s), hint: String(counts[s] ?? 0),
        action: () => set({ ...f, states: f.states.includes(s) ? f.states.filter(x => x !== s) : [...f.states, s] }) })),
      { label: "", heading: "In that state for", action: () => {},
        chips: AGES.map(([a, label]) => ({ label, checked: f.age === a, action: () => set({ ...f, age: a }) })) },
      { label: "Clear filter", icon: "x", separated: true, off: !filtering(f), action: () => { if (filtering(f)) { setShared("realms.filter", null); close(); } } },
    ];
  }

  chooseColor(token) {
    const id = this.options.space;
    if (spaces().some(s => s.id === id)) setShared("space.colors", { ...(shared("space.colors") ?? {}), [id]: token });
    closeOverlay(props().overlay);
  }

  render(t) {
    const menu = this.options.menu === "space" ? this.spaceItems() : this.options.menu === "become" ? this.become(t)
      : this.options.menu === "follower" ? this.follower() : this.options.menu === "realm-view" ? this.realmView(t) : this.machines();
    const selected = shared("space.colors")?.[this.options.space] ?? DEFAULT_COLOR;
    return v_flex().id("sheet-side-menu").track_focus(this.focus).w_full().min_h(0).p(5).bg(t.popover).text_size(L() *12.8)
      .when(Boolean(this.scroll) && menu.length > 9, el => (this.options.menu === "realm-view" ? el.h_full() : el.h(300)).overflow_y_scrollbar().mode("hover").track_scroll(this.scroll))
      .on_key_down((e, cx) => {
        if (e.key === "escape") {
          if (this.colors) { this.colors = false; this.colorAt = -1; }
          else closeOverlay(props().overlay);
        } else if (e.key === "up" || e.key === "down") {
          this.colorAt = -1;
          this.at = (this.at + (e.key === "down" ? 1 : menu.length - 1)) % menu.length;
          this.scroll?.scroll_to_item(this.at);
        } else if (menu[this.at]?.chips && (e.key === "left" || e.key === "right")) {
          const chips = menu[this.at].chips, now = Math.max(0, chips.findIndex(c => c.checked));
          chips[(now + (e.key === "right" ? 1 : chips.length - 1)) % chips.length].action();
        } else if (this.colors && (e.key === "left" || e.key === "right")) {
          const count = PALETTE.length;
          this.colorAt = this.colorAt < 0 ? (e.key === "right" ? 0 : count - 1)
            : (this.colorAt + (e.key === "right" ? 1 : count - 1)) % count;
        } else if (e.key === "enter") {
          if (this.colors && this.colorAt >= 0) this.chooseColor(PALETTE[this.colorAt][0]);
          else menu[this.at]?.action();
        } else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(menu.flatMap((item, i) => {
        const color = item.label === "Color";
        const heading = item.heading && div().px(8).pt(i ? 2 : 0).pb(3).text_size(L() * 11).text_color(t.dim).child(item.heading);
        const titled = el => !heading ? el : v_flex().flex_none().when(i > 0, v => v.child(div().mx(7).my(4).h(1).bg(t.border))).child(heading).child(el);
        if (item.chips) return [titled(h_flex().id(`menu-item-${i}`).h(31).px(6).gap(3).items_center().flex_none().rounded(7)
          .when(i === this.at, el => el.bg(t.selected))
          .children(item.chips.map((c, j) => div().id(`menu-chip-${i}-${j}`).flex_1().h(22).flex().items_center().justify_center()
            .rounded(5).text_size(L() * 11.5).cursor_pointer()
            .text_color(c.checked ? t.accent_foreground : t.muted).bg(c.checked ? t.accent : t.hover)
            .hover(s => c.checked ? s : s.bg(t.selected).text_color(t.foreground))
            .on_click((_e, cx) => { this.at = i; c.action(); cx.notify(); }).child(c.label))))];
        const row = h_flex().id(`menu-item-${i}`).h(31).px(8).gap(9).rounded(7).items_center().flex_none()
          .text_color(item.off ? t.dim : t.foreground).when(i === this.at, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).cursor_pointer()
          .on_click((_e, cx) => {
            this.at = i;
            item.action();
            cx.notify();
          })
          .child(item.pic ?? icon(item.icon, 14).text_color(t.muted))
          .child(div().flex_1().truncate().child(item.label))
          .when(Boolean(item.hint), el => el.child(div().flex_none().text_size(L() *11).text_color(t.dim).child(item.hint)))
          .when(item.checked, el => el.child(icon("check", 14)))
          .when(color, el => el.child(icon(`chevron-${this.colors ? "down" : "right"}`, 11).text_color(t.dim)));
        if (heading) return [titled(row)];
        if (item.separated) return [v_flex().flex_none().child(div().mx(7).my(4).h(1).bg(t.border)).child(row)];
        if (!color || !this.colors) return [row];
        return [row, h_flex().h(33).px(6).gap(3).items_center().children(PALETTE.map(([token, name], j) =>
          h_flex().id(`swatch-${token}`).size(28).items_center().justify_center().rounded(5)
            .tooltip(name).cursor_pointer().hover(s => s.bg(t.hover))
            .when(j === this.colorAt, el => el.bg(t.selected))
            .on_click(() => this.chooseColor(token))
            .child(h_flex().size(16).items_center().justify_center().rounded(4).bg(markFill(t, token))
              .when(token === selected, el => el.child(icon("check", 11).text_color(t.chrome))))))];
      }));
  }
}

function machinesFromSpaces() {
  const result = new Map([[null, null]]);
  for (const space of spaces()) {
    const name = space.machine ?? null;
    if (!result.get(name) || space.active) result.set(name, space);
  }
  return result;
}
