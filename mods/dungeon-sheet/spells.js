// The spellbook's words, from the status line's spells: [{ kind: "skill" | "summon", name, n, casts: [{ at (epoch
// seconds), on, out, you }] }], the last cast first. A session that hasn't redrawn its status line since an update has no casts.
export const age = ms => { const m = Math.floor(ms / 60000); return m < 1 ? "<1m" : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`; };

// ponytail: a summon killed with its session never reports back, so after 2 hours it no longer counts as out.
const LOST = 2 * 3600;

// `awake`: is the session working or waiting; a resting one has nobody out. now: ms.
// "ponytail:ponytail" shows as /ponytail, "sentry:sentry-debug-issue" as /sentry-debug-issue.
export function spellView(sp, awake, now) {
  const summon = sp.kind === "summon", casts = sp.casts ?? [], since = c => age(now - c.at * 1000);
  const away = c => Boolean(awake && c.out && now / 1000 - c.at < LOST);
  const out = casts.filter(away), last = casts[0];
  return {
    name: summon ? sp.name.charAt(0).toUpperCase() + sp.name.slice(1) : `/${sp.name.split(":").pop()}`,
    count: sp.n > 1 ? `×${sp.n}` : "",
    out: out.length > 0,
    // Whether the person asked for the last cast, or the agent cast it by itself.
    you: Boolean(last?.you),
    // Out: how long the first of them has been away.
    when: out.length ? `out ${since(out[out.length - 1])}` : last?.at ? since(last) : "",
    tip: [`${summon ? "Summoned" : "Cast"} ${sp.name} ×${sp.n}`,
      ...casts.filter(c => c.at).map(c => `${away(c) ? `out ${since(c)}` : `${since(c)} ago`}${c.you ? ", by you" : ""}${c.on ? `: ${c.on}` : ""}`)].join("\n"),
  };
}
