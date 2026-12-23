// The Temple's data, from the temple hook: an executable ~/.config/herdr-app/temple that knows your own review
// setup. The mod only knows this format. `temple` prints JSON:
//   { "agent": "house",       the healer: a Claude agent; the hero bonded to it (/recruit) is drawn
//     "up": true, "max": 2,   is whatever runs the reviews alive; how many it runs at once (optional)
//     "patients": [{ "id": "PR 12", "title", "by", "url", "cost" (dollars),
//        "state": "treating" | "needs" | "waiting" | "watching" | "discharged",
//        "note": "one plain line", "since", "until" (epoch seconds; until: a countdown),
//        "visits": [{ "at", "verdict": "approved" | "changes" | "deferred" | "none", "summary",
//                     "flag": true if it has a message for you, "report": any key }] }] }   oldest visit first
// and `temple report <key>` prints that visit's report as Markdown.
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

export const flagged = p => p.visits.some(v => v.flag);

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
