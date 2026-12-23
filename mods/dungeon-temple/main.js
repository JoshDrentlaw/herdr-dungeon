// Dungeon: the Temple, a board of the PRs your review agent (the Head Cleric) is treating. Opened over
// the window by the tab bar's Temple button or the palette (it works as a tab
// too). What it shows comes from the temple hook; temple.js has the format.
import { View, div, image } from "gpui-kit";
import { v_flex, h_flex, TextView } from "gpui-base";
import { appHome, exec, layoutOptions, panes, props, shared, spaces, theme, window } from "herdr";
import { ROOMS, bolds, clock, flagged, inRoom, parseBoard, sections, shownCase, span } from "./temple.js";

// Same as dungeon-sheet: Jersey 10 gets hard to read below MIN px, so smaller text uses Geist.
const MIN = 16;
const T = n => el => { const s = Number(layoutOptions().label_size ?? 100) / 100 * n; return s >= MIN ? el.text_size(s) : el.font_family("Geist").text_size(n); };
const VERDICT = { approved: "Approved", changes: "Changes requested", deferred: "Verdict held", none: "No verdict" };
const hook = args => exec(`${appHome()}/temple`, args, { timeout: 20000 });
const day = at => { const d = new Date(at * 1000), two = n => String(n).padStart(2, "0"); return `${d.getMonth() + 1}/${d.getDate()} ${two(d.getHours())}:${two(d.getMinutes())}`; };

// The hero bonded to the review agent; without a bond, a Human Cleric with the agent's name.
function healer(agent) {
  const h = shared("dungeon.heroes"), hero = h?.roster?.[h?.bonds?.[agent]];
  const name = hero?.name ?? (agent ? agent[0].toUpperCase() + agent.slice(1) : "The Head Cleric");
  const cls = (hero?.cls ?? "Cleric").toLowerCase(), race = (hero?.race ?? "Human").toLowerCase();
  return { name, crab: `mods/dungeon-side/crabs/${cls}${race === "human" ? "" : `-${race}`}.svg` };
}

export default class Temple extends View {
  init(_props, cx) {
    this.board = null; this.error = null; this.missing = false;
    this.picked = null; this.visit = null;
    this.reports = new Map();
    this.refresh(cx);
    // Only while its tab is on screen. The redraw also moves the clocks.
    cx.timer.every(5000, cx => { if (window()?.visible && this.onScreen()) this.refresh(cx); });
  }

  onScreen() {
    if (props()?.overlay) return true;
    const tab = spaces().find(s => s.active)?.tabs?.find(x => x.active)?.id;
    return panes().some(p => p.mod === "dungeon-temple" && p.tab === tab);
  }

  refresh(cx) {
    if (this.asking) return;
    this.asking = true;
    cx.spawn(async cx => {
      try {
        const r = await hook([]);
        const board = r.code === 0 ? parseBoard(r.stdout) : new Error(`The temple hook failed: ${r.stderr.trim().split("\n").pop() || `exit ${r.code}`}`);
        // A bad answer keeps the last good board, under the error.
        this.missing = false;
        if (board instanceof Error) this.error = board.message; else { this.board = board; this.error = null; }
      } catch (e) {
        this.missing = !this.board;
        this.error = `The temple hook didn't run: ${e?.message ?? e}`;
      }
      this.asking = false;
      cx.notify();
    });
  }

  // A visit's report, fetched once: reports don't change.
  report(key, cx) {
    if (!key || this.reports.has(key)) return this.reports.get(key);
    this.reports.set(key, null);
    cx.spawn(async cx => {
      try { const r = await hook(["report", key]); this.reports.set(key, r.code === 0 ? r.stdout : "*This report can't be read.*"); }
      catch { this.reports.set(key, "*This report can't be read.*"); }
      cx.notify();
    });
    return null;
  }

  pick(id, cx) { this.picked = id; this.visit = null; cx.notify(); }

