// The combined sidebar (layout option "Sidebar: Combined"): one tree instead of Realms over Party.
// Realm (a repo's main checkout, its hall) → its quests (worktrees) → on each row, the party members whose
// checkout it is → their followers. Built from the realm list (spaces.js) and the party list (agents.js):
// the realm list draws its rows as usual, and these hooks put the leaders under them. A worktree row is
// named by its quest (ticket and title) when its members are on one. Realms keep the space order, which
// dragging a realm row changes (spaces.js row, space.move). A space outside any repo is a Tavern. Followers stay under their leader wherever they work (their row says where).
import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { focused, setAgentOrder, shared } from "herdr";
import { labelsFor, setHelperFolds, urgency } from "./agents.js";
import { questsFor } from "./quests.js";
import { L } from "./sidebar.js";

// The realm list's rows (a realm's row, then its worktree rows) -> the same rows in the same order, worktree
// rows carrying their members' quest.
export function arrange(rows, membersOf, questOf) {
  return rows.map(r => {
    const quest = (r.g?.linked || r.visit) && membersOf(r).map(questOf).find(Boolean);
    return quest ? { ...r, quest } : r;
  });
}

// A worktree row whose sessions are all followers: their lines under the leader already name it, so it goes.
// A row with no sessions at all stays (a fresh space, a shell).
export const dropFollowerRows = (rows, sessionsIn, isFollower) =>
  rows.filter(r => { const all = r.tree && !r.visit ? sessionsIn(r) : []; return !all.length || !all.every(isFollower); });

// A row's fold key: its space, or a visitor row's worktree folder.
export const foldKey = r => r.visit ? `visit:${r.g?.top}` : r.w?.id ?? r.id;
// Folding: a folded realm row drops its worktree rows and carries them as `inside`; every realm row says how
// many worktree rows it heads (`kids`), so it knows it can fold even when they're hidden.
export function fold(rows, isFolded) {
  const out = [];
  let head = null;
  for (const r of rows) {
    if (r.tree && head) {
      head.kids++;
      if (isFolded(foldKey(head))) { head.inside.push(r); continue; }
    }
    if (!r.tree) head = { ...r, kids: 0, inside: [] };
    out.push(r.tree ? r : head);
  }
  return out;
}

// The view menu (menus.js "realm-view"): fold everything at once, and show only the party members in some
// states, or in their state for some time. The menu is another copy of this mod, so both go through shared
// state: the filter as "realms.filter" ({states, age}), a fold-all as "realms.do" ({action, n}).
export const STATES = [["blocked", "Needs you"], ["done", "Done"], ["working", "Working"], ["watching", "On watch"], ["idle", "Idle"]];
export const AGES = [["any", "Any"], ["fresh", "<10m"], ["30m", "30m+"], ["2h", "2h+"], ["1d", "1d+"]];
// Negative: at most that long (fresh); positive: at least.
const AGE_MS = { fresh: -600000, "30m": 1800000, "2h": 7200000, "1d": 86400000 };
export const filterOf = v => ({
  states: Array.isArray(v?.states) ? v.states.filter(s => STATES.some(([k]) => k === s)) : [],
  age: v?.age in AGE_MS ? v.age : "any",
});
export const filtering = f => f.states.length > 0 || f.age !== "any";
export const filterText = f => [...STATES.filter(([s]) => f.states.includes(s)).map(([, l]) => l),
  ...(f.age !== "any" ? [AGES.find(([a]) => a === f.age)[1]] : [])].join(" · ");
// status: a member's, its followers' counted; since: when its own state last changed (null: unknown).
export function passes(f, status, since, now) {
  if (f.states.length && !f.states.includes(status)) return false;
  const limit = AGE_MS[f.age];
  if (limit === undefined) return true;
  if (since == null) return false;
  return limit < 0 ? now - since < -limit : now - since >= limit;
}
// Under a filter: the worktree rows with a member left, and the realm rows that hold one or head one.
export function filterRows(rows, has) {
  const out = [];
  let group = [];
  const flush = () => {
    if (group.some(has)) out.push(...group.filter((r, i) => (i === 0 && !r.tree) || has(r)));
    group = [];
  };
  for (const r of rows) { if (!r.tree) flush(); group.push(r); }
  flush();
  return out;
}
// A fold-all: realms folds every realm row, quests every worktree row (on top of what's folded); open, none.
export function foldAll(action, rows, folds) {
  if (action === "open") return new Set();
  const out = new Set(folds);
  if (action === "realms" || action === "quests") for (const r of rows) if (r.tree === (action === "quests")) out.add(foldKey(r));
  return out;
}

