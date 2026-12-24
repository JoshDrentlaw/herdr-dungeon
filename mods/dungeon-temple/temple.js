// The Temple's data, from the temple hook: an executable ~/.config/herdr-app/temple that knows your own review
// setup. The mod only knows this format. `temple` prints JSON:
//   { "agent": "house",       the healer: a Claude agent; the hero bonded to it (/recruit) is drawn
//     "up": true, "max": 2,   is whatever runs the reviews alive; how many it runs at once (optional)
//     "patients": [{ "id": "PR 12", "title", "by", "url", "cost" (dollars),
//        "state": "treating" | "needs" | "waiting" | "watching" | "discharged",
//        "note": "one plain line", "since", "until" (epoch seconds; until: a countdown),
//        "visits": [{ "at", "verdict": "approved" | "changes" | "deferred" | "none", "summary",
//                     "flag": true if it has a message for you, "report": any key }],   oldest visit first
//        "steps": true if `temple steps` knows this case (optional),
//        "session": "free" (you can take it over) | "open" (you have it, open) | "held" (you have it, not open)
//                   | null (optional) }] }
// `temple report <key>` prints that visit's report as Markdown.
// Only if you use "steps":   `temple steps <id>` prints [{ "at", "kind": "say" | "do", "text" }], oldest first.
// Only if you use "session": `temple take <id>` keeps your automation off the case and prints how to open its
//   session, { "folder", "argv" }; `temple back <id>` hands it back. Either may refuse: exit 1, the reason on stderr.
export const ROOMS = [
  { state: "treating", name: "At the Altar", what: "being reviewed now", empty: "The altar is empty" },
  { state: "needs", name: "Calls for You", what: "needs you", empty: "Nobody needs you" },
  { state: "waiting", name: "Awaiting Omens", what: "waiting its turn or on others", empty: "Nobody is waiting" },
  { state: "watching", name: "Sanctuary", what: "reviewed, being watched", empty: "The beds are free" },
];

// The board as the mod draws it, or an Error saying what's wrong with the hook's answer.
export function parseBoard(text) {
  let b;
  try { b = JSON.parse(text); } catch { return new Error("The temple hook didn't print JSON"); }
  if (!Array.isArray(b?.patients)) return new Error("The temple hook's answer has no patients list");
  return { ...b, patients: b.patients.filter(p => p?.id).map(p => ({ ...p, id: String(p.id), visits: Array.isArray(p.visits) ? p.visits : [] })) };
}

// Longest waiting first in a room; the newest first among the discharged. A state the mod doesn't know
// goes to "needs", so a case never drops off the board.
export const roomOf = p => p.state === "discharged" || ROOMS.some(r => r.state === p.state) ? p.state : "needs";
export const inRoom = (board, state) => board.patients.filter(p => roomOf(p) === state)
  .sort((a, b) => (state === "discharged" ? -1 : 1) * ((a.since ?? 0) - (b.since ?? 0)));

// The case shown when none is picked, or the picked one left the board: the first in room order.
export const shownCase = (board, picked) => board.patients.find(p => p.id === picked)
  ?? [...ROOMS.map(r => r.state), "discharged"].map(s => inRoom(board, s)[0]).find(Boolean) ?? null;

// What the chart shows: a picked visit or "steps"; else the steps while it's being treated, else the last visit.
export const shownView = (p, picked) => (picked === "steps" && p.steps) || p.visits.some(v => v.report === picked) ? picked
  : p.steps && (p.state === "treating" || !p.visits.length) ? "steps" : p.visits[p.visits.length - 1]?.report ?? null;

// What you've read (shared "temple.seen"): { base: when this began, at: { case id: when you last clicked it },
// opened: { report key: 1 } }. Anything before base counts as read.
// A case is unread when a visit ended, or it left, since you last clicked it; a new one until you first do.
export const unread = (p, seen) => {
  const at = seen.at[p.id], last = p.visits[p.visits.length - 1]?.at;
  if (last === undefined && p.state !== "discharged") return at === undefined && p.since > seen.base;
  return Math.max(last ?? 0, p.state === "discharged" ? p.since : 0) > (at ?? seen.base);
};

// A visit's message still stands until you open that visit. "Changes requested" also ends with a later approval.
export const stands = (p, v, seen) => Boolean(v.flag) && v.at > seen.base && !seen.opened[v.report]
  && !(v.verdict === "changes" && p.visits.some(x => x.at > v.at && x.verdict === "approved"));
export const flagged = (p, seen) => p.visits.some(v => stands(p, v, seen));

// seen after clicking these cases (and opening one report), without what left the board.
export const read = (seen, board, ids, report, now) => {
  const keep = (map, keys) => Object.fromEntries(keys.filter(k => k in map).map(k => [k, map[k]]));
  const at = { ...seen.at, ...Object.fromEntries(ids.map(id => [id, now])) }, opened = report ? { ...seen.opened, [report]: 1 } : seen.opened;
  return { base: seen.base, at: keep(at, board.patients.map(p => p.id)), opened: keep(opened, board.patients.flatMap(p => p.visits.map(v => v.report))) };
};

// The beds in a room this wide: k, how big they're drawn (3x while they fit side by side, else 2x), and whether
// the row fits then; if not, it scrolls. A bed is 24 wide, but never narrower than its label; the gap is 6.
export const LABEL = 58;
export function bedRow(n, width) {
  const fits = k => n * (Math.max(24 * k, LABEL) + 6) - 6 <= width;
  const k = fits(3) ? 3 : 2;
  return { k, fits: fits(k) };
}
// A case whose last word was an approval wears the halo. A held verdict or a visit without one changes nothing.
export const blessed = p => p.visits.filter(v => v.verdict === "approved" || v.verdict === "changes").pop()?.verdict === "approved";

export const span = sec => {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60);
  return m < 1 ? `${sec}s` : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 1440)}d`;
};
// "in 12m" for a countdown, else how long it has been in its room.
export const clock = (p, now) => p.until ? (p.until > now ? `in ${span(p.until - now)}` : "any moment") : p.since ? span(now - p.since) : "";

// A report cut at its headings, to draw them as section titles: [{ title, body }], title "" for what comes before
// the first. A heading is "## Findings", or a line that starts with a short bold label ("**Findings:** none").
export function sections(md) {
  const out = [{ title: "", body: [] }];
  let fenced = false;
  for (const line of md.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const h = !fenced && (/^#{1,6} +(.+?)[ #]*$/.exec(line) ?? /^\*\*([^*]{1,40}):\*\* *(.*)$/.exec(line));
    if (h) out.push({ title: h[1].replace(/[*`]/g, ""), body: h[2] ? [h[2][0].toUpperCase() + h[2].slice(1)] : [] });
    else out[out.length - 1].body.push(line);
  }
  return out.map(s => ({ title: s.title, body: s.body.join("\n").trim() })).filter(s => s.title || s.body);
}

// Where the bold phrases are, as [start, end) offsets.
export const bolds = md => [...md.matchAll(/\*\*[^*\n]+\*\*/g)].map(m => [m.index, m.index + m[0].length]);
