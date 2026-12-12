// Supplies: how full each torch/ration is for the share of a usage limit left, and when a row warns.
import fs from "fs";
const m = await import(process.env.MOD ?? new URL("../mods/dungeon-side/supplies.js", import.meta.url).pathname);
const torches = m.SUPPLIES.find(s => s.id === "torches"), rations = m.SUPPLIES.find(s => s.id === "rations");
const same = (a, b) => JSON.stringify(a.map(x => Math.round(x * 100) / 100)) === JSON.stringify(b);
const cases = [
  ["full pack", same(m.fills(100, 5), [1, 1, 1, 1, 1])],
  ["90% left: last torch half burnt", same(m.fills(90, 5), [1, 1, 1, 1, 0.5])],
  ["nothing left", same(m.fills(0, 5), [0, 0, 0, 0, 0])],
  ["over 100 clamps", same(m.fills(130, 5), [1, 1, 1, 1, 1])],
  ["below 0 clamps", same(m.fills(-5, 7), [0, 0, 0, 0, 0, 0, 0])],
  ["junk reads as empty", same(m.fills(undefined, 5), [0, 0, 0, 0, 0])],
  ["50% of a week: 3.5 rations", same(m.fills(50, 7), [1, 1, 1, 0.5, 0, 0, 0])],
  ["plenty: no warning", m.warning(torches, 60) === null],
  ["one torch left: guttering", m.warning(torches, 20) === "guttering"],
  ["just over one torch: fine", m.warning(torches, 21) === null],
  ["empty: out", m.warning(torches, 0) === "torches out"],
  ["last day's ration: hardtack", m.warning(rations, 14) === "down to hardtack"],
  ["two days left: fine", m.warning(rations, 29) === null],
  ["full torch is lit", m.iconFor(torches, 1).endsWith("/torch-lit.svg")],
  ["half torch still lit", m.iconFor(torches, 0.5).endsWith("/torch-lit.svg")],
  ["stub torch is low", m.iconFor(torches, 0.2).endsWith("/torch-low.svg")],
  ["burnt torch is out", m.iconFor(torches, 0).endsWith("/torch-out.svg")],
  ["eaten ration is empty", m.iconFor(rations, 0).endsWith("/ration-empty.svg")],
  ["every icon file exists", m.SUPPLIES.every(s => [1, 0.2, 0].every(f =>
    fs.existsSync(new URL(`../${m.iconFor(s, f)}`, import.meta.url))))],
];
const bad = cases.filter(([, ok]) => !ok);
for (const [name] of bad) console.log(`FAIL ${name}`);
console.log(bad.length ? `${bad.length} failed` : `all ${cases.length} passed`); process.exit(bad.length ? 1 : 0);
