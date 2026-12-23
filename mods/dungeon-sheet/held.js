// Cases taken over from the Temple: dungeon-temple shares "temple.held" = { case id: the argv it opened }.
// Which case does this terminal hold? Herdr starts an agent through a shell, so its argv ends with ours.
export const heldCase = (held, argv) => Object.keys(held ?? {}).find(id => {
  const mine = held[id];
  return Array.isArray(mine) && mine.length > 0 && Array.isArray(argv) && argv.length >= mine.length
    && mine.every((a, i) => a === argv[argv.length - mine.length + i]);
}) ?? null;
