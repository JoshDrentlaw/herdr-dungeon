// The spellbook's words on the character sheet (mods/dungeon-sheet/spells.js).   node checks/spellbook-check.mjs
const { spellView } = await import(process.env.MOD ?? new URL("../mods/dungeon-sheet/spells.js", import.meta.url).pathname);
const NOW = 100000, view = (casts, more = {}, awake = true) => spellView({ kind: "summon", name: "miller", n: casts?.length ?? 1, casts, ...more }, awake, NOW * 1000);
const ago = (min, out = false, on = "") => ({ at: NOW - min * 60, on, out });
const cases = [
  ["a skill drops its plugin's name", () => view([ago(1)], { kind: "skill", name: "ponytail:ponytail-audit" }).name, "/ponytail-audit"],
  ["a summon gets a capital", () => view([ago(1)]).name, "Miller"],
  ["one cast has no count", () => view([ago(1)]).count, ""],
  ["two do", () => view([ago(1), ago(2)]).count, "×2"],
  ["when it was last cast", () => view([ago(5), ago(90)]).when, "5m"],
  ["still away: out, since the first of them left", () => view([ago(1, true), ago(3, true), ago(9)]).when, "out 3m"],
  ["one away glows", () => view([ago(1), ago(3, true)]).out, true],
  ["all back: no glow", () => view([ago(1)]).out, false],
  ["a resting session has nobody out", () => view([ago(1, true)], {}, false).when, "1m"],
  ["after 2 hours it's lost, not out", () => view([ago(120, true)]).out, false],
  ["just under 2 hours still counts", () => view([ago(119, true)]).out, true],
  ["hovering tells each cast and what on", () => view([ago(5, true, "trace x"), ago(90)]).tip, "Summoned miller ×2\nout 5m: trace x\n1h ago"],
  ["you asked for the last cast", () => view([{ ...ago(1), you: true }, ago(2)]).you, true],
  ["the agent cast it last", () => view([ago(1), { ...ago(2), you: true }]).you, false],
  ["hovering tells which casts were yours", () => view([{ ...ago(5, false, "x"), you: true }, ago(90)]).tip, "Summoned miller ×2\n5m ago, by you: x\n1h ago"],
  ["an older status line's file: no times", () => [view(undefined).when, view(undefined).tip].join(), ",Summoned miller ×1"],
];
let bad = 0;
for (const [name, get, want] of cases) { let got; try { got = get(); } catch (e) { got = e; } if (got !== want) { bad++; console.log(`FAIL ${name}: got ${got}`); } }
console.log(bad ? `${bad} failed` : `all ${cases.length} passed`);
process.exit(bad ? 1 : 0);
