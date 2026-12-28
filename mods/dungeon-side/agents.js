import { div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, terminals, panes, focused, spaces, hc, openOverlay, run, shared, setAgentOrder, window, layoutOptions } from "herdr";
import { L } from "./sidebar.js";
import { CLASS_COLORS, classOf, raceOf, nameOf, followerOf, rolling, reel, DIE } from "./party.js";
import { questsFor } from "./quests.js";

// Dungeon: "watching" is ours, not Herdr's: Claude Code reports working while it only waits on a
// monitor or background task ("1 monitor still running"). It sorts between working and idle.
const rank = { blocked: 4, done: 3, working: 2, watching: 1.5, idle: 1 };
export const urgency = status => rank[status] ?? 0;
const sections = { blocked: "Needs you", done: "Done", working: "Working", watching: "On watch", idle: "Idle" };
const WAITING = /still running/i;
// A status's color; watching borrows the theme's teal.
const tone = (t, status) => status === "watching" ? t.ansi6 : t[status];
export const groupedBySpace = () => shared("agents.sort") === "grouped";

// Keep the same title rules as the shipped Agents list.
const clean = s => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]\uFE0F?(?=\s)|(?!(?:\p{Emoji}\uFE0F|[#*]\u20E3))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();

export function labelsFor(list) {
  const leads = new Map();
  for (const pane of panes()) {
    if (!pane.terminal) continue;
    const lead = leads.get(pane.tab);
    if (!lead || (!lead.program?.agent && (pane.program?.agent || (!lead.focused && pane.focused)))) leads.set(pane.tab, pane);
  }
  const tabs = new Map(spaces().flatMap(s => s.tabs).map(tab => [tab.id, tab]));
  const counts = new Map();
  for (const a of list) counts.set(a.tab, (counts.get(a.tab) ?? 0) + 1);
  const labels = new Map();
  const seen = new Map();
  for (const a of list) {
    const tab = tabs.get(a.tab);
    const many = counts.get(a.tab) > 1;
    const lead = many ? a : leads.get(a.tab);
    const program = lead?.program?.name;
    const live = clean(lead?.title);
    const path = /^[~/]|^[A-Za-z]:\\/.test((lead?.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
    const telling = live && live !== (lead?.terminal ?? lead?.address) && live !== program && !path && !live.includes("@") && live.toLowerCase() !== lead?.program?.key;
    const label = tab ? ((tab.name === program || !tab.named || many) && telling ? live : tab.name) : a.title || a.program?.name || "";
    const detail = /^\d+$/.test(label) ? null : label;
    const key = JSON.stringify([a.space_name, detail]);
    seen.set(key, (seen.get(key) ?? 0) + 1);
    labels.set(a.address, { label, detail, key });
  }
  for (const entry of labels.values()) {
    if (entry.detail === null && seen.get(entry.key) > 1) entry.detail = entry.label;
  }
  return labels;
}

function age(ms) {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

// A follower in a dialog: the dungeon-peek bar (its name, how it's doing, keep buttons) over its terminal.
// look: { name, color, icon, leader } as its row draws them.
export const peekAt = (address, look) => openOverlay({ kind: "dialog", width: 0.5, height: 0.8, layout: { type: "column", children: [
  { type: "block", size: { px: 40 }, content: { mod: "dungeon-peek", props: { terminal: address, ...look } } },
  { type: "block", content: { terminal: address } }] } });

// `dim`: idle and unfocused, drawn muted instead of in the class color.
const classIcon = (address, size, t, dim = false) => {
  if (rolling(address)) return svg(DIE).size(size).flex_none().text_color(t.accent).spin(700);
  const cls = classOf(address);
  return svg(`mods/dungeon-side/classes/${cls.toLowerCase()}.svg`).size(size).flex_none()
    .text_color(dim ? t.muted : t[CLASS_COLORS[cls]] ?? t.foreground);
};

const CAST_BAR = 32;
// Status at the row's end: a pulsing alert when blocked, else a cast bar (charging while
// working, full when done, empty when idle). The rail is too narrow for bars: dots there.
function mark(t, status, compact = false, rail = false) {
  if (status === "blocked") return h_flex().h(18).px(compact ? 4 : 6).flex_none().items_center().justify_center().rounded(5)
    .bg(t.blocked + "26").text_color(t.blocked).text_size(L() *10.5).font_semibold().child(compact ? "!" : "Needs you")
    .loop("opacity", { from: 0.45, to: 1, period: 1100 });
  if (!rail && rank[status]) {
    const bar = div().w(CAST_BAR).h(6).flex_none().p(1).border(1).border_color(t.border).bg(t.canvas);
    if (status === "working") return bar.child(div().h_full().bg(t.working).loop("width", { from: 2, to: CAST_BAR - 4, period: 1800 }));
    if (status === "watching") return bar.child(div().size_full().bg(tone(t, status)).loop("opacity", { from: 0.35, to: 1, period: 2600 }));
    return status === "done" ? bar.child(div().size_full().bg(t.done)) : bar;
  }
  const slot = h_flex().w(14).flex_none().items_center().justify_center();
  if (status === "working") return slot.child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900));
  const dot = div().size(7).rounded_full();
  if (status === "watching") return slot.child(dot.bg(tone(t, status)).loop("opacity", { from: 0.35, to: 1, period: 2600 }));
  if (status === "idle") return slot.child(dot.border(1.5).border_color(t.idle ?? t.dim));
  return status === "done" ? slot.child(dot.bg(t.done)) : slot;
}

// Agent address -> helpers folded (true) or shown (false), as the person last chose. Read fresh
// each time: several copies of this mod share the store, and none may write over another's click.
function helperChoices() {
  try {
    const value = JSON.parse(localStorage.getItem("helpers.folded") ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}
const saveHelperChoices = choices => localStorage.setItem("helpers.folded", JSON.stringify(choices));
// Fold (or show) the helpers of every agent in `addresses` at once: the view menu's fold-all.
export const setHelperFolds = (addresses, folded) =>
  saveHelperChoices({ ...helperChoices(), ...Object.fromEntries(addresses.map(a => [a, folded])) });

export class AgentList {
  constructor(cx, persist) {
    this.persist = persist;
    this.idleOpen = localStorage.getItem("idle.open") === "true";
    this.folded = new Set();
    this.pendingPins = new Map();
    this.writingPins = new Set();
    this.restoringPins = new Set();
    try { this.changed = JSON.parse(localStorage.getItem("agents.changed") ?? "{}"); }
    catch { this.changed = {}; }
    if (!this.changed || typeof this.changed !== "object" || Array.isArray(this.changed)) this.changed = {};

    if (persist) cx.timer.every(30000, cx => { if (window()?.visible && agents().length) cx.notify(); });
  }

  restorePins(all) {
    const stored = localStorage.getItem("agents.pendingPins");
    if (!stored) return;
    let pins;
    try { pins = JSON.parse(stored); } catch { return; }
    if (!Array.isArray(pins) || !pins.length) return;

    const live = new Map(all.filter(terminal => terminal.state === "live").map(terminal => [terminal.address, terminal]));
    // The core's label is the confirmation, even if the write was sent earlier.
    const pending = pins.filter(address => {
      if (typeof address !== "string" || !address) return false;
      const terminal = live.get(address);
      if (!terminal || terminal.labels?.["herdr.pinned"]) {
        this.restoringPins.delete(address);
        return !terminal;
      }
      if (!this.restoringPins.has(address)) {
        this.restoringPins.add(address);
        run("terminal.pin", { terminal: address, pinned: true });
      }
      return true;
    });
    if (pending.length !== pins.length) localStorage.setItem("agents.pendingPins", JSON.stringify(pending));
  }

  togglePin(agent, cx) {
    const request = this.pendingPins.get(agent.address);
    this.writePin(agent.address, !(request?.visible ? request.pinned : agent.pinned), cx);
  }

  writePin(address, pinned, cx) {
    const request = { pinned, accepted: false, visible: true };
    this.pendingPins.set(address, request);
    this.hovered = null;
    cx.notify();
    // The feedback can expire while an older request still holds up this one.
    cx.timer.after(4000, cx => {
      if (this.pendingPins.get(address) !== request) return;
      request.visible = false;
      if (request.accepted) this.pendingPins.delete(address);
      cx.notify();
    });

    // Use the same core label as terminal.pin, with a result we can check.
    // Serialize clicks on one row so a slow pin cannot overwrite a newer unpin.
    if (this.writingPins.has(address)) return;
    this.writingPins.add(address);
    cx.spawn(async cx => {
      try {
        for (let next = this.pendingPins.get(address); next; next = this.pendingPins.get(address)) {
          let accepted = false;
          try {
            const result = await hc(["label", address, `herdr.pinned=${next.pinned ? "1" : ""}`]);
            accepted = result.code === 0;
          } catch {}
          if (this.pendingPins.get(address) !== next) continue;
          if (accepted && next.visible) next.accepted = true;
          else this.pendingPins.delete(address);
          cx.notify();
          break;
        }
      } finally {
        this.writingPins.delete(address);
      }
    });
  }

  track(list, now) {
    let dirty = false;
    for (const a of list) {
      const status = a.status === "done" ? "idle" : a.status;
      const previous = this.changed[a.address];
      if ((previous?.s ?? previous?.status) === status) continue;
      this.changed[a.address] = { s: status, at: now };
      dirty = true;
    }
    if (!dirty) return;
    const addresses = new Set(list.map(a => a.address));
    for (const [address, entry] of Object.entries(this.changed)) {
      if (!addresses.has(address) && now - entry.at > 30 * 86400000) {
        delete this.changed[address];
      }
    }
    // A fold outlives its agent only as long as the agent's age record does.
    if (this.persist) {
      const choices = helperChoices();
      const stale = Object.keys(choices).filter(a => !addresses.has(a) && !(a in this.changed));
      if (stale.length) { for (const a of stale) delete choices[a]; saveHelperChoices(choices); }
    }
    if (this.persist) localStorage.setItem("agents.changed", JSON.stringify(this.changed));
  }

  row(t, a, { label, detail }, members, now, byPriority, folded, forced) {
    const toggle = (_e, cx) => {
      cx.stop_propagation();
      saveHelperChoices({ ...helperChoices(), [a.address]: !folded });
      cx.notify();
    };
    const duration = age(now - this.changed[a.address].at);
    const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
    const resting = a.status === "idle" && !a.focused;
    // 24 px = the 12 px pixel art at exactly 2x, so it stays crisp; it spans both lines.
    const pic = classIcon(a.address, 24, t, resting);
    // Its hero is still rolling: names flick past where its own will be.
    const dice = rolling(a.address);
    const full = byPriority || a.pinned;
    // Line 2: the session's own title, under the space name. In the combined sidebar the realm row above
    // already says where, so line 1 is the name alone and line 2 the title.
    const title = full ? a.space_name || label : "";
    const sub = full ? detail : detail ?? (/^\d+$/.test(label) ? a.program?.name || label : label);
    const helperStatus = members.reduce((top, kid) => urgency(kid.status) > urgency(top) ? kid.status : top, null);
    const line1 = h_flex().min_w(0).items_center().gap(6)
      .when(dice, el => el.child(div().flex_none().text_size(L() *12.5).text_color(t.accent).frames(reel(a.address), 90)))
      .when(!dice, el => el.child(div().flex_none().text_size(L() *12.5).text_color(resting ? t.muted : t[CLASS_COLORS[classOf(a.address)]] ?? t.foreground).child(nameOf(a.address))))
      .child(div().flex_1().min_w(0).truncate().text_size(L() *12.5).line_height(`${Math.round(L() * 12.5 * 1.1)}px`)
        .text_color(resting ? t.muted : t.foreground).child(title))
      .when(Boolean(machine), el => el.child(div().text_size(L() *10).text_color(t.dim).child(machine)))
      .when(members.length > 0, el => el.child(h_flex().id(`helper-fold-${a.address}`).gap(2).flex_none().items_center()
        .text_size(L() *11.5).text_color(folded ? tone(t, helperStatus) ?? t.dim : t.dim)
        .when(!forced, btn => btn.h(18).px(3).rounded(4).cursor_pointer()
          .hover(s => s.bg(t.hover).text_color(t.foreground))
          .on_click(toggle).tooltip(folded ? "Show helpers" : "Hide helpers"))
        .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11))
        .when(folded, btn => btn.child(String(members.length)))))
      .child(mark(t, a.status, byPriority));
    const line2 = h_flex().min_w(0).items_center().gap(6).text_size(L() *11).line_height(`${Math.round(L() * 11 * 1.1)}px`).text_color(t.dim)
      .child(div().flex_1().min_w(0).truncate().child(dice ? "Rolling this terminal's hero…" : sub ?? ""))
      .child(div().flex_none().child(duration));
    return h_flex().id(`agent-${a.address}`).py(5).px(8).gap(9).rounded(7).flex_none().items_center()
      .when(a.focused, el => el.bg(t.selected))
      .hover(s => s.bg(t.hover)).cursor_pointer()
      .tooltip([dice ? "Rolling a hero" : `${nameOf(a.address)} the ${raceOf(a.address)} ${classOf(a.address)}`, a.space_name, detail, machine, a.waitingOn].filter(Boolean).join(" · "))
      .on_hover((over, cx) => {
        if (over) this.hovered = a.address;
        else if (this.hovered === a.address) this.hovered = null;
        cx.notify();
      })
      .on_click(() => run("pane.focus", { pane: a.pane }))
      .on_mouse_down("right", () => openOverlay({ mod: "dungeon-side", kind: "popup", width: 360, height: 320, props: { menu: "become", address: a.address } }))
      .child(div().id(`agent-icon-${a.address}`).flex_none().child(pic)
        .when(members.length > 0 && !forced, icon => icon.on_click(toggle)))
      .child(v_flex().flex_1().min_w(0).gap(1).child(line1).child(line2));
  }

  // A follower wears its own full-color icon and is called, in its leader's class color, by its leader's word
  // for it ("acolyte"). One that is a session of its own (it wears a hero) also shows that hero's name in its
  // class color, and the realm it works in.
  subRow(t, parent, { terminal: k, status, lines, root }, shown, listed, byPriority) {
    const follower = followerOf(root), lead = CLASS_COLORS[classOf(root)];
    const dice = listed.has(k.address) && rolling(k.address);
    const hero = !dice && Boolean(shared("dungeon.heroes")?.worn?.[k.address]);
    const color = hero ? CLASS_COLORS[classOf(k.address)] : lead;
    const icon = `mods/dungeon-side/followers/${follower}.svg`;
    const pic = dice ? svg(DIE).size(12).flex_none().text_color(t.accent).spin(700) : image(icon).size(12).flex_none();
    const name = (hero && nameOf(k.address)) || k.name || k.template || k.program?.name || k.address;
    // Its realm, when it works in a space other than its leader's.
    const spaceOf = address => { const tab = panes().find(p => p.terminal === address)?.tab; return tab && spaces().find(s => s.tabs.some(c => c.id === tab)); };
    const own = spaceOf(k.address), realm = own && own.id !== spaceOf(root)?.id ? own.name : null;
    const leader = `${nameOf(root)}'s ${follower}`, look = { name, color, icon, leader };
    return h_flex().id(`helper-${parent}-${k.address}`).h(26).pl(28).pr(8).rounded(7).flex_none().items_center()
      .when(k.address === shown, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).cursor_pointer()
      .tooltip(`${leader}: ${name}${k.template ? ` (${k.template})` : ""}${realm ? ` · in ${realm}` : ""}`)
      .on_click(() => listed.has(k.address) ? run("pane.focus", { terminal: k.address }) : peekAt(k.address, look))
      .on_mouse_down("right", () => openOverlay({ mod: "dungeon-side", kind: "popup", width: 300, height: 200,
        props: { menu: "follower", address: k.address, leader: k.parent, look } }))
      .children(lines.map(line => div().self_start().mt(-4).w(9).h(17).mr(4).flex_none()
        .when(Boolean(line), el => el.border_l(1.5).border_color(t.input))
        .when(line === "└" || line === "├", el => el.border_b(1.5).rounded_bl(6))))
      .child(div().mr(8).child(pic))
      .child(div().flex_none().mr(6).text_color(t[lead] ?? t.dim).child(follower))
      .child(div().flex_none().mr(6).truncate().text_color(hero ? t[color] ?? t.foreground : dice ? t.accent : k.address === shown ? t.foreground : t.muted)
        .map(el => dice ? el.frames(reel(k.address), 90) : el.child(name)))
      .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(realm ?? ""))
      .child(mark(t, status, byPriority));
  }

  // What both sidebars need: the agents (with "watching"), their helper trees and each one's status
  // including its helpers'. `nested`: helpers that are agents too, drawn under their leader.
  context() {
    const all = terminals();
    if (this.persist) this.restorePins(all);
    const reports = new Map(all.map(k => [k.address, k.report?.msg]));
    const list = agents().map(agent => {
      const request = this.pendingPins.get(agent.address);
      if (!request?.visible) return agent;
      if (request.accepted && agent.pinned === request.pinned) {
        this.pendingPins.delete(agent.address);
        return agent;
      }
      return { ...agent, pinned: request.pinned };
    }).map(agent => {
      // Dungeon: working, but only waiting on a monitor or background task -> on watch.
      const msg = reports.get(agent.address) ?? "";
      return agent.status === "working" && WAITING.test(msg) ? { ...agent, status: "watching", waitingOn: msg } : agent;
    });
    const listed = new Map(list.map(a => [a.address, a.status]));
    const families = new Map();
    for (const k of all) {
      if (!k.parent || k.state !== "live") continue;
      if (!families.has(k.parent)) families.set(k.parent, []);
      families.get(k.parent).push(k);
    }
    const tree = (parent, lead = [], root = parent) => {
      const members = families.get(parent) ?? [];
      return members.flatMap((k, i) => {
        const last = i === members.length - 1;
        const status = listed.get(k.address) ?? (k.status === "error" ? "blocked" : k.status === "done" ? "idle" : k.status);
        return [{ terminal: k, status, lines: [...lead, last ? "└" : "├"], root }, ...tree(k.address, [...lead, last ? "" : "│"], root)];
      });
    };
    const helpers = new Map(list.map(a => [a.address, tree(a.address)]));
    const nested = new Set([...helpers.values()].flatMap(ks => ks.map(k => k.terminal.address)));
    const status = a => [a.status, ...helpers.get(a.address).map(k => k.status === "done" ? "idle" : k.status)]
      .reduce((top, next) => urgency(next) > urgency(top) ? next : top, null);
    const now = Date.now();
    this.track(list, now);
    return { list, listed, helpers, nested, status, now };
  }

  // A leader's row and, unless folded, its followers' rows. `full`: line 1 is the space, line 2 the title.
  members(t, ctx, a, titles, shown, full) {
    const kids = ctx.helpers.get(a.address);
    const forced = kids.some(k => k.status === "blocked");
    // Until the person chooses, the layout's option decides; a helper that needs you always shows.
    const folded = (helperChoices()[a.address] ?? layoutOptions().helpers === "folded") && !forced;
    return [this.row(t, a, titles.get(a.address), kids, ctx.now, full, folded, forced),
      ...(folded ? [] : kids.map(k => this.subRow(t, a.address, k, shown, ctx.listed, full)))];
  }

  rows(t, rail) {
    const ctx = this.context(), { list, nested, status } = ctx;
    const top = list.filter(a => rail || a.pinned || !nested.has(a.address)).map(a => ({ agent: a, state: status(a) }));
    // Guild Hall: always by urgency, then grouped under quests (no pins, no grouping by space).
    const byPriority = true;
    top.sort((a, b) => urgency(b.state) - urgency(a.state)
      || this.changed[b.agent.address].at - this.changed[a.agent.address].at
      || b.agent.seq - a.agent.seq);
    const ordered = top;
    setAgentOrder(ordered.map(({ agent }) => agent.address));
    // A fixed cell centered in the rail: the rail is wider where window buttons sit above it.
    if (rail) return ordered.map(({ agent: a }, i) => h_flex().flex_none().justify_center().child(h_flex().id(`agent-${a.address}`).w(36).h(26).px(1).gap(3)
      .rounded(6).flex_none().items_center().when(a.focused, el => el.bg(t.selected)).hover(s => s.bg(t.hover))
      .tooltip(`${a.space_name} · ${a.tab_name}`).on_click(() => run("pane.focus", { pane: a.pane }))
      .child(h_flex().flex_1().min_w(0).justify_end().child(classIcon(a.address, 12, t, a.status === "idle" && !a.focused)))
      .child(mark(t, a.status, true, true))));

    const titles = labelsFor(ordered.map(({ agent }) => agent));
    const shown = focused()?.agent;
    // One group per quest, the Tavern for members on none. The list is already by urgency, so the
    // groups come out in order of their most urgent member.
    const questOf = questsFor(ordered.map(({ agent }) => agent), titles);
    const byGroup = new Map();
    for (const item of ordered) {
      const q = questOf.get(item.agent.address);
      const id = q ? `quest-${q.id}` : "tavern";
      if (!byGroup.has(id)) byGroup.set(id, { id, quest: q, members: [], state: item.state ?? "idle" });
      byGroup.get(id).members.push(item);
    }
    return [...byGroup.values()].map(({ id, quest: q, members, state }, gi) => {
      const open = !this.folded.has(id);
      const urgent = state === "blocked";
      const name = q ? q.ticket ?? `PR ${q.pr}` : "Tavern";
      const note = q ? (q.bounty && q.ticket ? `PR ${q.pr}` : q.title) : "no quest";
      const header = h_flex().id(`agent-section-${id}`).h(28).px(8).gap(7).flex_none().items_center().text_size(L() *13.5)
        .rounded(7).hover(s => s.bg(t.hover)).cursor_pointer()
        .tooltip(q ? (q.bounty ? `Bounty: review PR ${q.pr}${q.ticket ? ` for ${q.ticket}` : ""}` : `Quest: ${q.ticket}`) : "Tavern: party members on no ticket")
        .on_click((_e, cx) => { if (open) this.folded.add(id); else this.folded.delete(id); cx.notify(); })
        .child(svg(`mods/dungeon-side/realms/${q ? (q.bounty ? "raid" : "quest") : "tavern"}.svg`).size(16).flex_none()
          .text_color(urgent ? t.blocked : q?.bounty ? t.ansi15 : q ? t.ansi3 : t.dim))
        .child(div().flex_none().font_medium().text_color(urgent ? t.blocked : t.foreground).child(name))
        .when(Boolean(note), el => el.child(div().min_w(0).truncate().text_size(L() *11.5).text_color(t.dim).child(note)))
        .child(div().flex_1())
        .when(!open, el => el.child(div().text_color(t.dim).child(String(members.length))).when(state !== "idle", el => el.child(mark(t, state, true))))
        .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(13).flex_none().text_color(t.dim));
      // A quest is a block: a rule above it (after the first), its members on a thread under the header.
      const rows = open ? members.flatMap(({ agent: a }) => this.members(t, ctx, a, titles, shown, byPriority)) : [];
      return v_flex().id(`quest-group-${id}`).flex_none().pt(4).pb(2)
        .when(gi > 0, el => el.mt(4).border_t(1).border_color(t.border))
        .child(header)
        .when(rows.length > 0, el => el.child(v_flex().ml(15).pl(2).border_l(1).border_color(t.border).children(rows)));
    });
  }
}
