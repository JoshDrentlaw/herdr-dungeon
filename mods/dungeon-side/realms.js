// The combined sidebar (layout option "Sidebar: Combined"): one tree instead of Realms over Party.
// Realm (a repo's main checkout, its hall) → its quests (worktrees) → on each row, the party members whose
// checkout it is → their followers. Built from the realm list (spaces.js) and the party list (agents.js):
// the realm list draws its rows as usual, and these hooks put the leaders under them. A worktree row is
// named by its quest (ticket and title) when its members are on one. Realm groups sort by their most
// urgent member, so a session that needs you brings its whole realm to the top. A space outside any repo
// is a Tavern. Followers stay under their leader wherever they work (their row says where).
import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { focused, setAgentOrder } from "herdr";
import { labelsFor, urgency } from "./agents.js";
import { questsFor } from "./quests.js";
import { L } from "./sidebar.js";

// The realm list's rows (a realm's row, then its worktree rows) -> the same rows, realm groups sorted by their
// most urgent member, and worktree rows carrying their members' quest. Stable: equal realms keep space order.
export function arrange(rows, membersOf, questOf, urgencyOf) {
  const groups = [];
  for (const r of rows) {
    if (!r.tree || !groups.length) groups.push({ rows: [], top: 0 });
    const g = groups[groups.length - 1], members = membersOf(r);
    const quest = (r.g?.linked || r.visit) && members.map(questOf).find(Boolean);
    g.rows.push(quest ? { ...r, quest } : r);
    for (const a of members) g.top = Math.max(g.top, urgencyOf(a));
  }
  return groups.sort((a, b) => b.top - a.top).flatMap(g => g.rows);
}

export function realmRows(spacesList, agentList, t, sp) {
  const ctx = agentList.context();
  const leaders = ctx.list.filter(a => !ctx.nested.has(a.address));
  const byAddress = new Map(leaders.map(a => [a.address, a]));
  const titles = labelsFor(leaders), quests = questsFor(leaders, titles), shown = focused()?.agent;
  const membersOf = r => (r.visit ? r.visit.agents : spacesList.party?.get(r.w.id) ?? []).filter(a => byAddress.has(a));
  const drawn = [];
  const thread = (el, ml, addresses) => addresses.length ? el.child(v_flex().ml(ml).pl(2).border_l(1).border_color(t.border)
    .children(addresses.flatMap(a => agentList.members(t, ctx, byAddress.get(a), titles, shown, false)))) : el;

  spacesList.arrange = rows => arrange(rows, membersOf, a => quests.get(a), a => urgency(ctx.status(byAddress.get(a))));
  spacesList.compose = (r, el) => {
    const members = membersOf(r);
    drawn.push(...members);
    return thread(v_flex().flex_none().child(el), r.tree ? 30 : 15, members);
  };
  const rows = spacesList.rows(t, false, sp);

  // Leaders no shown row holds (a space still loading, or no pane): the Tavern, at the end.
  const placed = new Set(drawn), left = leaders.map(a => a.address).filter(a => !placed.has(a));
  setAgentOrder([...drawn, ...left]);
  if (!left.length) return rows;
  const tavern = h_flex().id("realm-tavern").h(28).px(8).gap(9).flex_none().items_center().text_color(t.muted)
    .tooltip("Tavern: party members no realm row holds")
    .child(svg("mods/dungeon-side/realms/tavern.svg").size(16).flex_none().text_color(t.dim)).child("Tavern");
  return [...rows, thread(v_flex().flex_none().mt(4).border_t(1).border_color(t.border).child(tavern), 15, left)];
}
