// Guild Hall: quests. A quest is a ticket (MOSS-8558) a party member is working on, found in its branch,
// title, tab or space name. A review (PR 11167, a wt-review-* space) is a bounty. The Party list
// (agents.js) groups the roster under its quests; a member with none is in the Tavern.
import { shared } from "herdr";

const TICKET = /\b([A-Z][A-Z0-9]+-\d+)\b/g;
// ponytail: a deny list for look-alikes in titles; add to it when another one shows up as a quest.
const NOT_TICKET = /^(UTF|ISO|SHA|GPT|RFC|MD|HTTP|TLS|IPV)\d*-/;
export const ticketIn = s => [...(s ?? "").matchAll(TICKET)].map(m => m[1]).find(k => !NOT_TICKET.test(k));
const PR = /\bPR[ #-]?(\d+)\b|review-(\d+)\b/i;

// agents + their labels (labelsFor) -> Map(address -> quest). Members of one ticket share the quest object.
export function questsFor(list, labels) {
  const xp = shared("dungeon.xp") ?? {};
  const byId = new Map(), out = new Map();
  for (const a of list) {
    const label = labels.get(a.address)?.label ?? "";
    const branch = xp[a.address]?.branch ?? "";
    const texts = [branch, label, a.title, a.tab_name, a.space_name].filter(Boolean);
    // Branches can be lower case (feature/moss-1234); titles and names are matched upper case only, so "wt-8558" isn't one.
    const ticket = texts.map(ticketIn).find(Boolean) ?? ticketIn(/\b[a-z][a-z0-9]+-\d+\b/.exec(branch)?.[0]?.toUpperCase());
    const pr = texts.map(s => PR.exec(s)).find(Boolean);
    const prNumber = pr && (pr[1] ?? pr[2]);
    if (!ticket && !prNumber) continue;
    const id = ticket ?? `PR ${prNumber}`;
    const q = byId.get(id) ?? { id, ticket, pr: prNumber, title: "" };
    q.pr ??= prNumber;
    q.bounty = Boolean(q.pr);
    // The session's own words, without the ticket and PR it names.
    const words = label.replace(ticket ?? "\0", "").replace(PR, "").replace(/^[\s·:|-]+|[\s·:|-]+$/g, "").replace(/\s*·\s*·\s*/g, " · ");
    if (!q.title && !q.bounty && words && words.toLowerCase() !== (a.space_name ?? "").toLowerCase()) q.title = words;
    byId.set(id, q);
    out.set(a.address, q);
  }
  return out;
}
