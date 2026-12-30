// What a toast about a session says (mods/dungeon-toast/event.js).   node checks/toast-check.mjs
const { eventOf } = await import(process.env.MOD ?? new URL("../mods/dungeon-toast/event.js", import.meta.url).pathname);
const who = { name: "Fitch" }, quest = { id: "ABC-1", title: "Fix login" };
const say = (p, w = who) => { const e = eventOf(p, w); return e && [e.title, e.body, e.level].join(" | "); };
const cases = [
  ["finished, whatever its level", () => say({ title: "Claude Code finished", body: "wt-1 / 1", level: "info" }), "Fitch returns from the quest | wt-1 / 1 | success"],
  ["a success without the word", () => say({ title: "Done", level: "success" }), "Fitch returns from the quest |  | success"],
  ["needs you, whatever its level", () => say({ title: "Claude Code needs you", level: "info" }), "Fitch calls for aid |  | warning"],
  ["needs you wins over success", () => say({ title: "Claude Code needs you", level: "success" }), "Fitch calls for aid |  | warning"],
  ["a warning without the words", () => say({ title: "Stuck", level: "warning" }), "Fitch calls for aid |  | warning"],
  ["an error stays red", () => say({ title: "Broke", level: "error" }), "Fitch calls for aid |  | error"],
  ["the quest replaces the space", () => say({ title: "x finished", body: "wt-1 / 1" }, { ...who, quest }), "Fitch returns from the quest | ABC-1 · Fix login | success"],
  ["a quest without a title yet", () => say({ title: "x finished" }, { ...who, quest: { id: "ABC-1", title: "" } }), "Fitch returns from the quest | ABC-1 | success"],
  ["other news about a session is left alone", () => say({ title: "Copied", level: "info" }), null],
  ["nobody's toast is left alone", () => say({ title: "Backup finished", level: "success" }, null), null],
];
let bad = 0;
for (const [name, get, want] of cases) { let got; try { got = get(); } catch (e) { got = e; } if (got !== want) { bad++; console.log(`FAIL ${name}: got ${got}`); } }
console.log(bad ? `${bad} failed` : `all ${cases.length} passed`);
process.exit(bad ? 1 : 0);
