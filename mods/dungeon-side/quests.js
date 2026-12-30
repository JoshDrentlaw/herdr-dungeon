// Guild Hall: quests. A quest is a ticket (ABC-8558) a party member is working on, found in its branch,
// title, tab or space name. A review (PR 11167, a wt-review-* space) is a bounty. The Party list
// (agents.js) groups the roster under its quests; a member with none is in the Tavern.
import { appHome, exec, setShared, shared } from "herdr";

const TICKET = /\b([A-Z][A-Z0-9]+-\d+)\b/g;
// ponytail: a deny list for look-alikes in titles; add to it when another one shows up as a quest.
const NOT_TICKET = /^(UTF|ISO|SHA|GPT|RFC|MD|HTTP|TLS|IPV)\d*-/;
export const ticketIn = s => [...(s ?? "").matchAll(TICKET)].map(m => m[1]).find(k => !NOT_TICKET.test(k));
const PR = /\bPR[ #-]?(\d+)\b|review-(\d+)\b/i;
// A branch's words after its type and ticket (feature/ABC-8746-fix-login → "fix login"); "" if it names no ticket.
export const branchWords = b => /^(?:.*\/)?[a-z][a-z0-9]+-\d+[-_]?(.*)$/i.exec(b ?? "")?.[1].replace(/[-_]+/g, " ").trim() ?? "";

// agents + their labels (labelsFor) -> Map(address -> quest). Members of one ticket share the quest object.
export function questsFor(list, labels) {
  const xp = shared("dungeon.xp") ?? {};
  const byId = new Map(), out = new Map();
  for (const a of list) {
    const label = labels.get(a.address)?.label ?? "";
    const branch = xp[a.address]?.branch ?? "";
    const texts = [branch, label, a.title, a.tab_name, a.space_name].filter(Boolean);
    // Branches can be lower case (feature/abc-1234); titles and names are matched upper case only, so "wt-8558" isn't one.
    const ticket = texts.map(ticketIn).find(Boolean) ?? ticketIn(/\b[a-z][a-z0-9]+-\d+\b/.exec(branch)?.[0]?.toUpperCase());
    const pr = texts.map(s => PR.exec(s)).find(Boolean);
    const prNumber = pr && (pr[1] ?? pr[2]);
    if (!ticket && !prNumber) continue;
    const id = ticket ?? `PR ${prNumber}`;
    const q = byId.get(id) ?? { id, ticket, pr: prNumber, title: "" };
    q.pr ??= prNumber;
    q.bounty = Boolean(q.pr);
    // What the quest is about, never the session's own name (that's under its hero): the quest hook's answer,
    // else the branch's words.
    q.title ||= shared("dungeon.quests")?.[id]?.title || branchWords(branch);
    byId.set(id, q);
    out.set(a.address, q);
  }
  return out;
}

// The quest hook: an executable ~/.config/herdr-app/quest, called as `quest ABC-8746` (or `quest "PR 11167"`)
// in a member's folder, prints the quest's title on its first line (examples in quests/). Each id is asked at
// most every 10 minutes and the answers are shared (dungeon.quests), so every copy shows them.
// ids: Map(id -> folder). No hook, or a failing one, just leaves the branch's words.
const ASK_EVERY = 10 * 60 * 1000, FORGET = 24 * 60 * 60 * 1000;
// ponytail: module state on purpose, so the Party and Realms copies don't both ask for one id.
const asking = new Set();
// A hook that failed or had nothing to say keeps the title it gave before.
export const answer = (title, before, now) => ({ title: title || before?.title || "", at: now });
export async function askQuests(ids, now = Date.now()) {
  const known = shared("dungeon.quests") ?? {}, got = {};
  for (const [id, cwd] of ids) {
    if (asking.has(id) || now - (known[id]?.at ?? 0) < ASK_EVERY) continue;
    asking.add(id);
    let title = "";
    try { const r = await exec(`${appHome()}/quest`, [id], { cwd: cwd ?? undefined, timeout: 15000 }); if (r.code === 0) title = r.stdout.split("\n")[0].trim(); } catch {}
    got[id] = answer(title, known[id], now);
    asking.delete(id);
  }
  if (!Object.keys(got).length) return;
  const all = { ...shared("dungeon.quests"), ...got };
  for (const id of Object.keys(all)) if (now - all[id].at > FORGET) delete all[id];
  setShared("dungeon.quests", all);
}
