// Heroes: saving a session keeps it exactly as it looked, a worn hero decides how a session looks,
// bonds make a hero an agent's role (House is the built-in one), and fresh rolls avoid names already on the roster.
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
// Looks under another roster, then back.
const under = (heroes, fn) => { const was = S["dungeon.heroes"]; S["dungeon.heroes"] = heroes; try { return fn(); } finally { S["dungeon.heroes"] = was; } };

const seq = vals => { let i = 0; return () => vals[i++ % vals.length]; };
const gnome = m.RACES.indexOf("Gnome") / m.RACES.length + 0.001;
const takenAll = Object.fromEntries(m.NAMES.Gnome.map((name, i) => [`x${i}`, { name }]));
const firstGnome = m.rollHero({}, seq([0, gnome, 0, 0.5])).name;
const cases = [
  ["saving 300 sessions changes none of them", kept],
  ["a worn hero sets the class", m.classOf("host/t5") === "Bard"],
  ["a worn hero sets race and name", m.raceOf("host/t5") === "Gnome" && m.nameOf("host/t5") === "Zook"],
  ["a worn hero seeds the portrait", m.seedOf("host/t5") === "hx1"],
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
  ...(() => {
    // Bonds. Morg (worn by t1, a plain session) is bonded to --agent morg; t2 and t3 start as morg, t4 as house,
    // t5 as an agent with no bond. t7 already wore a hero before it turned out to be a house session.
    const morg = { cls: "Sorcerer", race: "Orc", name: "Morg", seed: "m" }, zook = { cls: "Bard", race: "Gnome", name: "Zook", seed: "z" };
    const start = { since: 0, roster: { m: morg, z: zook }, worn: { t1: { id: "m", born: 10 }, t7: { id: "z", born: 70 } } };
    const bonded = m.bond(start, "m", "morg");
    const s = m.settle(bonded, new Set(["t1", "t2", "t3", "t4", "t5", "t7"]), { t1: 10, t2: 30, t3: 20, t4: 40, t5: 50, t7: 70 },
      { t2: "morg", t3: "morg", t4: "house", t5: "nobody", t7: "house" });
    const names = under(s, () => ["t1", "t3", "t2"].map(m.nameOf).join());
    const house = under(s, () => [m.classOf("t4"), m.raceOf("t4"), m.nameOf("t4"), m.classOf("t7")].join());
    const others = m.otherHeroes(s, "t5").map(h => h.seed);
    const moved = m.bond(bonded, "m", "infra"), unbonded = m.bond(bonded, "m", null);
    return [
      ["bond: every session started as the agent wears its hero", s.worn.t2.id === "m" && s.worn.t3.id === "m" && s.worn.t2.agent === "morg"],
      ["bond: sharers are numbered by start", names === "Morg,Morg II,Morg III"],
      ["bond: House is built in, the Human Cleric", house === "Cleric,Human,House,Cleric"],
      ["bond: an agent with no bond rolls a hero", s.worn.t5.id !== "m" && s.worn.t5.id !== "house"],
      ["bond: the original session keeps its hero", s.worn.t1.id === "m"],
      ["bond: roles aren't offered to other sessions", !others.includes("m") && !others.includes("house")],
      ["bond: a hero has one bond, so a new one replaces it", moved.bonds.infra === "m" && !("morg" in moved.bonds)],
      ["bond: null unbonds", !("morg" in unbonded.bonds)],
      // t8 and t9 are t2's followers (t2 wears Morg, a Sorcerer); t9 is listed before t2 and still follows it.
      ...(() => {
        const f = m.settle(s, new Set([...Object.keys(s.worn), "t8", "t9"]), { t9: 95, t2: 30, t8: 90 }, { t2: "morg" }, { t8: "t2", t9: "t2" });
        const t8 = f.roster[f.worn.t8.id], t9 = f.roster[f.worn.t9.id];
        // A leader new in the same scan as its five followers, which are listed first: it still rolls first.
        const kids = ["k1", "k2", "k3", "k4", "k5"];
        const n = m.settle({ since: 0, roster: {}, worn: {} }, new Set(["L", ...kids]),
          { ...Object.fromEntries(kids.map((k, i) => [k, 60 + i])), L: 50 }, {}, Object.fromEntries(kids.map(k => [k, "L"])));
        const lead = n.roster[n.worn.L.id].cls;
        return [["a follower rolls its leader's class", t8.cls === "Sorcerer" && t9.cls === "Sorcerer" && t8.seed !== "m"],
          ["a leader new in the same scan rolls before its followers", kids.every(k => n.roster[n.worn[k].id].cls === lead)]];
      })(),
      ["bond: the sheet's role line names the agent", under(s, () => [m.roleOf("t1"), m.roleOf("t3"), m.roleOf("t4"), m.roleOf("t5")].join()) === "morg,morg,house,"],
    ];
  })(),
  // Heroes across Herdr windows: the dungeon.look label carries the whole hero, and the window on the
  // terminal's own machine owns it.
  ...(() => {
    const faelar = { cls: "Monk", race: "Elf", name: "Faelar", seed: "hf1" };
    const label = m.lookLabel(faelar);
    // This window already dressed rig/t1 as Myrelle; the label (from the rig's window) says Faelar.
    const mine = { since: 0, roster: { hm: { cls: "Bard", race: "Elf", name: "Myrelle", seed: "hm" } }, worn: { "rig/t1": { id: "hm", born: 5 }, t2: { id: "hm", born: 7 } }, bonds: { morg: "hm" } };
    const r = m.settle(mine, new Set(["rig/t1", "t2", "t3", "rig/t4"]), { "rig/t1": 5, t2: 7, t3: 9, "rig/t4": 11 }, { "rig/t4": "morg" }, {}, 100,
      { "rig/t1": faelar, t2: faelar, t3: faelar, "rig/t4": faelar });
    return [
      ["look label: round trip", JSON.stringify(m.heroFromLook(label)) === JSON.stringify(faelar)],
      ["look label: junk or an unknown class is no hero", m.heroFromLook("Monk|Elf|Faelar") === null && m.heroFromLook("Chef|Elf|Faelar|x") === null],
      ["another machine's session wears its label's hero, even one this window dressed", r.worn["rig/t1"].id === "hf1" && r.roster.hf1.name === "Faelar"],
      ["another machine's session wears its label over a bond here", r.worn["rig/t4"].id === "hf1"],
      ["a session here this window already dressed keeps its hero", r.worn.t2.id === "hm"],
      ["a session here that is new to this window takes its label's hero", r.worn.t3.id === "hf1"],
    ];
  })(),
  // The rolling die: a new session never shows a stand-in, and its die lands once, on its own hero.
  ...(() => {
    const zook = { cls: "Bard", race: "Gnome", name: "Zook", seed: "z" };
    const heroes = { since: 0, roster: { z: zook }, worn: { t1: { id: "z", born: 1 }, t4: { id: "z", born: 1 } } };
    const at = (rolls, fn) => { S["dungeon.rolling"] = rolls; try { return under(heroes, fn); } finally { delete S["dungeon.rolling"]; } };
    const before = { ...heroes, worn: { t1: heroes.worn.t1 } };
    // t1 already had its hero, t4 just got one (first seen at 900), t5 came with a label, t6 couldn't be read, t7 is still to come.
    const after = { ...heroes, worn: { ...heroes.worn, t5: { id: "z", born: 1 } } };
    const r = m.rolls({ t8: 950, t9: 950 }, before, { ...after, worn: { ...after.worn, t8: { id: "z", born: 1 } } },
      { t1: true, t4: true, t5: true, t6: false, t7: true }, { t4: 900 }, { t5: zook }, 1000);
    return [
      ["die: a session with no hero is rolling", at({}, () => m.rolling("t2") && !m.rolling("t1"))],
      ["die: shows in place of the crab", at({}, () => m.crabOf("t2") === m.DIE && m.crabOf("t1") !== m.DIE)],
      ["die: stays up a moment when the hero is ready", at({ t1: 1000 }, () => m.rolling("t1", 1000 + m.ROLL_MS - 1))],
      ["die: lands when that moment is over", at({ t1: 1000 }, () => !m.rolling("t1", 1000 + m.ROLL_MS))],
      ["die: a terminal that couldn't be read doesn't roll forever", at({ t2: 0 }, () => !m.rolling("t2"))],
      ["die: nothing rolls before heroes are kept", under(undefined, () => !m.rolling("t2"))],
      ["die: the reel is the same on every redraw", m.reel("t2").length === 12 && m.reel("t2").join() === m.reel("t2").join() && m.reel("t2", "class").every(c => m.PARTY.includes(c))],
      ["rolls: a new hero's die counts from when its session showed up", r.t4 === 900],
      ["rolls: a session that had a hero doesn't roll again", !("t1" in r)],
      ["rolls: a hero from another window lands at once", !("t5" in r)],
      ["rolls: an unreadable terminal gives up, a readable one doesn't", r.t6 === 0 && !("t7" in r)],
      ["rolls: a die still up stays, an ended session's goes", r.t8 === 950 && !("t9" in r)],
      ["rolls: the first scan ever rolls nobody", Object.keys(m.rolls({}, null, after, { t1: true }, {}, {}, 1000)).length === 0],
    ];
  })(),
];
const bad = cases.filter(([, ok]) => !ok);
for (const [name] of bad) console.log(`FAIL ${name}`);
console.log(bad.length ? `${bad.length} failed` : `all ${cases.length} passed`); process.exit(bad.length ? 1 : 0);
