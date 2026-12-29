// Checks the wide panel's size and the Temple button's count (mods/dungeon-tabs/panel.js).   node checks/panel-check.mjs
import { needsYou, newCases, recentCases, wideWidth } from "../mods/dungeon-tabs/panel.js";
const board = (...states) => JSON.stringify({ patients: states.map((state, i) => ({ id: `PR ${i}`, state })) });
const recent = p => recentCases(JSON.stringify({ patients: [p] }), 10).join();
const cases = [
  ["takes exactly the width the sidebar gives up", () => wideWidth({ panel: 474, sidebar: 480, folded: 44, row: 1454 }) === 910],
  ["still gets wide when the sidebar was already folded", () => wideWidth({ panel: 400, sidebar: 44, folded: 44, row: 1890 }) === 760],
  ["leaves the terminal 480 in a small window", () => wideWidth({ panel: 368, sidebar: 268, folded: 44, row: 900 }) === 644],
  ["never gets narrower than it was", () => wideWidth({ panel: 500, sidebar: 44, folded: 44, row: 700 }) === 500],
  ["counts the cases that need you", () => needsYou(board("needs", "treating", "waiting", "watching", "discharged", "needs")) === 2],
  ["a state it doesn't know needs you, as on the board", () => needsYou(board("puzzled")) === 1],
  ["a case without an id isn't on the board", () => needsYou('{"patients":[{"state":"needs"},null]}') === 0],
  ["a broken answer isn't zero", () => needsYou("oops") === null && needsYou("{}") === null],
  ["a case that came in since is recent", () => recent({ id: 7, state: "waiting", since: 20 }) === "7"],
  ["one from before isn't", () => recent({ id: "a", state: "waiting", since: 5 }) === ""],
  ["its last visit decides, not the room it moved to", () => recent({ id: "a", state: "watching", since: 20, visits: [{ at: 4 }, { at: 5 }] }) === ""],
  ["a case that left isn't", () => recent({ id: "a", state: "discharged", since: 20 }) === ""],
  ["a broken answer keeps the last list", () => recentCases("oops", 10) === null && recentCases("{}", 10) === null],
  ["a recent case is new until you click it", () => newCases(["a", "b"], { at: { a: 1 } }).join() === "b"],
  ["nothing asked yet: nothing new", () => newCases(undefined, undefined).length === 0],
];
let failed = 0;
for (const [name, ok] of cases) { let r = false; try { r = ok(); } catch {} if (!r) { failed++; console.log("FAIL", name); } }
console.log(failed ? `${failed} failed` : `all ${cases.length} passed`);
process.exit(failed ? 1 : 0);
