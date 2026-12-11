// How notifications look. Anything can post one with notify({ title, body,
// level, icon, action }); replace this mod to restyle them all. Click to
// run its action (e.g. go to the agent) and dismiss it.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, run, theme, layoutOptions, agents, hc } from "herdr";
import { permission } from "./prompt.js";
import { CLASS_COLORS, classOf, nameOf } from "./party.js";

// Dungeon: same class roll as dungeon-side/agents.js (keep the two in sync).
const EVENT = { warning: "calls for aid", error: "calls for aid", success: "returns from the quest" };

// Dungeon: scale text by the layout's Label size. Jersey 10 gets hard to read
// below MIN px, so text that would land under it uses Geist at its original size.
const MIN = 16;
const T = n => el => { const s = Number(layoutOptions().label_size ?? 100) / 100 * n; return s >= MIN ? el.text_size(s) : el.font_family("Geist").text_size(n); };

const DOT = { error: "blocked", warning: "working", success: "done", info: "accent" };

export default class Toast extends View {
  // Dungeon: if the agent is sitting on a short Yes/No permission menu, offer the answers here.
  // Herdr fills in props after init and reuses an open toast for the agent's next prompt,
  // so render saves the props (this.p) and this re-reads the agent's screen while it's open.
  // ponytail: polls `hc read` every 1.5s while a "needs you" toast is up; fine for a short-lived toast.
  init(_props, cx) {
    cx.timer.every(1500, (cx) => {
      const p = this.p, target = p?.action?.args?.terminal;
      if (!target || p.level === "success" || this.answering) return;
      cx.spawn(async (cx) => {
        const menu = permission((await hc(["read", target]).catch(() => null))?.stdout);
        if (JSON.stringify(menu) !== JSON.stringify(this.menu)) { this.menu = menu; this.changed = false; cx.notify(); }
      });
    });
  }

  // Re-read the screen first: only press the key if the same menu is still there.
  async answer(key, cx) {
    const p = this.p ?? {}, target = p.action?.args?.terminal, shown = this.menu;
    this.answering = true; this.menu = null; cx.notify();
    const now = permission((await hc(["read", target]).catch(() => null))?.stdout);
    if (!now || now.request !== shown.request || now[key] !== shown[key]) { this.answering = false; this.changed = true; cx.notify(); return; }
    await hc(["keys", target, shown[key]]);
    closeOverlay(p.overlay);
  }

  render(cx) {
    const t = theme();
    const p = this.p = props() ?? {};
    const login = /^([a-z0-9][a-z0-9_.-]{0,31}) needs login; run hc machine login \1$/.exec(p.body ?? "");
    const command = login ? `hc machine login ${login[1]}` : null;
    // Dungeon: the agent this toast is about, if its action points at one. The space
    // name leads, so two Rogues stay tell-apart-able.
    const target = p.action?.args?.terminal;
    const agent = target ? agents().find(a => a.address === target || a.address?.endsWith(`/${target}`) || target.endsWith(`/${a.address}`)) : null;
    const cls = agent ? classOf(agent.address) : null;
    const title = agent && EVENT[p.level] ? `${agent.space_name ?? p.title} ${EVENT[p.level]}` : p.title ?? "";
    const menu = this.menu;
    const body = menu ? `$ ${menu.request}` : this.changed ? "The prompt changed. Click to go there."
      : agent && EVENT[p.level] ? [`${nameOf(agent.address)} the ${cls}`, p.body].filter(Boolean).join(" · ") : p.body;
    const button = (id, label, color, key) => div().id(id).px(10).h(26).flex().items_center().justify_center()
      .border(1).border_color(color).bg(t.raised).map(T(12)).text_color(t.foreground)
      .cursor_pointer().hover(s => s.bg(color).text_color(t.background))
      .on_click((_e, cx) => { cx.stop_propagation(); cx.spawn(async (cx) => this.answer(key, cx)); })
      .child(label);
    const text = (value) => p.fitHeight
      ? div().child(value)
      : div().truncate().child(typeof value === "string" ? value.split("\n", 1)[0] : value);
    return h_flex()
      .id("toast")
      .when(p.fitHeight, (el) => el.w_full().min_h(70).flex_none().py(12))
      .when(!p.fitHeight, (el) => el.size_full())
      .px(18)
      .gap(12)
      .items_center()
      .bg(t.popover)
      // Dungeon: a frame in the level's color, and a hard pixel edge on the left.
      .border(1).border_color(t[DOT[p.level] ?? "accent"]).border_l(4)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .when(Boolean(menu), (el) => el.tooltip([menu.kind, menu.request, menu.detail].filter(Boolean).join("\n")))
      .on_click(() => {
        if (p.action?.name) run(p.action.name, p.action.args ?? {});
        closeOverlay(p.overlay);
      })
      // Dungeon: a square pixel marker; errors and warnings pulse like the roster's "Needs you".
      .child(cls ? svg(`mods/dungeon-side/classes/${cls.toLowerCase()}.svg`).size(24).flex_none().text_color(t[CLASS_COLORS[cls]])
          .when(p.level === "error" || p.level === "warning", (el) => el.loop("opacity", { from: 0.45, to: 1, period: 1100 }))
        : p.icon ? image(p.icon).w(22).h(22).flex_none() : div().size(10).flex_none().bg(t[DOT[p.level] ?? "accent"])
        .when(p.level === "error" || p.level === "warning", (el) => el.loop("opacity", { from: 0.45, to: 1, period: 1100 })))
      .child(
        v_flex()
          .flex_1()
          .overflow_hidden()
          .child(text(login ? `${login[1]} needs a login: run` : title).font_semibold().map(T(13)).text_color(t.foreground))
          .when(!login && Boolean(body), (el) => el.child(text(body).map(T(12)).text_color(menu ? t.foreground : t.muted)))
          .when(Boolean(login), (el) => el.child(h_flex().gap(8).items_center()
            .child(div().flex_1().min_w(0).truncate().tooltip(command).map(T(12)).text_color(t.muted).child(command))
            .child(div().id("toast-login-copy").flex_none().px(6).py(3).rounded(4).bg(t.raised)
              .map(T(12)).text_color(t.foreground).cursor_pointer().hover(s => s.bg(t.hover))
              .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(command); this.copied = true; cx.notify(); })
              .child(this.copied ? "Copied" : "Copy")))),
      )
      .when(Boolean(menu), (el) => el.child(v_flex().flex_none().gap(4)
        .child(button("toast-yes", "Yes", t.done, "yes"))
        .child(button("toast-no", "No", t.blocked, "no"))));
  }
}
