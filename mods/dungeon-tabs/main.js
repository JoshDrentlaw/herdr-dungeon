import { View, div, svg, image, PathBuilder, Background } from "gpui-kit";
import { Button, h_flex, v_flex, ScrollHandle } from "gpui-base";
import { agents, terminals, home, appHome, hc, exec, readTextFile, spaces, panes, checking, run, openOverlay, closeOverlay, props, theme, window, shared, setShared, layout, settings } from "herdr";
import { CLASS_COLORS, bond, classOf, nameOf, crabOf, settle, lookLabel, heroFromLook, remote, rolling, rolls, reel, ROLL_MS, DIE } from "./party.js";
import { WIDE, needsYou, newCases, recentCases, wideWidth } from "./panel.js";
import { L, SIDEBAR, DEFAULT_SIDEBAR_WIDTH, expanded, findNode, railWidth, sidebarMode, sidebarWidthKey, resizeSidebar, rememberWidth, toggleSidebar, hideSidebar, showSidebar } from "./sidebar.js";

// "+" opens Herdr's new-menu, or the mod dungeon.local.json names as "newMenu" (dungeon-side/local.js has the
// file's format). Read once: Herdr reloads it with this mod or on a restart.
let newMenu = "new-menu";
readTextFile(`${appHome()}/dungeon.local.json`).then(t => { const mod = JSON.parse(t ?? "{}")?.newMenu; if (mod && typeof mod === "string") newMenu = mod; }).catch(() => {});


