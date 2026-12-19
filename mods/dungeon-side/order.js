// A dropped space's move lands in Herdr a moment later, and Herdr hands mods a new space list only when
// something else changes, so the sidebar draws the order it asked for until Herdr's list moves on.

// The ids after space.move {id, index} (1-based: the space ends up at that position).
export const moved = (ids, id, index) => {
  const rest = ids.filter(x => x !== id);
  return rest.length === ids.length ? ids : [...rest.slice(0, index - 1), id, ...rest.slice(index - 1)];
};

// pending = {ids: the order asked for, before: Herdr's list at the drop}. While Herdr still lists `before`,
// draw `ids`; once its list is anything else (the move landed, or something else changed), use Herdr's.
// Returns [spaces, pending to keep].
export const expected = (sp, pending) => {
  if (!pending || sp.map(s => s.id).join() !== pending.before.join()) return [sp, null];
  const at = new Map(pending.ids.map((id, i) => [id, i]));
  return [[...sp].sort((a, b) => at.get(a.id) - at.get(b.id)), pending];
};
