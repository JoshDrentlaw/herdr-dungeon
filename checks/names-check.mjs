// Every race has a name list, names are unique across lists, and rolls spread across races.
globalThis.__shared = {};
const src = (await import("fs")).readFileSync(process.env.MOD ?? new URL("../mods/dungeon-side/party.js", import.meta.url).pathname, "utf8")
  .replace('import { shared } from "herdr";', "const shared = k => k === 'dungeon.heroes' ? { roster: { house: { cls: 'Cleric', race: 'Human', name: 'House', seed: 'house' } }, worn: { 'host/house': { id: 'house', born: 1 } } } : undefined;");
const m = await import("data:text/javascript," + encodeURIComponent(src));
const all = m.RACES.flatMap(r => { if (!m.RACES.includes(r)) throw r; return []; });
const seen = new Map(), counts = {};
for (let i = 0; i < 500; i++) { const a = `host/t${i}`; counts[m.raceOf(a)] = (counts[m.raceOf(a)] ?? 0) + 1; const n = m.nameOf(a); if (!n) throw new Error(`no name for ${a}`); seen.set(n, m.raceOf(a)); }
console.log(counts, seen.size, "distinct names");
for (const r of m.RACES) if (!(counts[r] > 0.6 * 500 / m.RACES.length)) throw new Error(`race ${r} underrolled`);
console.log(m.crabOf("host/t1"), m.raceOf("host/t1"), m.nameOf("host/t1"));
// Every name is unique across races, so no two sessions share a name unless they share a race.
const src2 = (await import("fs")).readFileSync(process.env.MOD ?? new URL("../mods/dungeon-side/party.js", import.meta.url).pathname, "utf8");
const lists = [...src2.matchAll(/^  (\w+): \[([^\]]+)\]/gm)];
const names = lists.flatMap(l => [...l[2].matchAll(/"([^"]+)"/g)].map(x => x[1]));
for (const l of lists) if (!m.RACES.includes(l[1])) throw new Error(`names for unknown race ${l[1]}`);
for (const r of m.RACES) if (!lists.some(l => l[1] === r)) throw new Error(`no names for ${r}`);
const dup = names.filter((n, i) => names.indexOf(n) !== i);
if (dup.length) throw new Error(`duplicate names: ${dup}`);
console.log(names.length, "names, all unique");
// Dr. House (the only Cleric, worn through his built-in bond) is House the Human Cleric, with the plain Human cleric crab.
if (m.classOf("host/house") !== "Cleric" || m.raceOf("host/house") !== "Human" || m.nameOf("host/house") !== "House"
  || !m.crabOf("host/house").endsWith("/cleric.svg")) throw new Error(`House rolled: ${m.raceOf("host/house")} ${m.nameOf("host/house")} ${m.crabOf("host/house")}`);
console.log("House:", m.nameOf("host/house"), m.raceOf("host/house"), m.classOf("host/house"));
