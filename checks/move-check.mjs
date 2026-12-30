// Where a moved session goes (mods/dungeon-side/move.js).   node checks/move-check.mjs
import { readFileSync } from "fs";
const src = readFileSync(process.env.MOD ?? new URL("../mods/dungeon-side/move.js", import.meta.url).pathname, "utf8").replace(/^import .*$/gm, "");
const { labelId, realmOf } = await import("data:text/javascript," + encodeURIComponent(src));
const spaces = [{ id: "a", machine: null, folder: "/w" }, { id: "vps/b", machine: "vps", folder: "/w" }];
const cases = [
  ["another machine's space goes by its own id there", () => labelId("vps/t7", "vps/spabc"), "spabc"],
  ["a space here keeps its id", () => labelId("t7", "spabc"), "spabc"],
  ["a session here finds the space here", () => realmOf(spaces, "t7", "/w")?.id, "a"],
  ["a session there finds the space there", () => realmOf(spaces, "vps/t7", "/w")?.id, "vps/b"],
  ["another folder has none", () => realmOf(spaces, "t7", "/x"), undefined],
];
let bad = 0;
for (const [name, get, want] of cases) { let got; try { got = get(); } catch (e) { got = e; } if (got !== want) { bad++; console.log(`FAIL ${name}: got ${got}`); } }
console.log(bad ? `${bad} failed` : `all ${cases.length} passed`);
process.exit(bad ? 1 : 0);
