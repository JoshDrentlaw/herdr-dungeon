// Heroes: saving a session keeps it exactly as it looked, a worn hero decides how a session looks,
// House stays the Cleric, and fresh rolls avoid names already on the roster.
const S = {};
const src = (await import("fs")).readFileSync(process.env.MOD ?? new URL("../mods/dungeon-side/party.js", import.meta.url).pathname, "utf8")
  .replace('import { shared } from "herdr";', "const shared = k => globalThis.__S[k];");
globalThis.__S = S;
const m = await import("data:text/javascript," + encodeURIComponent(src));
const look = a => [m.classOf(a), m.raceOf(a), m.nameOf(a), m.seedOf(a)].join(" ");

// Before any heroes: the old roll from the address.
const before = Array.from({ length: 300 }, (_, i) => `host/t${i}`).map(a => [a, look(a)]);
const roster = {}, worn = {};
for (const [a] of before) { const h = m.heroFromAddress(a); roster[h.seed] = h; worn[a] = { id: h.seed, born: 1 }; }
S["dungeon.heroes"] = { since: 2, roster, worn };
const kept = before.every(([a, was]) => look(a) === was);

const custom = { cls: "Bard", race: "Gnome", name: "Zook", seed: "hx1" };
S["dungeon.heroes"] = { since: 2, roster: { ...roster, hx1: custom }, worn: { ...worn, "host/t5": { id: "hx1", born: 9 } } };
S["dungeon.classes"] = { "host/t7": "Cleric" };

const seq = vals => { let i = 0; return () => vals[i++ % vals.length]; };
const gnome = m.RACES.indexOf("Gnome") / m.RACES.length + 0.001;
const takenAll = Object.fromEntries(m.NAMES.Gnome.map((name, i) => [`x${i}`, { name }]));
const firstGnome = m.rollHero({}, seq([0, gnome, 0, 0.5])).name;
const cases = [
  ["saving 300 sessions changes none of them", kept],
  ["a worn hero sets the class", m.classOf("host/t5") === "Bard"],
  ["a worn hero sets race and name", m.raceOf("host/t5") === "Gnome" && m.nameOf("host/t5") === "Zook"],
  ["a worn hero seeds the portrait", m.seedOf("host/t5") === "hx1"],
  ["House stays the Cleric over a hero", m.classOf("host/t7") === "Cleric" && m.nameOf("host/t7") === "House"],
  ["a session with no hero keeps the old roll", m.seedOf("host/t999") === "host/t999"],
  ["a roll skips a name already taken", m.rollHero({ a: { name: firstGnome } }, seq([0, gnome, 0, 0.5])).name !== firstGnome],
  ["a roll still names when every name is taken", m.NAMES.Gnome.includes(m.rollHero(takenAll, seq([0, gnome, 0, 0.5])).name)],
  ["rolls get distinct seeds", new Set(Array.from({ length: 50 }, () => m.rollHero({}).seed)).size === 50],
  ["a roll never makes a Cleric", Array.from({ length: 200 }, () => m.rollHero({}).cls).every(c => c !== "Cleric")],
];
const bad = cases.filter(([, ok]) => !ok);
for (const [name] of bad) console.log(`FAIL ${name}`);
console.log(bad.length ? `${bad.length} failed` : `all ${cases.length} passed`); process.exit(bad.length ? 1 : 0);
