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
  ...(() => {
    // settle: one scan applied to the roster. t1 is older than `since`, t2 is new, t3 ended, t4's address was reused.
    const before = { since: 100, roster: { o: { cls: "Bard", race: "Elf", name: "Old", seed: "o" }, r: { cls: "Monk", race: "Orc", name: "Reused", seed: "r" } },
      worn: { t3: { id: "o", born: 10 }, t4: { id: "r", born: 20 } } };
    const after = m.settle(before, new Set(["t1", "t2", "t4"]), { t1: 50, t2: 150, t4: 160 });
    const me = m.heroFromAddress("t1"), t2 = after.worn.t2.id, beforeKeys = Object.keys(before.worn).join();
    const free = m.otherHeroes(after, "t1").filter(h => !h.by).map(h => h.seed);
    const worn = m.wear(after, "t2", before.roster.o);
    // A trade: t2 puts on t1's hero, so t1 puts on t2's.
    const traded = m.wear(after, "t2", after.roster.t1), others = m.otherHeroes(after, "t2");
    return [
      ["settle: an ended session lets go of its hero", !("t3" in after.worn) && free.includes("o")],
      ["settle: an old terminal is saved as it looked", after.worn.t1.id === "t1" && after.roster.t1.name === me.name],
      ["settle: a new terminal rolls a fresh hero", after.worn.t2.id.startsWith("h") && after.worn.t2.born === 150],
      ["settle: a reused address gets a new hero", after.worn.t4.id !== "r" && free.includes("r")],
      ["settle: leaves the copy it was given alone", beforeKeys === "t3,t4"],
      ["free heroes skip the ones worn", !free.includes("t1") && !free.includes(t2)],
      ["wear: puts the hero on", worn.worn.t2.id === "o" && worn.worn.t2.born === 150],
      ["wear: the old hero stays on the roster, free", m.otherHeroes(worn, "t2").some(h => h.seed === t2 && !h.by) && !m.otherHeroes(worn, "t1").some(h => h.seed === "o" && !h.by)],
      ["wear: a hero another session wears is traded", traded.worn.t2.id === "t1" && traded.worn.t1.id === t2],
      ["wear: a trade keeps each session's born", traded.worn.t1.born === 50 && traded.worn.t2.born === 150],
      ["other heroes: leaves out the session's own", !others.some(h => h.seed === t2)],
      ["other heroes: says who wears one", others.find(h => h.seed === "t1")?.by === "t1" && others.find(h => h.seed === "o")?.by === null],
      ["other heroes: free ones come before worn ones", others.findIndex(h => h.by) > others.findLastIndex(h => !h.by)],
      ["wear: a session with no hero is left alone", m.wear(after, "t9", before.roster.o) === after],
      ["settle: a session it already knows keeps its hero", m.settle(after, new Set(["t1"]), { t1: 50 }).worn.t1.id === "t1"],
    ];
  })(),
];
const bad = cases.filter(([, ok]) => !ok);
for (const [name] of bad) console.log(`FAIL ${name}`);
console.log(bad.length ? `${bad.length} failed` : `all ${cases.length} passed`); process.exit(bad.length ? 1 : 0);