// Same as the agents mod: drops a status glyph, keeps a leading bracket or quote.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();
const TAB_HEIGHT = 62;
const CARD_TEXT = 200;
const STATUS_WORD = { working: "Working", watching: "On watch", blocked: "Needs you", done: "Done", idle: "Resting" };
// Same as dungeon-side: Claude Code says "working" while it only waits on a monitor.
const WAITING = /still running/i;
// Same as dungeon-pane: home becomes ~.
const folder = cwd => { if (!cwd) return ""; const h = home(); return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd; };
const age = ms => { const m = Math.floor(ms / 60000); return m < 1 ? "<1m" : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`; };

// Dungeon: the agent a session was started as (`claude --agent house`), from its command line or, for a
// wrapped Claude, the status line's export. A bonded agent's sessions wear its hero (party.js settle).
const AGENT = /--agent[= ]([A-Za-z0-9_-]+)/;
const SLAB = "#120d0acc";

// A tab Herdr named (unnamed, or after its program) follows its agent's live
// title, as the agents list does; a name the person gave stays.
function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? "Terminal";
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

// Black or white text, whichever reads better on a program's background.
function inkOn(hex) {
  const lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(hex.slice(i, i + 2), 16)));
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (light + 0.05) / 0.05 >= 1.05 / (light + 0.05) ? "#000000" : "#ffffff";
}

function mix(background, foreground, weight) {
  return "#" + [1, 3, 5].map(i => {
    const base = parseInt(background.slice(i, i + 2), 16);
    const ink = parseInt(foreground.slice(i, i + 2), 16);
    return Math.round(base + (ink - base) * weight).toString(16).padStart(2, "0");
  }).join("");
}

function shownPanel(panel, body) {
  return panel && !panel.hidden ? body?.active ?? null : null;
}

function savedPanels() {
  try {
    const panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
    if (panels && typeof panels === "object" && !Array.isArray(panels)) return panels;
  } catch {}
  return {};
}

export default class Tabs extends View {
  init(_props, cx) {
    // Opened as the popup listing tabs scrolled out of view.
    if (props()?.hidden) {
      this.menu = { ids: props().hidden, at: 0, focus: cx.focus_handle(), scroll: ScrollHandle.new() };
      this.menu.focus.focus();
      return;
    }
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    this.swipe = { acc: 0, steps: 0, at: 0, last: 0 };
    this.shown = [];
    this.widths = new Map();
    this.edges = { left: [], right: [] };
    // Dungeon: the cards' clocks.
    cx.timer.every(30000, cx => { if (window()?.visible) cx.notify(); });
    // Dungeon: XP and level. The status line (~/.claude/statusline-command.sh) writes
    // data/dungeon-tabs/xp/<claude pid>.json = {pct, compactions}; hc get gives each agent's pid.
    this.xp = {};
    cx.spawn(async cx => this.scout(cx));
    cx.timer.every(10000, cx => { if (window()?.visible) cx.spawn(async cx => this.scout(cx)); });
    // Dungeon: the Temple button shows only with a temple hook (dungeon-temple/temple.js) in place.
    cx.spawn(async cx => { this.temple = await readTextFile(`${appHome()}/temple`).then(s => s !== null, () => true); await this.countNeeds(); cx.notify(); });
    cx.timer.every(20000, cx => { if (this.temple && window()?.visible) cx.spawn(async () => this.countNeeds()); });
    // Dungeon: open the character sheet when the app starts. Space switches still restore each space's own choice.
    if (!checking()) cx.timer.after(0, cx => this.showPanel("charsheet", cx));
  }

  // How many cases need you, and which are new, for the Temple button. The Temple sets the count too while it's open.
  async countNeeds() {
    if (!this.temple || checking()) return;
    const r = await exec(`${appHome()}/temple`, [], { timeout: 20000 }).catch(() => null);
    const n = r?.code === 0 ? needsYou(r.stdout) : null;
    if (n !== null && n !== shared("temple.needs")) setShared("temple.needs", n);
    const recent = r?.code === 0 ? recentCases(r.stdout, shared("temple.seen")?.base ?? Infinity) : null;
    if (recent && recent.join() !== (shared("temple.recent") ?? []).join()) setShared("temple.recent", recent);
  }

  // ponytail: one hc get + file read per agent every 10s (plus a pgrep for wrapped agents); old pid files are never cleaned (27 bytes each).
  async scout(cx) {
    const xp = {}, agentOf = {};
    // Heroes (see party.js settle): each agent's terminal's created_ms, which tells a reused address from its old owner.
    const borns = {};
    // /recruit asks for a bond by labelling its own terminal dungeon.bond=<agent>: the hero that session
    // wears is bonded to that agent, then the label is cleared.
    const asks = {};
    // Each agent's terminal carries its hero's name as dungeon.hero, so agents can tell who is who:
    // `hc get <t>` shows it (a leader asked to dismiss "Ellywick" finds the right helper).
    // The whole hero rides along as dungeon.look, so a Herdr window on another computer shows the same one.
    const labelled = {}, looks = {}, scanned = {};
    for (const a of agents()) {
      let fg = null, born = null;
      try { const t = JSON.parse((await hc(["get", a.address, "--json"]))?.stdout ?? ""); fg = t.foreground; born = t.created_ms; labelled[a.address] = [t.labels?.["dungeon.hero"] ?? "", t.labels?.["dungeon.look"] ?? ""]; const l = heroFromLook(t.labels?.["dungeon.look"]); if (l) looks[a.address] = l; if (/^[A-Za-z0-9_-]+$/.test(t.labels?.["dungeon.bond"] ?? "")) asks[a.address] = t.labels["dungeon.bond"]; } catch {}
      scanned[a.address] = born != null;
      if (!fg?.pid) continue;
      // A session on another machine: its status line wrote the file there, under that machine's home.
      const on = remote(a.address) ? a.address.split("/")[0] : null;
      // With Herdr on Windows running its terminals in WSL, appHome() is on Windows but the status line writes in WSL's home.
      const dir = on ? await this.remoteXpDir(on) : `${settings()?.wsl ? `${home()}/.config/herdr-app` : appHome()}/data/dungeon-tabs/xp`;
      const read = async pid => { try { return dir ? JSON.parse(await readTextFile(`${dir}/${pid}.json`, on ? { on } : undefined) ?? "null") : null; } catch { return null; } };
      let file = await read(fg.pid), started = null;
      // A wrapper script (worktree review) starts Claude as its child, so the foreground is the script.
      if (!file) {
        const kids = (await hc(["exec", ...(on ? ["--on", on] : []), "pgrep", "-P", String(fg.pid)]).catch(() => null))?.stdout?.split(/\s+/).filter(Boolean) ?? [];
        for (const kid of kids) if ((file = await read(kid))) break;
        // Its status line hasn't written yet: the child's command line says which agent it is, before a hero rolls.
        if (!file && kids.length) started = (await hc(["exec", ...(on ? ["--on", on] : []), "ps", "-o", "args=", "-p", kids.join(",")]).catch(() => null))?.stdout;
      }
      if (file) xp[a.address] = file;
      const agent = AGENT.exec((fg.argv ?? []).join(" "))?.[1] || file?.agent || AGENT.exec(started ?? "")?.[1];
      if (agent) agentOf[a.address] = agent;
      if (born != null) borns[a.address] = born;
    }
    const saved = shared("dungeon.heroes");
    let heroes = settle(saved, new Set(terminals().filter(t => t.state === "live").map(t => t.address)), borns, agentOf,
      Object.fromEntries(terminals().filter(t => t.parent).map(t => [t.address, t.parent])), Date.now(), looks);
    for (const [address, agent] of Object.entries(asks)) if (heroes.worn[address]) heroes = bond(heroes, heroes.worn[address].id, agent);
    // Rolls first: a hero must not show before its die has landed.
    const was = shared("dungeon.rolling") ?? {}, now = rolls(was, saved, heroes, scanned, Object.fromEntries(this.seen ?? []), looks);
    if (!checking() && JSON.stringify(now) !== JSON.stringify(was)) setShared("dungeon.rolling", now);
    if (!checking() && JSON.stringify(heroes) !== JSON.stringify(saved)) setShared("dungeon.heroes", heroes);
    if (!checking()) for (const address of Object.keys(asks)) hc(["label", address, "dungeon.bond="]).catch(() => {});
    // This window writes the labels of its own machine's sessions, and of another machine's only while they have
    // no hero yet (that machine's window may be closed): it never overwrites another window's hero.
    if (!checking()) for (const [address, [name, look]] of Object.entries(labelled)) {
      if (remote(address) && looks[address]) continue;
      const id = heroes.worn[address]?.id, hero = heroes.roster[id];
      const want = [hero ? nameOf(address) : "", hero ? lookLabel(hero) : ""];
      if (want[0] !== name || want[1] !== look) hc(["label", address, `dungeon.hero=${want[0]}`, `dungeon.look=${want[1]}`]).catch(() => {});
    }
    // The Sheet panel (dungeon-sheet) reads the same data.
    if (JSON.stringify(xp) !== JSON.stringify(this.xp)) { this.xp = xp; cx.notify(); if (!checking()) setShared("dungeon.xp", xp); }
    // A session's /rename names its tab (and so the sheet's heading), once per name per tab: a rename by hand
    // stays until the session is renamed again, and a session moved to a new tab brings its name along.
    const named = shared("dungeon.named") ?? {}, tabOf = new Map(panes().map(p => [p.pane, p.tab]));
    let renamed = false;
    for (const a of agents()) {
      const name = xp[a.address]?.name, tab = tabOf.get(a.pane);
      if (!name || !tab || named[a.address] === `${tab}:${name}`) continue;
      named[a.address] = `${tab}:${name}`;
      renamed = true;
      if (!checking()) run("tab.rename", { id: tab, name });
    }
    if (renamed && !checking()) setShared("dungeon.named", named);
  }

  // A session with no hero yet: scan now instead of on the next tick, so its die lands within seconds. And
  // once a die has been up long enough, clear it, which redraws every mod showing it.
  tend(cx) {
    if (checking()) return;
    const heroes = shared("dungeon.heroes"), list = agents(), live = new Set(list.map(a => a.address));
    this.seen ??= new Map();
    for (const address of this.seen.keys()) if (!live.has(address)) this.seen.delete(address);
    const fresh = heroes ? list.filter(a => !heroes.worn?.[a.address] && !this.seen.has(a.address)) : [];
    for (const a of fresh) this.seen.set(a.address, Date.now());
    if (fresh.length) cx.timer.after(0, cx => cx.spawn(async cx => this.scout(cx)));
    const up = Object.values(shared("dungeon.rolling") ?? {}).filter(Boolean);
    if (up.length && !this.landing) this.landing = cx.timer.after(Math.max(50, Math.min(...up) + ROLL_MS - Date.now() + 20), cx => {
      this.landing = null;
      setShared("dungeon.rolling", Object.fromEntries(Object.entries(shared("dungeon.rolling") ?? {}).filter(([, at]) => !at || Date.now() - at < ROLL_MS)));
      cx.notify();
    });
  }

  // Where another machine's status line writes its XP files (statusline-command.sh: $HOME/.config/herdr-app), asked once per machine.
  async remoteXpDir(on) {
    this.homes ??= {};
    if (!(on in this.homes)) {
      const r = await exec("sh", ["-c", 'printf %s "$HOME/.config/herdr-app"'], { on, timeout: 10000 }).catch(() => null);
      if (!r?.stdout) return null;
      this.homes[on] = `${r.stdout}/data/dungeon-tabs/xp`;
    }
    return this.homes[on];
  }

  // The scroll position only settles after layout: look once things have moved.
  measure(cx) {
    if (!this.shown.length || this.measuring) return;
    this.measuring = cx.timer.after(30, cx => {
      this.measuring = null;
      // Size observers schedule a fresh measurement when the strip gets space.
      const next = this.hidden(), key = e => `${e.left}|${e.right}`;
      if (key(next) !== key(this.edges)) { this.edges = next; cx.notify(); }
    });
  }

  // Tabs at least partly scrolled out of view on each side, nearest first.
  hidden() {
    const off = this.scroll.offset().x, view = this.scroll.viewport_size().width;
    const left = [], right = [];
    if (view <= 0) return { left, right };
    let x = 0;
    for (const { id } of this.shown) {
      const w = this.widths.get(id);
      if (w === undefined) return this.edges;
      if (x < off - 1) left.unshift(id);
      else if (x + w > off + view + 1) right.push(id);
      x += w;
    }
    return { left, right };
  }

  savePanel(space, value) {
    const panels = savedPanels();
    if (checking() || panels[space] === value) return;
    localStorage.setItem("panels", JSON.stringify({ ...panels, [space]: value }));
  }

  showPanel(value, cx) {
    const pending = { want: value };
    this.pending = pending;
    // The commands and a reset can both land before the next paint.
    cx.timer.after(1000, cx => {
      if (this.pending !== pending) return;
      this.pending = null;
      cx.notify();
    });
    this.fitPanel(WIDE.includes(value));
    if (value) {
      run("layout.select", { stack: "panel-body", child: value });
      run("layout.show", { id: "panel" });
    } else {
      run("layout.hide", { id: "panel" });
    }
  }

  // Files and Changes borrow the sidebar's width (panel.js); the sheet gives it back. Shared "panel.before" keeps
  // the sizes to go back to, so a restart in between still finds them.
  fitPanel(wide) {
    const root = layout(), panel = findNode(root, "panel"), sidebar = findNode(root, SIDEBAR.id);
    const before = shared("panel.before") ?? null;
    if (checking() || !panel || wide === Boolean(before)) return;
    const now = sidebar?.size?.px ?? DEFAULT_SIDEBAR_WIDTH, open = Boolean(sidebar) && !sidebar.hidden && expanded(now);
    const size = panel.size?.px ?? 368, hide = sidebarMode() === "hide";
    if (wide) {
      const shown = sidebar && !sidebar.hidden ? now : 0;
      if (open) setShared(sidebarWidthKey(), now);
      setShared("panel.before", { panel: size, sidebar: open ? now : null });
      if (open) { if (hide) hideSidebar(); else resizeSidebar(railWidth()); }
      run("layout.resize", { id: "panel", px: wideWidth({ panel: size, sidebar: shown, folded: open ? (hide ? 0 : railWidth()) : shown,
        row: (this.rowWidth ?? 1400) / settings().zoom }) });
    } else {
      setShared("panel.before", null);
      run("layout.resize", { id: "panel", px: before.panel });
      // A sidebar you opened again meanwhile keeps the width you gave it.
      if (before.sidebar && !open) { resizeSidebar(before.sidebar); if (sidebar?.hidden) showSidebar(); }
    }
  }

  choosePanel(space, value, cx) {
    if (space) this.savePanel(space.id, value);
    this.showPanel(value, cx);
  }

  syncSidebar(sidebar) {
    const previous = this.sidebarMode;
    const mode = this.sidebarMode = sidebarMode();
    if (!sidebar) return;

    const width = sidebar.size?.px ?? DEFAULT_SIDEBAR_WIDTH;
    // Only on a switch from rail, or while hidden: a visible sidebar being dragged narrow is the user's.
    if (mode === "hide" && !expanded(width) && (previous === "rail" || sidebar.hidden)) {
      if (previous === "rail" && !sidebar.hidden) hideSidebar();
      const remembered = shared(sidebarWidthKey());
      resizeSidebar(expanded(remembered) ? remembered : DEFAULT_SIDEBAR_WIDTH);
    } else if (mode === "rail" && previous === "hide" && sidebar.hidden) {
      if (expanded(width)) setShared(sidebarWidthKey(), width);
      resizeSidebar(railWidth());
      showSidebar();
    }
  }

  // One tab per wheel notch. A touchpad or smooth-scrolling mouse sends many
  // small events per gesture: a short swipe or one smoothed notch (about
  // 25 px) switches one tab, a longer swipe keeps going a tab per 60 px, at
  // most one every 100 ms so each shows.
  wheel(e) {
    if (e.delta_lines) {
      if (e.delta_lines.y) run(e.delta_lines.y > 0 ? "tab.prev" : "tab.next");
      return;
    }
    const s = this.swipe, now = Date.now();
    // Phases often arrive only as moves (a macOS touchpad included): a pause
    // or a turn starts a new gesture.
    if (e.touch_phase === "started" || now - s.at > 250 || e.delta.y * s.acc < 0) Object.assign(s, { acc: 0, steps: 0 });
    s.at = now;
    s.acc += e.delta.y;
    const need = s.steps ? 60 : 20;
    if (Math.abs(s.acc) < need || now - s.last < 100) return;
    s.acc -= Math.sign(s.acc) * need;
    s.steps++;
    s.last = now;
    run(e.delta.y > 0 ? "tab.prev" : "tab.next");
  }

  // The first space follows the saved layout clicks. Only a space switch
  // restores a panel from the tab row's own store.
  syncPanel(space, panel, body, enabled, cx) {
    if (!space || !panel) return;
    const now = shownPanel(panel, body);
    const stored = savedPanels()[space.id];
    if (space.id !== this.space) {
      const switching = this.space !== undefined;
      this.space = space.id;
      this.pending = null;
      // Dungeon: a space you've never picked a panel in (a new session's space) opens the sheet;
      // one where you closed it (stored null) stays closed.
      const want = stored === undefined ? "charsheet" : enabled.includes(stored) ? stored : null;
      if (switching && want !== now) {
        this.showPanel(want, cx);
        return;
      }
    }
    if (this.pending && this.pending.want !== now) return;
    this.pending = null;
    // Keep choices for panels available in a different composition.
    if (now !== null || typeof stored !== "string" || enabled.includes(stored)) {
      this.savePanel(space.id, now);
    }
  }

  renderMenu(t) {
    const close = () => closeOverlay(props().overlay);
    const allPanes = panes();
    const tabs = (spaces().find(s => s.active)?.tabs ?? []).filter(tab => this.menu.ids.includes(tab.id));
    const pick = tab => { close(); run("tab.select", { id: tab.id }); };
    return v_flex().id("hidden-tabs").track_focus(this.menu.focus).w_full().min_h(0).p(5).bg(t.popover).text_size(L() *12.8)
      .when(tabs.length > 9, el => el.h(300).overflow_y_scrollbar().mode("hover").track_scroll(this.menu.scroll))
      .on_key_down((e, cx) => {
        if (e.key === "escape") close();
        else if ((e.key === "up" || e.key === "down") && tabs.length) {
          this.menu.at = (this.menu.at + (e.key === "down" ? 1 : tabs.length - 1)) % tabs.length;
          if (tabs.length > 9) this.menu.scroll.scroll_to_item(this.menu.at);
        }
        else if (e.key === "enter") { if (tabs[this.menu.at]) pick(tabs[this.menu.at]); }
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(tabs.map((tab, i) => {
        const lead = allPanes.find(p => p.tab === tab.id && p.program?.agent) ?? allPanes.find(p => p.tab === tab.id);
        const program = lead?.program;
        return h_flex().id(`hidden-tab-${tab.id}`).h(31).px(8).gap(9).rounded(7).items_center().flex_none()
          .text_color(t.foreground).when(i === this.menu.at, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).cursor_pointer()
          .on_click(() => pick(tab))
          .child(div().size(14).flex_none().when(Boolean(program?.icon), el => el.child(program.tint ? svg(program.icon).size(14).text_color(t.muted) : image(program.icon).size(14))))
          .child(div().flex_1().min_w(0).truncate().child(label(tab, lead)))
          .when(tab.status === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
          .when(tab.status === "blocked" || tab.status === "done", el => el.child(div().size(6).rounded(3).flex_none().bg(t[tab.status])));
      }));
  }

  render(cx) {
    const t = theme();
    if (this.menu) return this.renderMenu(t);
    this.tend(cx);
    const space = spaces().find(p => p.active);
    const shown = space?.tabs ?? [];
    const active = shown.findIndex(tab => tab.active);
    const selected = shown[active]?.id;
    const allPanes = panes();
    const root = layout(), sidebar = findNode(root, SIDEBAR.id), w = window();
    rememberWidth(root, sidebar);
    this.syncSidebar(sidebar);
    // With the sidebar gone the sheet would touch the window's edge: give it the same margin as on the right.
    const leftMargin = findNode(root, "sheet-left-margin");
    if (leftMargin && Boolean(leftMargin.hidden) === Boolean(sidebar?.hidden))
      run(sidebar?.hidden ? "layout.show" : "layout.hide", { id: "sheet-left-margin" });
    // Old saved rails and a dragged-narrow sidebar can be smaller than the window buttons.
    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(0, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 0;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    // Dungeon: the Sheet panel is always offered, ahead of whatever the saved composition lists.
    const enabled = [...new Set(["charsheet", ...(shared("workspace.panels") ?? ["files", "changes"])])];
    const windows = w?.platform === "windows";
    const rowWidth = (this.rowWidth ?? Infinity) / settings().zoom;
    const captions = w?.buttons ? 3 * (windows ? 28 : 22) + 2 * 8 + 16 : 0;
    const restore = sidebar?.hidden ? 28 : 0;
    const compact = rowWidth - Math.max(11, lightsPadding) - 12 - captions - restore - 28 < 90;
    const left = Math.max(compact ? 4 : 11, lightsPadding);
    const right = compact ? 4 : 12;
    const captionWidth = w?.buttons && compact ? 3 * 20 + 2 * 4 : captions;
    const tabRoom = rowWidth - left - right - restore - captionWidth - 28;
    const needs = this.temple ? shared("temple.needs") ?? 0 : 0;
    const fresh = this.temple ? newCases(shared("temple.recent"), shared("temple.seen")) : [];
    const badges = (needs ? 26 : 0) + (fresh.length ? 14 : 0);
    // Keep room for the active tab before giving any of it to the panels.
    const panelWidths = (enabled.includes("charsheet") ? 70 : 0) + (enabled.includes("files") ? 64 : 0) + (enabled.includes("changes") ? 86 : 0) + (this.temple ? 82 : 0) + badges;
    const iconWidths = enabled.filter(panel => panel === "charsheet" || panel === "files" || panel === "changes").length * 32 + (this.temple ? 32 : 0) + badges;
    const panelLabels = tabRoom >= 110 + panelWidths;
    const panelIcons = panelLabels || tabRoom >= 110 + iconWidths;
    const tabWidth = tabRoom - (panelLabels ? panelWidths : panelIcons ? iconWidths : 0);
    const narrowTab = tabWidth < 145;

    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, icon, label, action, round = false, size = round ? 22 : 28) => div().id(id).size(size).flex_none().flex().items_center().justify_center()
      .when(round, el => el.bg(t.raised)).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .accessibility_label(label).tooltip(label).on_mouse_down("left", stop).on_click(action).child(icon);
    // A full-screen program that paints its own background (black, say) fills the sheet under the
    // active tab: the tab takes that color too, so it still reads as part of the sheet.
    const onSheet = allPanes.filter(p => p.tab === selected);
    const sheetColor = (onSheet.find(p => p.zoomed) ?? (onSheet.length === 1 ? onSheet[0] : null))?.program_background ?? null;
    const sheetInk = sheetColor && inkOn(sheetColor);
    const closeInk = sheetColor && mix(sheetColor, sheetInk, 0.78);
    const reports = new Map(terminals().map(k => [k.address, k.report?.msg]));
    const item = (c, i) => {
      const lead = allPanes.find(p => p.tab === c.id && p.program?.agent) ?? allPanes.find(p => p.tab === c.id);
      const program = lead?.program;
      const name = label(c, lead);
      const programSheet = c.active && sheetColor;
      const ink = c.active ? sheetInk ?? t.foreground : t.muted;
      const squeeze = c.active && narrowTab;
      const agent = lead && agents().find(a => a.pane === lead.pane);
      const dice = agent && rolling(agent.address);
      const cls = agent && classOf(agent.address);
      // Dungeon: an inventory card. A framed item slot holds the portrait; the frame takes the
      // status color the way a game colors item rarity. Then name, class · status, time, XP bar.
      let status = agent?.status ?? c.status ?? "idle";
      if (status === "working" && WAITING.test(reports.get(agent?.address) ?? "")) status = "watching";
      const tone = status === "watching" ? t.ansi6 : t[status] ?? t.border;
      const frame = status === "idle" ? t.border : tone;
      const small = L() * 10, big = L() * 12.5;
      const portrait = dice ? svg(DIE).size(32).text_color(t.accent).spin(700)
        : cls ? image(crabOf(agent.address)).size(40)
        : program?.icon ? (program.tint ? svg(program.icon).size(24).text_color(ink) : image(program.icon).size(24)) : null;
      // XP = context used; level = compactions + 1, shown before the class name.
      const xp = agent && this.xp?.[agent.address];
      const pct = Math.max(0, Math.min(100, Number(xp?.pct) || 0));
      const level = xp ? (Number(xp.compactions) || 0) + 1 : null;
      const slot = div().id(`slot-${c.id}`).relative().size(48).flex_none().flex().items_center().justify_center().border(2).border_color(frame).bg(t.canvas)
        .opacity(c.active ? 1 : 0.75)
        .when(status === "working" || status === "watching", el => el.loop("opacity", { from: 0.6, to: 1, period: status === "working" ? 1800 : 2600 }))
        .when(Boolean(portrait), el => el.child(portrait))
        .when(level !== null, el => el.tooltip(`Level ${level} · XP ${pct}% (${level - 1} compaction${level === 2 ? "" : "s"})`));
      const bar = div().w_full().h(6).p(1).border(1).border_color(t.border).bg(t.canvas)
        .when(pct > 0, el => el.child(div().h_full().w(Math.max(1, Math.round((CARD_TEXT - 4) * pct / 100))).bg(t.ansi10)));
      const facts = h_flex().gap(5).items_center().text_size(small).line_height(`${Math.round(small * 1.1)}px`)
        .when(level !== null, el => el.child(div().flex_none().text_color(t.foreground).child(`Lv ${level}`)))
        .when(dice, el => el.child(div().flex_none().w(70).truncate().text_color(t.accent).frames(reel(agent.address), 90)))
        .when(!dice, el => el.child(div().min_w(0).truncate().text_color(cls ? t[CLASS_COLORS[cls]] : t.muted)
          .child(cls ? nameOf(agent.address) : ([folder(lead?.cwd), lead?.branch].filter(Boolean).join(" · ") || program?.name || "Terminal"))))
        .when(Boolean(agent), el => el.child(div().flex_none().text_color(t.dim).child("·"))
          .child(div().flex_none().text_color(status === "idle" ? t.dim : tone).child(dice ? "Rolling…" : STATUS_WORD[status] ?? status)))
        .child(div().flex_1())
        .when(Boolean(agent?.since), el => el.child(div().flex_none().text_color(t.dim).child(`⧗ ${age(Date.now() - agent.since)}`)));
      const text = v_flex().w(CARD_TEXT).min_w(0).gap(3)
        .child(h_flex().gap(6).items_center()
          .child(div().flex_1().min_w(0).truncate().text_size(big).line_height(`${Math.round(big * 1.1)}px`).child(name))
          .when(c.active && !squeeze, el => el.child(div().id(`close-${c.id}`).flex_none().text_color(closeInk ?? t.dim).hover(s => s.text_color(ink))
            .accessibility_label("Close tab").tooltip("Close tab")
            .on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: c.id }); }).child(svg("mods/pane/close.svg").size(12)))))
        .child(facts)
        .when(Boolean(agent), el => el.child(bar));
      const tab = h_flex().id(`tab-${c.id}`).h(TAB_HEIGHT).px(6).gap(8).items_center().flex_none()
        .border_t(2).border_x(1).border_color(c.active ? t.accent : t.border)
        .when(!c.active, el => el.bg(SLAB))
        .when(c.active, el => el.bg(sheetColor ?? t.background)
          .when(Number.isFinite(tabWidth), tab => tab.max_w(Math.max(0, tabWidth - (compact ? 0 : 18))).tooltip(name)))
        .when(!programSheet, el => el.hover(s => s.bg(t.hover)))
        .text_color(ink)
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = c.id; if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from && from !== c.id && shown.some(tab => tab.id === from)) run("tab.move", { id: from, index: i + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        .child(slot)
        .child(text);
      return h_flex().id(`tab-slot-${c.id}`).relative().h(TAB_HEIGHT).items_start().flex_none().mr(4)
        // A rename or status dot on this or an earlier tab can push the active one out.
        .on_size_change((size, cx) => {
          this.widths.set(c.id, size.width / settings().zoom);
          if (i <= active) { this.scroll.scroll_to_item(active); cx.notify(); }
          this.measure(cx);
        })
        .child(tab);
    };
    this.shown = shown;
    const ids = new Set(shown.map(tab => tab.id));
    for (const id of this.widths.keys()) if (!ids.has(id)) this.widths.delete(id);
    if (!shown.length) {
      this.measuring?.cancel();
      this.measuring = null;
      this.edges = { left: [], right: [] };
    }
    const shape = `${[...ids]}|${selected}|${this.rowWidth}`;
    if (shape !== this.shape) { this.shape = shape; this.measure(cx); }
    const hiddenLeft = this.edges.left.filter(id => ids.has(id)), hiddenRight = this.edges.right.filter(id => ids.has(id));
    // How many tabs are off that side; a click lists them.
    const more = (side, hidden) => div().h(TAB_HEIGHT).self_end().flex_none().flex().items_center().when(side === "left", el => el.mr(4)).when(side === "right", el => el.ml(4).mr(6))
      .child(h_flex().id(`more-${side}`).h(22).px(7).items_center().text_size(L() *11.5).font_medium()
        .bg(t.raised).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
        .accessibility_label(`${hidden.length} more ${hidden.length === 1 ? "tab" : "tabs"}`).tooltip(`${hidden.length} more`)
        .on_mouse_down("left", stop).on_click(() => openOverlay({ mod: "dungeon-tabs", kind: "popup", width: 220,
          height: Math.min(310, hidden.length * 31 + 10), props: { hidden } }))
        .child(side === "left" ? `‹ ${hidden.length}` : `${hidden.length} ›`));
    const rect = PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
    const fade = side => div().absolute().top(0).h_full().w(36).when(side === "left", el => el.left(0)).when(side === "right", el => el.right(0))
      .child(globalThis.window.paint_path(rect, Background.linear_gradient(side === "left" ? 270 : 90, `${t.chrome}00`, t.chrome)).absolute().top(0).left(0).size_full());
    const panel = findNode(root, "panel"), body = findNode(root, "panel-body");
    this.syncPanel(space, panel, body, enabled, cx);
    const panelButton = (id, label, icon, action = null) => {
      const on = panel && !panel.hidden && body?.active === id;
      return h_flex().id(`panel-${id}`).h(28).px(9).gap(6).flex_none().items_center()
        .accessibility_label(label).when(!panelLabels, el => el.tooltip(label))
        .text_size(L() *12.5).border_b(2).border_color(on ? t.accent : "#00000000").when(on, el => el.bg(t.selected)).text_color(on ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
        .on_click((_e, cx) => action ? action() : this.choosePanel(space, on ? null : id, cx)).child(svg(icon).size(14)).when(panelLabels, el => el.child(label))
        .when(id === "temple" && needs + fresh.length > 0, el => el.tooltip([needs && `${needs} ${needs === 1 ? "review needs" : "reviews need"} you`, fresh.length && `New: ${fresh.join(", ")}`].filter(Boolean).join(" · ")))
        .when(id === "temple" && fresh.length > 0, el => el.child(div().flex_none().text_size(18).text_color(t.blocked).child("!")))
        .when(id === "temple" && needs > 0, el => el.child(div().min_w(20).h(20).px(5).flex().items_center().justify_center().bg(t.ansi1).text_color("#ffffff").text_size(16).child(String(needs))));
    };
    const windowIcon = name => svg(`mods/tabs/win-${name}.svg`).size(windows && !compact ? 16 : 14);
    const captionSize = compact ? 20 : windows ? 28 : 22;
    return h_flex().id("sheet-tab-row").relative().size_full().min_w(0).pl(left).pr(right)
      .on_size_change(({ width }, cx) => {
        if (width === this.rowWidth) return;
        this.rowWidth = width;
        cx.notify();
      })
      .on_window_mouse_move(e => { if (e.pressed_button !== "left") this.pressed = null; })
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel((e, cx) => { this.wheel(e); this.measure(cx); })
      .when(Boolean(sidebar?.hidden), el => el.child(h_flex().h(TAB_HEIGHT).self_end().flex_none().items_center()
        .child(Button.new("restore-sidebar").size(28).flex_none().flex().items_center().justify_center().rounded(6)
          .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).focus(s => s.bg(t.selected))
          .accessibility_label("Show sidebar").tooltip("Show sidebar").on_mouse_down("left", stop)
          .on_click(toggleSidebar).child(svg("mods/workspace-chrome/sidebar.svg").size(15)))))
      .when(hiddenLeft.length > 0, el => el.child(more("left", hiddenLeft)))
      .child(div().relative().flex_initial().min_w(0).h_full()
        .child(h_flex().id("tab-scroll").h_full().items_end().overflow_x_scroll().track_scroll(this.scroll)
          .on_size_change((_size, cx) => { if (active >= 0) { this.scroll.scroll_to_item(active); cx.notify(); } this.measure(cx); })
          .children(shown.map(item)))
        .when(hiddenLeft.length > 0, el => el.child(fade("left")))
        .when(hiddenRight.length > 0, el => el.child(fade("right"))))
      .when(hiddenRight.length > 0, el => el.child(more("right", hiddenRight)))
      .child(div().h(TAB_HEIGHT).self_end().flex_none().flex().items_center()
        .child(button("tab-new", svg("mods/workspace-chrome/plus.svg").size(15), "New tab", () => openOverlay({ mod: newMenu, kind: "popup", width: 250, height: 512 }))))
      .child(div().flex_1())
      .child(h_flex().h(TAB_HEIGHT).self_end().flex_none().items_center()
        .when(panelIcons && enabled.includes("charsheet"), el => el.child(panelButton("charsheet", "Sheet", "mods/dungeon-sheet/sheet.svg")))
        // Not a side panel: its rooms need the width, so it opens over the window (again: closes).
        .when(panelIcons && Boolean(this.temple), el => el.child(panelButton("temple", "Temple", "mods/dungeon-side/realms/infirmary.svg", () => run("mod.open", { name: "dungeon-temple" }))))
        .when(panelIcons && enabled.includes("files"), el => el.child(panelButton("files", "Files", "mods/files/file.svg")))
        .when(panelIcons && enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))
        .when(w?.buttons, el => el.child(h_flex().ml(compact ? 0 : 16).gap(compact ? 4 : 8).flex_none()
          .child(button("minimize", windowIcon("min"), "Minimize", () => run("window.minimize"), !windows, captionSize))
          .child(button("maximize", windowIcon(w.maximized ? "restore" : "max"), w.maximized ? "Restore" : "Maximize", () => run("window.maximize"), !windows, captionSize))
          .child(button("close-window", windowIcon("close"), "Close window", () => run("window.close"), !windows, captionSize)))));
  }
}
