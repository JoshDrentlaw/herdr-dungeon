// Checks which taken-over case a terminal holds (mods/dungeon-sheet/held.js).   node checks/held-check.mjs
import { heldCase } from "../mods/dungeon-sheet/held.js";
const held = { "PR 1": ["claude", "--resume", "a"], "PR 2": ["claude", "--resume", "b"] };
const cases = [
  ["found through the shell Herdr adds", () => heldCase(held, ["zsh", "-ic", "x", "zsh", "claude", "--resume", "b"]) === "PR 2"],
  ["another session isn't a case", () => heldCase(held, ["zsh", "claude", "--resume", "c"]) === null],
  ["a longer command isn't ours", () => heldCase(held, ["claude", "--resume", "a", "--fork-session"]) === null],
  ["an empty argv matches nothing", () => heldCase({ "PR 1": [] }, ["zsh"]) === null],
  ["a terminal without argv", () => heldCase(held, undefined) === null],
  ["nothing taken yet", () => heldCase(undefined, ["zsh"]) === null],
];
let failed = 0;
for (const [name, ok] of cases) { let r = false; try { r = ok(); } catch {} if (!r) { failed++; console.log("FAIL", name); } }
console.log(failed ? `${failed} failed` : `all ${cases.length} passed`);
process.exit(failed ? 1 : 0);
