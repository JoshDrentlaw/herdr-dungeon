import { hash, classOf, raceOf, seedOf } from "./party.js";
import P from "./portrait-data.js";

export const SIZE = P.canvas * P.displayScale, SCALE = P.displayScale;
export const layerPath = file => `mods/dungeon-sheet/portraits/${file}.svg`;

// Seeded so a session keeps the same extras for as long as its terminal lives (mulberry32).
const rng = seed => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (r, list) => list[Math.floor(r() * list.length)];

// The sheet portrait's layers, back to front: [{ file, dy }]. Class gear is fixed; the rest rolls the way
// the art session's build.py does (back 45%, face 45%, head 70% when the class has no headgear, each empty
// hand 40%). Head layers shift by the race's headDy so hats sit on shorter or taller shells.
export const portraitOf = address => {
  const race = raceOf(address).toLowerCase(), cls = classOf(address).toLowerCase();
  const R = P.races[race], C = P.classes[cls];
  if (!R || !C) return null;
  const r = rng(hash(`${seedOf(address)}#portrait`));
  let back = C.back, face = null, head = C.head;
  const hands = { ...C.hands };
  if (!back && r() < 0.45) back = pick(r, P.pools.back.filter(b => !(race === "fey" && b.startsWith("back-wings"))));
  if (r() < 0.45) face = pick(r, P.pools.face);
  if (!head && C.allowHeadExtras && r() < 0.7) head = pick(r, P.pools.head);
  for (const side of ["r", "l"]) {
    if (hands[side] || r() >= 0.4) continue;
    // Shields, bows, books and lanterns read as off-hand items: keep them out of the right hand.
    const items = P.pools.hand.filter(i => i !== "bow" && (side === "l" || !P.pools.handPreferLeft.includes(i)));
    hands[side] = `hand-${side}-${pick(r, items)}`;
  }
  return [back, R.body, C.outfit, face, head, hands.l, hands.r].filter(Boolean)
    .map(file => ({ file, dy: file === head ? R.headDy : 0 }));
};
