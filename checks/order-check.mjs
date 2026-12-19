// A dropped realm (mods/dungeon-side/order.js): the sidebar draws the order it asked for until Herdr's own
// space list catches up, then lets go.
const src = (await import("fs")).readFileSync(new URL("../mods/dungeon-side/order.js", import.meta.url).pathname, "utf8");
const { moved, expected } = await import("data:text/javascript," + encodeURIComponent(src));
const ids = ["dev", "herdr", "doc", "moss"], sp = ids.map(id => ({ id })), at = 1000;
const order = list => list.map(s => s.id ?? s).join();
const cases = [
  // space.move puts the space at that 1-based position: up lands before the row, down lands after it.
  ["a move up lands at that position", order(moved(ids, "moss", 2)) === "dev,moss,herdr,doc"],
  ["a move down lands at that position", order(moved(ids, "dev", 3)) === "herdr,doc,dev,moss"],
  // Dropped dev below herdr; Herdr's list is still the one from before the drop.
  (() => { const [s, keep] = expected(sp, { ids: ["herdr", "dev", "doc", "moss"], before: ids });
    return ["Herdr's list not caught up yet: draw the dropped order", order(s) === "herdr,dev,doc,moss" && keep !== null]; })(),
  (() => { const [s, keep] = expected(["herdr", "dev", "doc", "moss"].map(id => ({ id })), { ids: ["herdr", "dev", "doc", "moss"], before: ids });
    return ["Herdr's list caught up: let go", order(s) === "herdr,dev,doc,moss" && keep === null]; })(),
  (() => { const [s, keep] = expected(sp.slice(1), { ids: ["herdr", "dev", "doc", "moss"], before: ids });
    return ["Herdr's list changed some other way: Herdr's list wins", order(s) === "herdr,doc,moss" && keep === null]; })(),
  (() => { const later = Array.from({ length: 50 }, () => expected(sp, { ids: ["herdr", "dev", "doc", "moss"], before: ids })[0]);
    return ["the dropped order holds over repeated draws while Herdr's list stays stale", later.every(s => order(s) === "herdr,dev,doc,moss")]; })(),
];
const bad = cases.filter(([, ok]) => !ok);
for (const [name] of bad) console.log(`FAIL ${name}`);
console.log(bad.length ? `${bad.length} failed` : `all ${cases.length} passed`); process.exit(bad.length ? 1 : 0);
