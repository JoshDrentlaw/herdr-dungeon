// Rolls 3000 portraits: every layer file exists, fey never get back-wings, right hands never hold off-hand
// items, class gear is always present, and only the head layer carries the race's headDy.
import fs from "fs";
const D = process.env.DIR ?? new URL("../mods/dungeon-sheet", import.meta.url).pathname;
const load = (f, sub) => "data:text/javascript," + encodeURIComponent(sub(fs.readFileSync(`${D}/${f}`, "utf8")));
const party = load("party.js", s => s.replace('import { shared } from "herdr";', "const shared = () => undefined;"));
const data = load("portrait-data.js", s => s);
const m = await import(load("portrait.js", s => s.replace('"./party.js"', JSON.stringify(party)).replace('"./portrait-data.js"', JSON.stringify(data))));
const P = (await import(data)).default, pm = await import(party);
let n = 0;
for (let i = 0; i < 3000; i++) {
  const a = `box/t${i}`, race = pm.raceOf(a).toLowerCase(), C = P.classes[pm.classOf(a).toLowerCase()];
  const L = m.portraitOf(a);
  for (const l of L) if (!fs.existsSync(`${D}/portraits/${l.file}.svg`)) throw new Error(`missing ${l.file}`);
  if (race === "fey" && L.some(l => l.file.startsWith("back-wings"))) throw new Error(`fey with wings: ${a}`);
  if (L.some(l => P.pools.handPreferLeft.some(i => l.file === `hand-r-${i}`) && !Object.values(C.hands).includes(l.file))) throw new Error(`off-hand item in right hand: ${a}`);
  for (const g of [C.outfit, C.head, C.back, ...Object.values(C.hands)].filter(Boolean)) if (!L.some(l => l.file === g)) throw new Error(`class gear ${g} missing: ${a}`);
  for (const l of L) if (l.dy !== (l.file.startsWith("head-") ? P.races[race].headDy : 0)) throw new Error(`wrong dy on ${l.file}: ${a}`);
  n += L.length;
}
console.log("ok,", n, "layers in 3000 portraits");
