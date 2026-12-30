// Dungeon: the character sheet for the active tab, shown in the right panel.
// Portraits: the 20x20 crabs drawn at 120px, an exact 6x, so the pixel art stays crisp.
// Data: dungeon-tabs' scout() shares "dungeon.xp" = {address: the status line's export}
// (~/.claude/statusline-command.sh writes data/dungeon-tabs/xp/<claude pid>.json).
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, appHome, exec, terminals, panes, spaces, shared, setShared, home, notify, run, theme, layoutOptions } from "herdr";
import { CLASS_COLORS, classOf, raceOf, nameOf, roleOf, coins, rolling, reel, DIE } from "./party.js";
import { heldCase } from "./held.js";
import { age, spellView } from "./spells.js";
import { portraitOf, layerPath, SIZE, SCALE } from "./portrait.js";

// Same as dungeon-files: Jersey 10 gets hard to read below MIN px, so smaller text uses Geist.
const MIN = 16;
const T = n => el => { const s = Number(layoutOptions().label_size ?? 100) / 100 * n; return s >= MIN ? el.text_size(s) : el.font_family("Geist").text_size(n); };

// Same as dungeon-tabs.
const STATUS_WORD = { working: "Working", watching: "On watch", blocked: "Needs you", done: "Done", idle: "Resting" };
const WAITING = /still running/i;
const folder = cwd => { if (!cwd) return ""; const h = home(); return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd; };
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();
function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? "Terminal";
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}


// Skills cast this session (purple, as /commands) and subagents summoned (teal), the last cast first (spells.js).
// A summon that's still out is filled in and glows.
const spellbook = (t, spells, awake) => v_flex().gap(4).p(6).border(2).border_color(t.border).bg(t.canvas)
  .child(h_flex().justify_between().map(T(10)).text_color(t.dim).child("SPELLBOOK")
    .when(Boolean(spells?.some(sp => sp.kind === "skill")), el => el.child(h_flex().gap(8)
      .child(div().text_color(t.ansi11).child("you")).child(div().text_color(t.ansi13).child("agent")))))
  .child(!spells?.length ? div().map(T(13)).text_color(t.dim).child("no spells cast")
    : h_flex().flex_wrap().gap(5).map(T(12)).children(spells.slice(0, 16).map((sp, i) => {
      const v = spellView(sp, awake, Date.now()), color = sp.kind === "summon" ? t.ansi6 : v.you ? t.ansi11 : t.ansi13;
      return h_flex().id(`spell-${i}`).gap(4).px(5).py(1).border(1).border_color(color).text_color(color).tooltip(v.tip)
        .when(v.out, el => el.bg(color + "33").loop("opacity", { from: 0.55, to: 1, period: 1400 }))
        .child(v.name).when(Boolean(v.count), el => el.child(div().text_color(t.dim).child(v.count)))
        .when(Boolean(v.when), el => el.child(div().text_color(v.out ? t.foreground : t.muted).child(`· ${v.when}`)));
    })));

export default class Sheet extends View {
  init(_props, cx) {
    // The "since" clock.
    cx.timer.every(30000, cx => cx.notify());
  }

  // Closes a session you took over in the Temple, then hands its case back. The hook refuses while the
  // session is still open, so ask again until it's gone.
  handBack(id, terminal, cx) {
    if (this.handing) return;
    this.handing = terminal; this.sure = null;
    cx.notify();
    cx.spawn(async cx => {
      let why = "";
      run("terminal.kill", { terminal });
      for (let i = 0; i < 12; i++) {
        await cx.sleep(500);
        try {
          const r = await exec(`${appHome()}/temple`, ["back", id], { timeout: 20000 });
          if (r.code === 0) { why = null; break; }
          why = r.stderr.trim().split("\n").pop() || "The temple hook refused";
        } catch (e) { why = `The temple hook failed: ${e?.message ?? e}`; }
      }
      if (why === null) {
        const { [id]: _, ...held } = shared("temple.held") ?? {};
        setShared("temple.held", held);
        notify({ title: `${id} handed back`, body: "The automatic reviews go on", level: "success" });
      } else notify({ title: `${id} is still yours`, body: `${why}. Hand it back in the Temple`, level: "error", action: { name: "mod.open", args: { name: "dungeon-temple" } } });
      this.handing = null;
      cx.notify();
    });
  }