export function realmRows(spacesList, agentList, t, sp) {
  const ctx = agentList.context();
  const leaders = ctx.list.filter(a => !ctx.nested.has(a.address));
  const byAddress = new Map(leaders.map(a => [a.address, a]));
  const titles = labelsFor(leaders), quests = questsFor(leaders, titles), shown = focused()?.agent;
  const filter = filterOf(shared("realms.filter")), on = filtering(filter);
  const since = a => byAddress.get(a)?.since ?? agentList.changed[a]?.at ?? null;
  const passing = a => !on || passes(filter, ctx.status(byAddress.get(a)), since(a), ctx.now);
  const membersOf = r => (r.visit ? r.visit.agents : spacesList.party?.get(r.w.id) ?? []).filter(a => byAddress.has(a) && passing(a));
  const drawn = [];
  const thread = (el, ml, addresses) => addresses.length ? el.child(v_flex().ml(ml).pl(2).border_l(1).border_color(t.border)
    .children(addresses.flatMap(a => agentList.members(t, ctx, byAddress.get(a), titles, shown, false)))) : el;

  // Folds (realm rows and worktree rows; a leader's followers fold in agents.js), kept across restarts.
  if (!spacesList.realmFolds) try { spacesList.realmFolds = new Set(JSON.parse(localStorage.getItem("realms.folded") ?? "[]")); } catch { spacesList.realmFolds = new Set(); }
  const folds = spacesList.realmFolds;
  const status = a => ctx.status(byAddress.get(a));
  // A fold-all the menu asked for since this copy last looked (one from before it started is old news).
  const asked = shared("realms.do");
  if (spacesList.seenDo === undefined) spacesList.seenDo = asked?.n ?? 0;
  const order = asked?.n && asked.n !== spacesList.seenDo ? asked.action : null;
  if (order) spacesList.seenDo = asked.n;
  if (order === "followers" || order === "open")
    setHelperFolds(leaders.filter(a => ctx.helpers.get(a.address)?.length).map(a => a.address), order === "followers");
  if (order === "open" && spacesList.folded.size) { spacesList.folded.clear(); spacesList.save("machines.folded", []); }
  spacesList.arrange = rows => {
    const kept = dropFollowerRows(rows, r => spacesList.party?.get(r.w.id) ?? [], a => ctx.nested.has(a));
    if (order === "open" || order === "realms" || order === "quests") {
      spacesList.realmFolds = foldAll(order, kept, folds);
      localStorage.setItem("realms.folded", JSON.stringify([...spacesList.realmFolds]));
    }
    const named = arrange(kept, membersOf, a => quests.get(a));
    return fold(on ? filterRows(named, r => membersOf(r).length > 0) : named, k => spacesList.realmFolds.has(k));
  };
  spacesList.compose = (r, el) => {
    const folds = spacesList.realmFolds, members = membersOf(r), key = foldKey(r), folded = folds.has(key);
    const hidden = folded ? [...members, ...(r.inside ?? []).flatMap(membersOf)] : [];
    // Folded sessions still count for agent.next/prev, in tree order, and stay out of the Tavern.
    drawn.push(...members, ...(r.inside ?? []).flatMap(membersOf));
    if (!members.length && !r.kids) return thread(v_flex().flex_none().child(el), 0, []);
    const worst = hidden.map(status).sort((a, b) => urgency(b) - urgency(a))[0];
    const color = worst && worst !== "idle" ? (worst === "watching" ? t.ansi6 : t[worst] ?? t.dim) : t.dim;
    const toggle = h_flex().id(`realm-fold-${key}`).flex_none().gap(2).px(4).items_center().rounded(4).cursor_pointer()
      .text_size(L() * 11.5).text_color(color).hover(s => s.bg(t.hover).text_color(t.foreground))
      .tooltip(folded ? "Show" : r.tree ? "Hide its party" : "Hide its quests and party")
      .on_click((_e, cx) => {
        folded ? folds.delete(key) : folds.add(key);
        localStorage.setItem("realms.folded", JSON.stringify([...folds]));
        cx.notify();
      })
      .when(folded && hidden.length > 0, b => b.child(String(hidden.length)))
      .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11));
    const line = h_flex().flex_none().items_center().child(div().flex_1().min_w(0).child(el)).child(toggle);
    return thread(v_flex().flex_none().child(line), r.tree ? 30 : 15, folded ? [] : members);
  };
  const rows = spacesList.rows(t, false, sp);

  // Leaders no shown row holds (a space still loading, or no pane): the Tavern, at the end.
  // Under a filter, the members it hides still take part in agent.next/prev, after the shown ones.
  const placed = new Set(drawn), rest = leaders.map(a => a.address).filter(a => !placed.has(a));
  const left = rest.filter(passing);
  setAgentOrder([...drawn, ...left, ...rest.filter(a => !passing(a))]);
  if (on && !drawn.length && !left.length) return [...rows, div().px(8).py(6).text_size(L() * 12).text_color(t.dim)
    .child("No party member matches the filter.")];
  if (!left.length) return rows;
  const tavern = h_flex().id("realm-tavern").h(28).px(8).gap(9).flex_none().items_center().text_color(t.muted)
    .tooltip("Tavern: party members no realm row holds")
    .child(svg("mods/dungeon-side/realms/tavern.svg").size(16).flex_none().text_color(t.dim)).child("Tavern");
  return [...rows, thread(v_flex().flex_none().mt(4).border_t(1).border_color(t.border).child(tavern), 15, left)];
}
