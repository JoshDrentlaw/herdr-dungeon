// Dungeon: reads Claude Code's permission menu off the bottom of a terminal's text.
// Returns { kind, request, detail, yes, no } only when the screen ends in a plain
// Yes/No menu whose request is one short line; anything else returns null, and the
// toast just offers "go there".

// ponytail: a character count stands in for measuring text; the toast fits about this many.
export const FITS = 24;

const RULE = /^\s*[─━]{10,}\s*$/;
const DASHES = /^[╌┄-]{10,}$/;
const OPTION = /^\s*(?:❯\s*)?(\d)\.\s+(.+?)\s*$/;
const bare = line => line.replace(/^\s*[│|]\s?/, "").replace(/\s*[│|]\s*$/, "").trim();

export function permission(screen) {
  const lines = String(screen ?? "").replace(/\s+$/, "").split("\n").slice(-40);
  const q = lines.findLastIndex(l => /^Do you want to .+\?$/.test(bare(l)));
  if (q < 0) return null;

  const options = [];
  let after = 0;
  for (const l of lines.slice(q + 1)) {
    const m = OPTION.exec(bare(l));
    if (m) { options.push({ key: m[1], label: m[2] }); after = 0; }
    else if (bare(l)) after++;
  }
  // The menu must be the last thing on screen (a footer line or two at most).
  if (after > 3) return null;
  const yes = options.find(o => /^Yes$/i.test(o.label));
  const no = options.find(o => /^No\b/i.test(o.label));
  if (!yes || !no) return null;

  const top = lines.slice(0, q).findLastIndex(l => RULE.test(l) || /^\s*╭/.test(l));
  if (top < 0) return null;
  const body = lines.slice(top + 1, q).map(bare);
  const dashes = body.flatMap((l, i) => DASHES.test(l) ? [i] : []);
  // Claude Code today: kind, description, then the command between two ╌╌╌ lines.
  if (dashes.length >= 2) {
    const [kind, detail, ...extra] = body.slice(0, dashes[0]).filter(Boolean);
    const [request, ...more] = body.slice(dashes[0] + 1, dashes.at(-1)).filter(Boolean);
    if (!request || more.length || extra.length || request.length > FITS) return null;
    return { kind, request, detail, yes: yes.key, no: no.key };
  }
  // Older layout: kind, command, description.
  const [kind, request, detail, ...rest] = body.filter(Boolean);
  if (!request || rest.length || request.length > FITS) return null;
  return { kind, request, detail, yes: yes.key, no: no.key };
}
