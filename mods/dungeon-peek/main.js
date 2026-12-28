// The bar over a peeked follower: the dungeon's own Peek. The sidebar opens it as a dialog with this bar
// above the follower's terminal (dungeon-side/agents.js). Two ways to keep it: as a tab beside its
// leader, or in a realm of its own (the space for its folder, a new one if there's none), where the
// party still shows it under its leader.
// Props: { terminal, name, color, icon, leader, overlay }: name/color/icon as the party row draws it.

import { View, div, image, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, closeOverlay, layoutOptions, panes, props, run, spaces, terminals, theme } from "herdr";
import { moveTerminal } from "./move.js";

// Same as the other dungeon mods: Jersey 10 below MIN px is hard to read, so Geist there.
const MIN = 16;
const T = n => el => { const s = Number(layoutOptions().label_size ?? 100) / 100 * n; return s >= MIN ? el.text_size(s) : el.font_family("Geist").text_size(n); };
const WORDS = { working: "Working", blocked: "Needs you", done: "Returned", idle: "Resting" };

export default class Peek extends View {
  button(t, id, label, onClick) {
    return div().id(id).map(T(16)).px(10).py(2).rounded(6).border(1).border_color(t.border).text_color(t.muted).cursor_pointer()
      .hover(s => s.bg(t.hover).text_color(t.foreground)).on_click(onClick).child(label);
  }

  render() {
    const t = theme();
    const { terminal, name, color, icon, leader, overlay } = props() ?? {};
    const k = terminals().find(x => x.address === terminal);
    const st = agents().find(a => a.address === terminal)?.status ?? k?.status ?? null;
    const spaceOf = address => { const tab = panes().find(p => p.terminal === address)?.tab; return spaces().find(s => s.tabs.some(c => c.id === tab)); };
    const home = spaceOf(k?.parent);
    // Its own realm: the space whose folder it works in. Not offered when that is its leader's.
    const realm = spaces().find(s => !s.machine && s.folder === k?.cwd);
    const own = !terminal?.includes("/") && realm?.id !== home?.id;
    const done = () => closeOverlay(overlay);
    return h_flex().size_full().px(12).gap(10).items_center().bg(t.chrome).border_b(1).border_color(t.border)
      .when(Boolean(icon), el => el.child(icon.includes("/followers/") ? image(icon).size(16).flex_none() : svg(icon).size(16).flex_none().text_color(t[color] ?? t.foreground)))
      .child(div().map(T(18)).truncate().text_color(t[color] ?? t.foreground).child(name ?? terminal ?? ""))
      .when(Boolean(st), el => el.child(div().map(T(16)).flex_none().text_color(t[st] ?? t.dim).child(WORDS[st] ?? st)))
      .when(Boolean(leader), el => el.child(div().map(T(16)).truncate().text_color(t.dim).child(leader)))
      .child(div().flex_1())
      .when(Boolean(home), el => el.child(this.button(t, "keep", "Keep as tab", () => {
        done();
        run("space.select", { id: home.id });
        run("terminal.keep", { terminal });
      })))
      .when(own, el => el.child(this.button(t, "realm", realm ? `Keep in ${realm.name}` : "Own realm", () => {
        done();
        moveTerminal(terminal, realm?.id ?? null);
      })))
      .child(this.button(t, "close", "✕", done));
  }
}