  head(t, b, h) {
    const treating = inRoom(b, "treating"), needs = inRoom(b, "needs").length, busy = treating.length > 0;
    const crab = image(h.crab).size(60);
    const line = !b.up ? "is away: the review daemon isn't running"
      : busy ? `is treating ${treating.map(p => p.id).join(" and ")}` : "is resting between patients";
    return h_flex().flex_none().px(16).py(10).gap(14).items_center().border_b(2).border_color(t.border)
      // He bobs only while he works.
      .child(div().relative().size(66).flex_none().when(!b.up, el => el.opacity(0.35))
        .child(busy ? crab.absolute().left(3).loop("top", { from: 0, to: 6, period: 900 }) : crab.absolute().left(3).top(3)))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().map(T(16)).text_color(t.foreground).child("The Temple"))
        .child(h_flex().gap(5).map(T(12.5)).child(div().flex_none().text_color(t.ansi15).child(h.name))
          .child(div().min_w(0).truncate().text_color(b.up ? t.muted : t.blocked).child(line))))
      .child(v_flex().flex_none().items_end().gap(2).map(T(12))
        .child(div().text_color(b.up ? t.done : t.blocked).child(b.up ? "● open" : "● closed"))
        .child(div().text_color(needs ? t.blocked : t.dim).child(needs ? `${needs} ${needs === 1 ? "needs" : "need"} you`
          : b.max ? `${treating.length} of ${b.max} altars in use` : "")));
  }

  card(t, p, color, now, shown) {
    return v_flex().id(`case-${p.id}`).flex_none().p(8).gap(2).border(2).border_color(shown ? t.accent : t.border).bg(t.surface)
      .cursor_pointer().hover(s => s.bg(t.hover)).on_click((_e, cx) => this.pick(p.id, cx))
      .child(h_flex().gap(6).items_center().map(T(13))
        .child(div().flex_none().text_color(color).child(p.id))
        .when(flagged(p), el => el.child(div().id(`flag-${p.id}`).flex_none().text_color(t.blocked).tooltip("A visit left a message for you").child("!")))
        .child(div().flex_1())
        .child(div().flex_none().text_color(t.dim).child(clock(p, now))))
      .when(Boolean(p.title), el => el.child(div().map(T(11.5)).truncate().text_color(t.foreground).child(p.title)))
      .child(div().map(T(11.5)).max_h(Math.round(44 * Number(layoutOptions().label_size ?? 100) / 100)).overflow_hidden().text_color(t.muted).child(p.note ?? ""));
  }

  room(t, b, r, now, shown) {
    const list = inRoom(b, r.state);
    const color = { treating: t.working, needs: t.blocked, waiting: t.ansi11, watching: t.done }[r.state];
    return v_flex().flex_1().min_w(0).h_full().border(2).border_color(list.length ? color + "88" : t.border).bg(t.canvas)
      .child(h_flex().id(`room-${r.state}`).flex_none().px(8).py(5).gap(6).map(T(12)).tooltip(r.what)
        .child(div().min_w(0).truncate().text_color(list.length ? color : t.dim).child(r.name))
        .child(div().flex_1()).when(list.length > 0, el => el.child(div().flex_none().text_color(t.dim).child(String(list.length)))))
      .child(v_flex().id(`beds-${r.state}`).flex_1().min_h(0).overflow_y_scrollbar().px(6).pb(6).gap(6)
        .children(list.length ? list.map(p => this.card(t, p, color, now, p.id === shown?.id))
          : [div().px(2).map(T(11.5)).text_color(t.dim).child(r.empty)]));
  }

  chart(t, p, cx) {
    const box = v_flex().flex_1().min_w(0).h_full().border(2).border_color(t.border).bg(t.canvas);
    if (!p) return box.p(12).map(T(12)).text_color(t.dim).child("No patients yet");
    const tone = { approved: t.done, changes: t.blocked, deferred: t.ansi11 };
    const visit = p.visits.find(v => v.report === this.visit) ?? p.visits[p.visits.length - 1];
    const text = visit && this.report(visit.report, cx);
    return box
      .child(v_flex().flex_none().px(12).py(8).gap(6).border_b(1).border_color(t.border)
        .child(h_flex().gap(10).items_center()
          .child(div().flex_none().map(T(15)).text_color(t.accent).child(p.id))
          .child(div().flex_1().min_w(0).truncate().map(T(12.5)).child(p.title ?? ""))
          .when(Boolean(p.url), el => el.child(div().id("open-pr").flex_none().px(8).py(3).border(2).border_color(t.border).map(T(12)).text_color(t.accent)
            .cursor_pointer().hover(s => s.bg(t.hover)).child("Open PR")
            .on_click(() => { exec(window()?.platform === "macos" ? "open" : "xdg-open", [p.url]).catch(() => {}); }))))
        .child(div().map(T(11.5)).truncate().text_color(t.dim)
          .child([p.by && `by ${p.by}`, p.note, p.cost != null && `$${Number(p.cost).toFixed(2)} spent`].filter(Boolean).join(" · ")))
        .when(p.visits.length > 0, el => el.child(h_flex().flex_wrap().gap(5).map(T(11.5)).children(p.visits.map((v, i) => {
          const on = v === visit;
          return h_flex().id(`visit-${i}`).gap(5).px(6).py(2).border(1).border_color(on ? t.accent : t.border).bg(on ? t.selected : t.canvas)
            .cursor_pointer().hover(s => s.bg(t.hover)).tooltip(v.summary || VERDICT[v.verdict] || "Visit")
            .on_click((_e, cx) => { this.visit = v.report; cx.notify(); })
            .child(div().text_color(t.dim).child(day(v.at)))
            .child(div().text_color(tone[v.verdict] ?? t.muted).child(VERDICT[v.verdict] ?? v.verdict))
            .when(Boolean(v.flag), el => el.child(div().text_color(t.blocked).child("!")));
        })))))
      .child(div().id(`report-${p.id}-${visit?.report ?? ""}`).flex_1().min_h(0).overflow_y_scrollbar().px(14).py(10)
        .font_family("Geist").text_size(14)
        .child(!visit ? div().text_color(t.dim).child("No report yet: it arrives when the first review ends.")
          : text == null ? div().text_color(t.dim).child("Fetching the report…")
          : this.prose(t, visit.report, text)));
  }

  // Headings are drawn here, and bold is a highlight: Geist comes without a bold face, so Markdown's own
  // bold looks like plain text.
  prose(t, key, text) {
    return v_flex().gap(16).children(sections(text).map((s, i) => v_flex().gap(6)
      .when(Boolean(s.title), el => el.child(div().pb(3).border_b(1).border_color(t.border).font_family("Jersey 10").text_size(21).text_color(t.accent).child(s.title)))
      .when(Boolean(s.body), el => el.child(bolds(s.body).reduce((view, [from, to]) => view.highlight_range(from, to, t.accent + "33"),
        TextView.markdown(`md-${key}-${i}`, s.body).selectable(true))))));
  }

  gone(t, b, now, shown) {
    const list = inRoom(b, "discharged");
    return v_flex().w(250).flex_none().h_full().border(2).border_color(t.border).bg(t.canvas)
      .child(div().flex_none().px(8).py(5).map(T(12)).text_color(t.dim).child("Blessed & Departed"))
      .child(v_flex().id("departed").flex_1().min_h(0).overflow_y_scrollbar().px(4).pb(6)
        .children(list.map(p => v_flex().id(`gone-${p.id}`).flex_none().px(6).py(4).gap(1).border_l(2).border_color(p.id === shown?.id ? t.accent : t.canvas)
          .cursor_pointer().hover(s => s.bg(t.hover)).on_click((_e, cx) => this.pick(p.id, cx))
          .child(h_flex().gap(6).map(T(12)).child(div().text_color(t.muted).child(p.id))
            .child(div().text_color(p.note === "merged" ? t.ansi13 : t.dim).child(p.note ?? ""))
            .when(flagged(p), el => el.child(div().id(`flag-${p.id}`).text_color(t.blocked).tooltip("A visit left a message for you").child("!")))
            .child(div().flex_1()).child(div().text_color(t.dim).child(span(now - p.since))))
          .when(Boolean(p.title), el => el.child(div().map(T(11)).truncate().text_color(t.dim).child(p.title))))));
  }

  render(cx) {
    const t = theme(), b = this.board, now = Date.now() / 1000;
    const root = v_flex().id("temple").size_full().min_h(0).overflow_hidden().bg(t.background).text_color(t.foreground);
    if (!b) return root.p(24).gap(8)
      .child(div().map(T(16)).child("The Temple"))
      .child(div().map(T(12.5)).text_color(t.muted).child(this.missing ? "No Head Cleric serves here yet. Recruit a review agent with /recruit, then add a temple hook: mods/dungeon-temple/temple.js has the format."
        : this.error ?? "Lighting the candles…"))
      .when(this.missing, el => el.child(div().map(T(11.5)).text_color(t.dim).child(this.error)));
    const shown = shownCase(b, this.picked);
    return root.child(this.head(t, b, healer(b.agent)))
      .when(Boolean(this.error), el => el.child(div().flex_none().px(16).py(4).map(T(12)).text_color(t.blocked).child(this.error)))
      .child(h_flex().h(210).flex_none().px(10).pt(10).gap(8).items_start().children(ROOMS.map(r => this.room(t, b, r, now, shown))))
      .child(h_flex().flex_1().min_h(0).p(10).gap(8).items_start().child(this.chart(t, shown, cx)).child(this.gone(t, b, now, shown)));
  }
}
