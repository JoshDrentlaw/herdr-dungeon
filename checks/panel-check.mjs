// Checks the wide panel's size and the Temple button's count (mods/dungeon-tabs/panel.js).   node checks/panel-check.mjs
import { needsYou, wideWidth } from "../mods/dungeon-tabs/panel.js";
const board = (...states) => JSON.stringify({ patients: states.map((state, i) => ({ id: `PR ${i}`, state })) });
const cases = [
  ["takes exactly the width the sidebar gives up", () => wideWidth({ panel: 474, sidebar: 480, folded: 44, row: 1454 }) === 910],
  ["still gets wide when the sidebar was already folded", () => wideWidth({ panel: 400, sidebar: 44, folded: 44, row: 1890 }) === 760],
  ["leaves the terminal 480 in a small window", () => wideWidth({ panel: 368, sidebar: 268, folded: 44, row: 900 }) === 644],
  ["never gets narrower than it was", () => wideWidth({ panel: 500, sidebar: 44, folded: 44, row: 700 }) === 500],
  ["counts the cases that need you", () => needsYou(board("needs", "treating", "waiting", "watching", "discharged", "needs")) === 2],
  ["a state it doesn't know needs you, as on the board", () => needsYou(board("puzzled")) === 1],
  ["a case without an id isn't on the board", () => needsYou('{"patients":[{"state":"needs"},null]}') === 0],
  ["a broken answer isn't zero", () => needsYou("oops") === null && needsYou("{}") === null],
];
let failed = 0;
for (const [name, ok] of cases) { let r = false; try { r = ok(); } catch {} if (!r) { failed++; console.log("FAIL", name); } }
console.log(failed ? `${failed} failed` : `all ${cases.length} passed`);
process.exit(failed ? 1 : 0);
