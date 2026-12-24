// Dungeon: Files and Changes need more width than the character sheet, so the panel grows while one of them
// is open: the sidebar folds and the panel takes the room, which leaves the terminal as wide as it was.
export const WIDE = ["files", "changes"];
const ENOUGH = 760, TERMINAL = 480;

// How wide the panel gets. `sidebar` and `folded`: the sidebar's width now and once folded (the same if it
// already was); `row`: the width beside the sidebar now. At least ENOUGH, but never by squeezing the terminal under TERMINAL.
export const wideWidth = ({ panel, sidebar, folded, row }) => {
  const freed = sidebar - folded;
  return Math.round(Math.max(panel, Math.min(Math.max(panel + freed, ENOUGH), row + freed - TERMINAL)));
};

// How many cases of the temple hook's answer need you (dungeon-temple's "Calls for You"); null if it isn't a board.
const HANDLED = ["treating", "waiting", "watching", "discharged"];
export function needsYou(text) {
  let b;
  try { b = JSON.parse(text); } catch { return null; }
  return Array.isArray(b?.patients) ? b.patients.filter(p => p?.id && !HANDLED.includes(p.state)).length : null;
}