  // One click when the hero rests; a second one within 5 s when it would cut work off.
  handBackButton(t, id, terminal, busy) {
    const asking = this.sure === terminal, handing = this.handing === terminal;
    return div().id("hand-back").flex_none().px(8).py(4).border(2).border_color(asking ? t.blocked : t.border).map(T(13)).text_color(asking ? t.blocked : t.ansi11)
      .cursor_pointer().hover(s => s.bg(t.hover)).tooltip(`Close this session and let the automatic reviews of ${id} go on`)
      .child(handing ? "Handing back…" : asking ? "Still working. Click again to close it" : `Hand back ${id}`)
      .on_click((_e, cx) => {
        if (!busy || asking) return this.handBack(id, terminal, cx);
        this.sure = terminal;
        cx.timer.after(5000, cx => { this.sure = null; cx.notify(); });
        cx.notify();
      });
  }

  render(cx) {
    const t = theme();
    const tab = (spaces().find(s => s.active)?.tabs ?? []).find(x => x.active);
    const all = panes().filter(p => p.tab === tab?.id);
    const lead = all.find(p => p.program?.agent) ?? all[0];
    const held = lead?.terminal && heldCase(shared("temple.held"), terminals().find(k => k.address === lead.terminal)?.argv);
    const agent = lead && agents().find(a => a.pane === lead.pane);
    const xp = agent && shared("dungeon.xp")?.[agent.address];
    const cls = agent && classOf(agent.address);
    let status = agent?.status ?? tab?.status ?? "idle";
    if (status === "working" && WAITING.test(terminals().find(k => k.address === agent?.address)?.report?.msg ?? "")) status = "watching";
    const tone = status === "watching" ? t.ansi6 : t[status] ?? t.border;
    const quest = agent && shared("dungeon.questOf")?.[agent.address];
    const pct = Math.max(0, Math.min(100, Number(xp?.pct) || 0));
    const level = xp ? (Number(xp.compactions) || 0) + 1 : null;
    const race = cls && raceOf(agent.address), role = agent && roleOf(agent.address);

    const box = (title, ...values) => v_flex().flex_1().min_w(0).gap(2).p(6).border(2).border_color(t.border).bg(t.canvas)
      .child(div().map(T(10)).text_color(t.dim).child(title))
      .child(h_flex().gap(5).items_center().map(T(13)).children(values));
    const word = (s, color) => div().flex_none().text_color(color).child(s);

    // Its hero is still rolling: a big die, with names, races and classes flicking past.
    const dice = Boolean(agent) && rolling(agent.address);
    const layers = cls && !dice && portraitOf(agent.address);
    const portrait = dice ? svg(DIE).size(SIZE / 2).text_color(t.accent).spin(700)
      : layers ? div().relative().size(SIZE).children(layers.map(l => image(layerPath(l.file)).size(SIZE).absolute().left(0).top(l.dy * SCALE)))
      : lead?.program?.icon ? (lead.program.tint ? svg(lead.program.icon).size(48).text_color(t.muted) : image(lead.program.icon).size(48)) : null;
    const slot = div().id("sheet-portrait").size(SIZE + 12).flex_none().flex().items_center().justify_center()
      .border(3).border_color(status === "idle" ? t.border : tone).bg(t.canvas)
      .when(Boolean(portrait), el => el.child(portrait));

    const body = !tab ? div().p(12).map(T(12)).text_color(t.dim).child("No tab")
      : v_flex().id("sheet-body").flex_1().min_h(0).overflow_y_scrollbar().p(10).gap(10)
        .child(div().map(T(16)).child(label(tab, lead)))
        .child(h_flex().gap(10).items_start()
          .child(slot)
          .child(v_flex().flex_1().min_w(0).gap(4)
            .when(dice, el => el
              .child(div().map(T(18)).text_color(t.accent).frames(reel(agent.address), 90))
              .child(h_flex().gap(5).map(T(12.5)).text_color(t.muted)
                .child(div().flex_none().frames(reel(agent.address, "race"), 110)).child(div().flex_none().frames(reel(agent.address, "class"), 130)))
              .child(div().map(T(12.5)).text_color(t.dim).child("Rolling this terminal's hero…")))
            .when(Boolean(cls) && !dice, el => el.child(div().map(T(18)).text_color(t[CLASS_COLORS[cls]]).child(nameOf(agent.address))))
            .when(!dice, el => el.child(h_flex().gap(5).items_center().map(T(12.5))
              .when(level !== null, el => el.child(word(`Lv ${level}`, t.foreground)))
              .when(Boolean(race), el => el.child(word(race, t.accent)))
              .child(div().min_w(0).truncate().text_color(cls ? t[CLASS_COLORS[cls]] : t.muted).child(cls === "Cleric" ? "Cleric of Knowledge" : cls ?? lead?.program?.name ?? "Terminal"))))
            // A bonded hero is a role: every `claude --agent <role>` session wears it.
            .when(Boolean(role) && !dice, el => el.child(div().map(T(11.5)).text_color(t.muted).child(`Role · --agent ${role}`)))
            .when(Boolean(agent), el => el.child(h_flex().gap(5).items_center().map(T(11.5))
              .child(word(STATUS_WORD[status] ?? status, status === "idle" ? t.dim : tone))
              .when(Boolean(agent.since), el => el.child(word(`· ⧗ ${age(Date.now() - agent.since)}`, t.dim)))))
            .when(Boolean(xp?.model), el => el.child(div().map(T(11)).text_color(t.dim).child(xp.model)))))
        .when(Boolean(held), el => el.child(this.handBackButton(t, held, lead.terminal, Boolean(agent) && status !== "idle" && status !== "done")))
        .when(Boolean(xp), el => el
          .child(v_flex().gap(3)
            .child(h_flex().map(T(11)).text_color(t.dim)
              .child(div().child(`XP ${pct}%`)).child(div().flex_1())
              .child(div().child(`${level - 1} compaction${level === 2 ? "" : "s"}`)))
            .child(div().w_full().h(10).p(1).border(1).border_color(t.border).bg(t.canvas)
              .when(pct > 0, el => el.child(div().h_full().w(`${pct}%`).bg(t.ansi10)))))
          .child(h_flex().gap(6)
            .child(box("GOLD", ...coins(xp.cost).map(c => word(`${c.n} ${c.unit}`, c.color))))
            .child(box("DAMAGE", word(`+${xp.add ?? 0}`, t.ansi2), word(`−${xp.del ?? 0}`, t.ansi1))))
          .child(h_flex().gap(6)
            .child(box("LOOT", ...(xp.staged || xp.modified || xp.untracked
              ? [xp.staged > 0 && word(`${xp.staged} staged`, t.ansi2), xp.modified > 0 && word(`${xp.modified} modified`, t.ansi3), xp.untracked > 0 && word(`${xp.untracked} untracked`, t.muted)].filter(Boolean)
              : [word("none", t.dim)]))))
          .child(spellbook(t, xp.spells, status === "working" || status === "watching")))
        .child(v_flex().gap(3).map(T(11))
          // The ticket or PR it works on (dungeon-side shares it), as in the sidebar.
          .when(Boolean(quest), el => el.child(h_flex().items_start().gap(6).child(word("QUEST", t.dim))
            .child(div().flex_1().min_w(0).text_color(t.foreground).child([quest.id, quest.title].filter(Boolean).join(" · ")))))
          .child(h_flex().gap(6).child(word("BRANCH", t.dim)).child(div().min_w(0).truncate().text_color(t.muted).child(xp?.branch || lead?.branch || "none")))
          .child(h_flex().gap(6).child(word("FOLDER", t.dim)).child(div().min_w(0).truncate().text_color(t.muted).child(folder(lead?.cwd) || "—"))));

    return v_flex().id("sheet").size_full().min_h(0).overflow_hidden().text_color(t.foreground).map(T(13))
      .child(h_flex().h(32).flex_none().px(14).gap(8).items_center().map(T(12.5))
        .child(div().font_medium().child("Character Sheet")))
      .child(body);
  }
}
