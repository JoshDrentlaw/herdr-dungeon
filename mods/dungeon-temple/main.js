// Dungeon: the Temple, a board of the PRs your review agent (the Head Cleric) is treating. Opened over
// the window by the tab bar's Temple button or the palette (it works as a tab
// too). What it shows comes from the temple hook; temple.js has the format.
import { View, div, image } from "gpui-kit";
import { v_flex, h_flex, TextView } from "gpui-base";
import { appHome, closeOverlay, exec, layoutOptions, panes, checking, props, run, setShared, settings, shared, spaces, theme, window } from "herdr";
import { LABEL, ROOMS, bedRow, blessed, bolds, clock, flagged, inRoom, parseBoard, read, sections, shownCase, shownView, span, stands, unread } from "./temple.js";

// Same as dungeon-sheet: Jersey 10 gets hard to read below MIN px, so smaller text uses Geist.
const MIN = 16;
const T = n => el => { const s = Number(layoutOptions().label_size ?? 100) / 100 * n; return s >= MIN ? el.text_size(s) : el.font_family("Geist").text_size(n); };
const VERDICT = { approved: "Approved", changes: "Changes requested", deferred: "Verdict held", none: "No verdict" };
const hook = args => exec(`${appHome()}/temple`, args, { timeout: 20000 });
const ART = "mods/dungeon-temple/art", WARD = 240;
const ROOM_ART = { treating: "altar", needs: "calls", waiting: "omens", watching: "sanctuary" };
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
    this.wide = 1100;      // the ward's width, measured once drawn
    this.reports = new Map();
    this.steps = null;    // { id, list } of the case whose steps were asked last
    this.notice = null;   // { id, text }: why a take-over or hand-back was refused
    if (!checking() && !shared("temple.seen")) setShared("temple.seen", { base: Date.now() / 1000, at: {}, opened: {} });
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
        if (board instanceof Error) this.error = board.message; else { this.board = board; this.error = null; const n = inRoom(board, "needs").length; if (!checking() && n !== shared("temple.needs")) setShared("temple.needs", n); await this.askSteps(); }
      } catch (e) {
        this.missing = !this.board;
        this.error = `The temple hook didn't run: ${e?.message ?? e}`;
      }
      this.asking = false;
      cx.notify();
    });
  }

  // The shown case's steps, when its chart shows them. Asked again with every refresh, so a run is followed live.
  async askSteps() {
    const p = this.board && shownCase(this.board, this.picked);
    if (!p || shownView(p, this.visit) !== "steps") return;
    let list = null;
    try { const r = await hook(["steps", p.id]); if (r.code === 0) list = JSON.parse(r.stdout); } catch {}
    this.steps = { id: p.id, list: Array.isArray(list) ? list : this.steps?.id === p.id ? this.steps.list : [] };
  }

  // Marks cases read, and the report on screen as opened. Only for clicks: a case the board picked itself
  // stays unread, so coming back to the desk still shows what's new.
  mark(ids) {
    const p = this.board && shownCase(this.board, this.picked);
    if (p) setShared("temple.seen", read(this.seen(), this.board, ids, ids.includes(p.id) ? shownView(p, this.visit) : null, Date.now() / 1000));
  }

  seen() { return shared("temple.seen") ?? { base: Infinity, at: {}, opened: {} }; }

  show(view, cx) {
    this.visit = view;
    const p = this.board && shownCase(this.board, this.picked);
    if (p) { this.picked = p.id; this.mark([p.id]); }
    cx.spawn(async cx => { await this.askSteps(); cx.notify(); });
    cx.notify();
  }

  // Take over: the hook keeps the automation off the case, then its session opens in a space of its own.
  act(verb, p, cx) {
    if (this.acting) return;
    this.acting = true; this.notice = null;
    cx.spawn(async cx => {
      try {
        const r = await hook([verb, p.id]);
        if (r.code !== 0) this.notice = { id: p.id, text: r.stderr.trim().split("\n").pop() || `The temple hook refused to ${verb}` };
        else if (verb === "take") {
          const { folder, argv } = JSON.parse(r.stdout);
          setShared("temple.held", { ...shared("temple.held"), [p.id]: argv });   // the sheet's Hand back finds the session by it
          run("space.new", { machine: "", folder, argv });
          if (props()?.overlay) closeOverlay(props().overlay);
        } else { const { [p.id]: _, ...held } = shared("temple.held") ?? {}; setShared("temple.held", held); }
      } catch (e) { this.notice = { id: p.id, text: `The temple hook failed: ${e?.message ?? e}` }; }
      this.acting = false;
      this.refresh(cx);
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

  pick(id, cx) { this.picked = id; this.notice = null; this.show(null, cx); }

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

  dot(t, p) { return div().id(`new-${p.id}`).size(7).flex_none().bg(t.accent).tooltip("New since you last clicked it"); }

  // A patient in bed: the sprite, what's news above it, its name and clock below. The rest is in the tooltip and the chart.
  bed(t, p, state, color, now, shown, k) {
    const news = flagged(p, this.seen()), fresh = unread(p, this.seen()), sprite = image(`${ART}/patient-${state}.svg`).w(24 * k).h(20 * k).absolute().left(0);
    return v_flex().id(`case-${p.id}`).flex_none().w(Math.max(24 * k, LABEL)).items_center().pb(2).border_b(2).border_color(shown ? t.accent : "#00000000")
      .cursor_pointer().hover(s => s.bg(t.foreground + "18")).on_click((_e, cx) => this.pick(p.id, cx))
      .tooltip([p.title, p.note, fresh && "New since you last clicked it", news && "A visit left a message for you"].filter(Boolean).join("\n"))
      .child(div().relative().w(24 * k).h(24 * k)
        // The one who needs you waves; the others lie still.
        .child(state === "needs" ? sprite.loop("top", { from: 4 * k - 3, to: 4 * k, period: 700 }) : sprite.top(4 * k))
        .when(state === "watching" && blessed(p), el => el.child(image(`${ART}/halo.svg`).w(16 * k).h(6 * k).absolute().left(-k).loop("top", { from: 0, to: k, period: 1800 })))
        .when(news, el => el.child(div().absolute().top(0).right(0).px(5).h(16).line_height(1).bg("#0e0a08").map(T(13)).text_color(t.blocked).child("!"))))
      // News lights up the name: a solid tag, as easy to spot as the bright rows of the departed.
      .child(div().line_height(1.2).map(T(11.5)).whitespace_nowrap().text_color(fresh ? t.background : color).when(fresh, el => el.px(4).bg(t.accent)).child(p.id))
      .child(div().line_height(1.2).map(T(11)).text_color(t.muted).whitespace_nowrap().child(clock(p, now)));
  }

  // A room of the ward: its backdrop at 3x, centred (a narrow room crops the sides), and the beds on its floor.
  // An empty room has its lights down.
  room(t, b, r, now, shown, first) {
    const list = inRoom(b, r.state), lit = list.length > 0, width = this.wide / ROOMS.length;
    const color = { treating: t.working, needs: t.blocked, waiting: t.ansi11, watching: t.done }[r.state];
    const left = (width - 360) / 2, { k, fits } = bedRow(list.length, width - 18);
    // Over the two standing candles, whose wicks are at 34 and 88: they flare while someone is treated.
    const flare = (x, period) => image(`${ART}/candle-flame.svg`).w(24).h(36).absolute().left(left + (x - 4) * 3).top(36).loop("opacity", { from: 0.45, to: 1, period });
    return v_flex().w(width).flex_none().h_full().when(!first, el => el.border_l(2).border_color(t.border))
      .child(h_flex().id(`room-${r.state}`).flex_none().h(28).px(8).gap(6).items_center().map(T(12)).bg(t.canvas).border_b(2).border_color(lit ? color : t.border).tooltip(r.what)
        .child(div().min_w(0).truncate().text_color(lit ? color : t.dim).child(r.name))
        .child(div().flex_1()).when(lit, el => el.child(div().flex_none().text_color(t.dim).child(String(list.length)))))
      .child(div().relative().w_full().h(WARD).overflow_hidden().bg("#0e0a08")
        .child(image(`${ART}/room-${ROOM_ART[r.state]}.svg`).w(360).h(240).absolute().top(0).left(left).opacity(lit ? 1 : 0.4))
        .when(lit && r.state === "treating", el => el.child(flare(34, 420)).child(flare(88, 560)))
        .child(lit ? h_flex().id(`beds-${r.state}`).absolute().left(0).bottom(0).w_full().px(8).pb(2).gap(6).items_end().overflow_x_scroll()
            .when(fits, el => el.justify_center())
            .children(list.map(p => this.bed(t, p, r.state, color, now, p.id === shown?.id, k)))
          : h_flex().absolute().left(0).bottom(34).w_full().justify_center().map(T(12)).text_color(t.dim).child(r.empty)));
  }

  chart(t, p, cx) {
    const box = v_flex().flex_1().min_w(0).h_full().border(2).border_color(t.border).bg(t.canvas);
    if (!p) return box.p(12).map(T(12)).text_color(t.dim).child("No patients yet");
    const tone = { approved: t.done, changes: t.blocked, deferred: t.ansi11 };
    const view = shownView(p, this.visit), visit = p.visits.find(v => v.report === view);
    const text = visit && this.report(visit.report, cx);
    const live = p.state === "treating";
    const button = (id, label, tip, color, action) => div().id(id).flex_none().px(8).py(3).border(2).border_color(t.border).map(T(12)).text_color(color)
      .cursor_pointer().hover(s => s.bg(t.hover)).tooltip(tip).child(label).on_click(action);
    const chip = (id, on, tip, action) => h_flex().id(id).gap(5).px(6).py(2).border(1).border_color(on ? t.accent : t.border).bg(on ? t.selected : t.canvas)
      .cursor_pointer().hover(s => s.bg(t.hover)).tooltip(tip).on_click(action);
    return box
      .child(v_flex().flex_none().px(12).py(8).gap(6).border_b(1).border_color(t.border)
        .child(h_flex().gap(10).items_center()
          .child(div().flex_none().map(T(15)).text_color(t.accent).child(p.id))
          .child(div().flex_1().min_w(0).truncate().map(T(12.5)).child(p.title ?? ""))
          .when(p.session === "free", el => el.child(button("take", "Take over", "Pause the automatic reviews of this PR and open its session", t.foreground, (_e, cx) => this.act("take", p, cx))))
          .when(p.session === "held", el => el.child(button("reopen", "Reopen", "Open the session you took over again", t.foreground, (_e, cx) => this.act("take", p, cx))))
          .when(p.session === "held" || p.session === "open", el => el.child(button("back", "Hand back", "Close the session first; then the automatic reviews go on", t.ansi11, (_e, cx) => this.act("back", p, cx))))
          .when(Boolean(p.url), el => el.child(button("open-pr", "Open PR", p.url, t.accent, () => { exec(window()?.platform === "macos" ? "open" : "xdg-open", [p.url]).catch(() => {}); }))))
        .when(this.notice?.id === p.id, el => el.child(div().map(T(12)).text_color(t.blocked).child(this.notice.text)))
        .child(div().map(T(11.5)).truncate().text_color(t.dim)
          .child([p.by && `by ${p.by}`, p.note, p.cost != null && `$${Number(p.cost).toFixed(2)} spent`].filter(Boolean).join(" · ")))
        .when(p.visits.length > 0 || Boolean(p.steps), el => el.child(h_flex().flex_wrap().gap(5).map(T(11.5))
          .children(p.visits.map((v, i) => chip(`visit-${i}`, v === visit, v.summary || VERDICT[v.verdict] || "Visit", (_e, cx) => this.show(v.report, cx))
            .child(div().text_color(t.dim).child(day(v.at)))
            .child(div().text_color(tone[v.verdict] ?? t.muted).child(VERDICT[v.verdict] ?? v.verdict))
            .when(Boolean(v.flag), el => el.child(div().text_color(stands(p, v, this.seen()) ? t.blocked : t.dim).child("!")))))
          .when(Boolean(p.steps), el => el.child(chip("steps", view === "steps", live ? "What the healer is doing now" : "What the healer did last", (_e, cx) => this.show("steps", cx))
            .when(live, el => el.child(div().text_color(t.working).child("●").loop("opacity", { from: 0.3, to: 1, period: 1200 })))
            .child(div().text_color(live ? t.working : t.muted).child(live ? "Live" : "Steps")))))))
      .child(div().id(`report-${p.id}-${view ?? ""}`).flex_1().min_h(0).overflow_y_scrollbar().px(14).py(10)
        .font_family("Geist").text_size(14)
        .child(view === "steps" ? this.stepList(t, p) : !visit ? div().text_color(t.dim).child("No report yet: it arrives when the first review ends.")
          : text == null ? div().text_color(t.dim).child("Fetching the report…")
          : this.prose(t, visit.report, text)));
  }

  // Newest first, so a live run shows its latest step without scrolling.
  stepList(t, p) {
    const list = this.steps?.id === p.id ? this.steps.list : null;
    if (!list?.length) return div().text_color(t.dim).child(list ? "No steps yet" : "Fetching the steps…");
    return v_flex().gap(7).children([...list].reverse().map((s, i) => h_flex().items_start().gap(10)
      .child(div().w(96).flex_none().text_color(t.dim).child(day(s.at)))
      .child(div().flex_1().min_w(0).text_color(s.kind === "say" ? t.foreground : i ? t.muted : t.accent)
        .child(s.kind === "say" ? s.text.replaceAll("**", "") : `· ${s.text}`))));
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
    const list = inRoom(b, "discharged"), seen = this.seen(), fresh = list.filter(p => unread(p, seen));
    return v_flex().w(250).flex_none().h_full().border(2).border_color(t.border).bg(t.canvas)
      .child(h_flex().flex_none().px(8).py(5).gap(6).items_center().map(T(12)).text_color(t.dim).child("Blessed & Departed").child(div().flex_1())
        .when(fresh.length > 0, el => el.child(div().id("read-all").flex_none().text_color(t.accent).cursor_pointer().hover(s => s.text_color(t.foreground))
          .tooltip("Mark these as read").on_click((_e, cx) => { this.mark(fresh.map(p => p.id)); cx.notify(); }).child(`${fresh.length} new`))))
      .child(v_flex().id("departed").flex_1().min_h(0).overflow_y_scrollbar().px(4).pb(6)
        .children(list.map(p => v_flex().id(`gone-${p.id}`).flex_none().px(6).py(4).gap(1).border_l(2).border_color(p.id === shown?.id ? t.accent : t.canvas)
          .cursor_pointer().hover(s => s.bg(t.hover)).on_click((_e, cx) => this.pick(p.id, cx))
          .child(h_flex().gap(6).items_center().map(T(12)).when(fresh.includes(p), el => el.child(this.dot(t, p)))
            .child(div().text_color(fresh.includes(p) ? t.foreground : t.muted).child(p.id))
            .child(div().text_color(p.note === "merged" ? t.ansi13 : t.dim).child(p.note ?? ""))
            .when(flagged(p, seen), el => el.child(div().id(`flag-${p.id}`).text_color(t.blocked).tooltip("A visit left a message for you").child("!")))
            .child(div().flex_1()).child(div().text_color(t.dim).child(span(now - p.since))))
          .when(Boolean(p.title), el => el.child(div().map(T(11)).truncate().text_color(fresh.includes(p) ? t.muted : t.dim).child(p.title))))));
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
      .child(div().id("ward").flex_none().mx(10).mt(10).border(2).border_color(t.border)
        .on_size_change((size, cx) => { const w = size.width / settings().zoom - 4; if (w !== this.wide) { this.wide = w; cx.notify(); } })
        .child(h_flex().w_full().h(WARD + 28).overflow_hidden().items_start().children(ROOMS.map((r, i) => this.room(t, b, r, now, shown, !i)))))
      .child(h_flex().flex_1().min_h(0).p(10).gap(8).items_start().child(this.chart(t, shown, cx)).child(this.gone(t, b, now, shown)));
  }
}
