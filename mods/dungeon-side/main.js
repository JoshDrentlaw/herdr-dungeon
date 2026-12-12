import { View, div, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { agents, checking, keys, layout, openOverlay, props, run, shared, spaces, theme, updates, window } from "herdr";
import { AgentList } from "./agents.js";
import { SidebarMenu, formatShortcut, icon } from "./menus.js";
import { SpaceList } from "./spaces.js";
import { coins, coinText } from "./party.js";
import { L, SIDEBAR, DEFAULT_SIDEBAR_WIDTH, expanded, findNode, sidebarMode, rememberWidth, toggleSidebar } from "./sidebar.js";

export default class SheetSide extends View {
  init(_props, cx) {
    const options = props();
    if (options?.menu) { this.menu = new SidebarMenu(options, cx); return; }
    this.part = options?.part ?? "spaces";
    const persist = !checking();
    if (this.part === "spaces") {
      this.spaces = new SpaceList(cx, persist);
      this.scroll = ScrollHandle.new();
    } else if (this.part === "agents") {
      this.agents = new AgentList(cx, persist);
    }
  }

  button(t, id, glyph, label, action) {
    return h_flex().id(id).size(26).flex_none().items_center().justify_center().rounded(7)
      .text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().tooltip(label)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(icon(glyph, 15));
  }

  search(t, mac, width) {
    const hint = formatShortcut(keys().find(k => k.section === "global" && k.action === "app.palette")?.keys, mac);
    return h_flex().id("sheet-search").h(28).flex_1().min_w(0).items_center().px(9).gap(8).rounded(7)
      .bg(t.hover).text_color(t.dim).hover(s => s.bg(t.selected).text_color(t.foreground)).cursor_pointer()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => run("app.palette"))
      .child(image("frame/welcome/herdr.png").size(16).rounded(4).flex_none())
      .child(div().flex_1().min_w(0).truncate().text_size(L() *12.5).child("Search or run"))
      .when(Boolean(hint) && width >= 210, el => el.child(div().flex_none().text_size(L() *11).child(hint)));
  }

  top(t, narrow, mac, width) {
    const label = narrow ? "Expand sidebar" : sidebarMode() === "hide" ? "Hide sidebar" : "Fold sidebar";
    const toggle = this.button(t, "sheet-sidebar-toggle", "sidebar", label,
      toggleSidebar);
    const hasLights = mac && !window()?.fullscreen;
    if (narrow) {
      // The bottom expand button stays clear of the native title bar at any zoom.
      const rail = h_flex().size_full().justify_center();
      return hasLights && window()?.titlebar === "none" ? rail : rail.pt(11).items_center().child(toggle);
    }

    // The window buttons take this row's left side, so the search field sits under them.
    // pt(11): the row's middle meets the tab labels' (46 - 35/2), one line across the top.
    if (hasLights) return h_flex().size_full().pt(11).pr(8).items_center().justify_end().child(toggle);
    return h_flex().size_full().pt(11).pl(10).pr(8).gap(3).items_center().child(this.search(t, mac, width)).child(toggle);
  }

  // Guild Hall: the Treasury. Spell slots = what's left of the account's 5-hour limit, long rest = when it
  // resets, gold = what the open sessions have spent. From the status line export dungeon-tabs shares
  // as "dungeon.xp"; each session's copy is as old as its last reply, so the newest window wins.
  // 5e rests map onto the usage limits: spell slots come back on a short rest (the 5-hour window), hit dice
  // on a long rest (the weekly one). Each reads the newest window across the sessions that hasn't reset yet.
  treasury(t, narrow) {
    const files = Object.values(shared("dungeon.xp") ?? {});
    const left = (used, reset) => {
      const now = files.filter(f => Number.isFinite(f?.[used])).sort((a, b) => (b[reset] ?? 0) - (a[reset] ?? 0) || b[used] - a[used])[0];
      const fresh = now && (!now[reset] || now[reset] * 1000 > Date.now());
      return { pct: fresh ? Math.max(0, 100 - now[used]) : 100, at: fresh ? now[reset] : null };
    };
    const until = sec => {
      const m = Math.max(0, Math.round((sec * 1000 - Date.now()) / 60000));
      return m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 1440)}d ${Math.floor(m / 60) % 24}h`;
    };
    const gold = files.reduce((sum, f) => sum + (Number(f?.cost) || 0), 0);
    const rests = [
      { id: "slots", name: "Spell slots", rest: "Short rest", limit: "5-hour", color: t.ansi13, ...left("slots", "rest") },
      { id: "dice", name: "Hit dice", rest: "Long rest", limit: "weekly", color: t.ansi9, ...left("dice", "longRest") },
    ];
    const tip = r => `${r.name}: ${Math.round(r.pct)}% of the ${r.limit} limit left${r.at ? ` · ${r.rest.toLowerCase()} in ${until(r.at)}` : ""}`;
    const pips = (r, size) => [0, 1, 2, 3, 4].map(k => div().size(size).flex_none().border(1).border_color(r.color).when(r.pct > k * 20, el => el.bg(r.color)));
    if (narrow) return v_flex().id("treasury").size_full().items_center().justify_center().gap(6)
      .children(rests.map(r => v_flex().id(`treasury-${r.id}`).gap(2).items_center().tooltip(`${tip(r)} · ${coinText(gold)} spent`).children(pips(r, 7))));
    return v_flex().id("treasury").size_full().px(16).justify_center().gap(5).border_b(1).border_color(t.border).text_size(L() * 11.5)
      .child(h_flex().items_center().text_color(t.dim).font_medium().child("Treasury").child(div().flex_1())
        .child(h_flex().gap(4).tooltip(`Spent by the open sessions ($${gold.toFixed(2)}; 1 gp = $1)`)
          .children(coins(gold).map(c => div().text_color(c.color).child(`${c.n} ${c.unit}`)))))
      .children(rests.map(r => h_flex().id(`treasury-${r.id}`).gap(3).items_center().tooltip(tip(r)).children(pips(r, 10))
        .child(div().flex_1())
        .child(div().text_color(t.dim).child(r.at ? `${r.rest.toLowerCase()} in ${until(r.at)}` : r.rest.toLowerCase()))));
  }

  // "Party 12": the window has no status row to count them, and the heading says how many need you
  // (quests, not status, group the list).
  agentsTitle(t) {
    const list = agents();
    const needs = list.filter(a => a.status === "blocked").length;
    return h_flex().gap(6).items_center().child("Party")
      .when(list.length > 0, el => el.child(div().text_color(t.dim).opacity(0.8).child(String(list.length))))
      .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`${needs} ${needs === 1 ? "needs" : "need"} you`)));
  }

  heading(t, title) {
    return h_flex().h(30).flex_none().px(8).items_center().justify_between()
      .text_size(L() *11.5).font_medium().text_color(t.dim).child(title);
  }

  footer(t, narrow) {
    const machine = spaces().find(s => s.active)?.machine ?? null;
    const label = machine ?? "This computer";
    const openMachines = () => openOverlay({ mod: "dungeon-side", kind: "popup", width: 220, height: 320,
      props: { menu: "machines" } });
    const { app, mode } = updates();
    const settings = this.button(t, "sheet-settings", "settings", "Settings", () => run("app.settings"))
      .relative().when(Boolean(app.ready || (app.available && !(mode === "auto" && app.downloading))), el => el.child(div().absolute().top(3).right(3).size(5).rounded_full().bg(t.accent)));
    if (narrow) return h_flex().size_full().items_center().justify_center()
      .child(this.button(t, "sheet-machines", machine ? "server" : "monitor", label, openMachines).w(22))
      .child(settings.w(22));

    // A hairline like the one over Agents: a long list ends here instead of running into the footer.
    return h_flex().size_full().px(8).items_center().justify_between().border_t(1).border_color(t.border)
      .child(h_flex().id("sheet-machines").h(28).min_w(0).px(8).gap(9).items_center().rounded(7)
        .text_size(L() *12.5).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().on_click(openMachines)
        .child(icon(machine ? "server" : "monitor", 15))
        .child(div().min_w(0).truncate().child(label)).child(icon("chevron-down", 13)))
      .child(settings);
  }

  revealSpace() {
    if (this.spaces.activeAt >= 0) this.scroll.scroll_to_item(this.spaces.activeAt);
  }

  cancelSpaceDrag(cx) {
    if (this.spaces.pressed === null) return;
    this.spaces.pressed = this.spaces.over = null;
    cx.notify();
  }

  spaceList(t, narrow, mac, width) {
    const searchRow = mac && !narrow && !window()?.fullscreen;
    const allSpaces = spaces();
    const spaceRows = this.spaces.rows(t, narrow, allSpaces);
    const active = allSpaces.find(s => s.active)?.id;
    if (active !== this.revealed || this.spaces.activeAt !== this.revealedAt || this.narrow !== narrow) {
      this.revealed = active;
      this.revealedAt = this.spaces.activeAt;
      this.narrow = narrow;
      this.revealSpace();
    }
    return v_flex().size_full().min_h(0).text_size(L() *13)
      .on_window_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") this.cancelSpaceDrag(cx);
      })
      .when(searchRow, el => el.child(h_flex().flex_none().px(8).child(this.search(t, mac, width))))
      .child(this.heading(t, narrow ? "" : "Realms").mt(1).mx(narrow ? 0 : 8)
        .when(narrow, el => el.justify_center().px(0))
        .child(this.button(t, "sheet-new-space", "plus", "New space", () => run("space.new"))))
      .child(v_flex().id("sheet-spaces").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").track_scroll(this.scroll)
        .on_size_change((_size, cx) => {
          if (this.spaces.activeAt < 0) return;
          this.revealSpace();
          cx.notify();
        })
        .on_mouse_up("left", (_e, cx) => this.cancelSpaceDrag(cx))
        .children(spaceRows));
  }

  agentList(t, narrow) {
    return v_flex().size_full().min_h(0).text_size(L() *13)
      .when(!narrow, el => el.child(this.heading(t, this.agentsTitle(t)).mx(8).mt(6)))
      .when(!narrow && agents().length === 0, el => el.child(div().px(16).text_size(L() *12).line_height("18px").text_color(t.dim)
        .tooltip("Older versions and agents inside tmux may not report it.")
        .child("Agents show up here once they report their status.")))
      .child(v_flex().id("sheet-agents").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").children(this.agents.rows(t, narrow)))
      .when(narrow, el => el.child(h_flex().h(28).flex_none().items_center().justify_center()
        .child(div().id("sheet-agents-expand").text_color(t.dim).hover(s => s.text_color(t.foreground)).tooltip("Expand sidebar")
          .on_click(toggleSidebar).child("»"))));
  }

  render() {
    const t = theme();
    if (this.menu) return this.menu.render(t);
    const root = layout();
    const node = findNode(root, SIDEBAR.id);
    const width = node?.size?.px ?? DEFAULT_SIDEBAR_WIDTH;
    const narrow = !expanded(width);
    if (this.part === "top") rememberWidth(root, node);
    switch (this.part) {
      case "top": return this.top(t, narrow, window()?.platform === "macos", width);
      case "foot": return this.footer(t, narrow);
      case "treasury": return this.treasury(t, narrow);
      case "agents": return this.agents ? this.agentList(t, narrow) : div().size_full();
      default: return this.spaces ? this.spaceList(t, narrow, window()?.platform === "macos", width) : div().size_full();
    }
  }
}
