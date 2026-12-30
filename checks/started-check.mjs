// Which agent a session was started as (mods/dungeon-tabs/started.js).   node checks/started-check.mjs
const { agentArg, agentIn } = await import(process.env.MOD ?? new URL("../mods/dungeon-tabs/started.js", import.meta.url).pathname);
const cases = [
  ["--agent and its name", () => agentArg(["claude", "--agent", "morg"]), "morg"],
  ["--agent=name", () => agentArg(["claude", "--agent=morg", "hi"]), "morg"],
  ["a prompt that talks about it", () => agentArg(["claude", "how does claude --agent morg start?"]), null],
  ["a prompt that begins with it", () => agentArg(["claude", "--agent=morg starts a role"]), null],
  ["no arguments known", () => agentArg(undefined), null],
  ["ps: after other options", () => agentIn("claude --model haiku --verbose --agent morg do it"), "morg"],
  ["ps: a script's program and path", () => agentIn("node /x/claude --agent=morg"), "morg"],
  ["ps: a prompt that talks about it", () => agentIn("claude --model haiku explain claude --agent morg"), null],
  ["ps: the second process", () => agentIn("bash /x/wrap\nclaude --agent morg"), "morg"],
  ["ps: a browser's 26 options, at once", () => { const from = Date.now(); agentIn("chrome" + " --x-y=z".repeat(26)); return Date.now() - from < 200; }, true],
  ["ps: nothing found", () => agentIn(undefined), null],
];
let bad = 0;
for (const [name, get, want] of cases) { let got; try { got = get(); } catch (e) { got = e; } if (got !== want) { bad++; console.log(`FAIL ${name}: got ${got}`); } }
console.log(bad ? `${bad} failed` : `all ${cases.length} passed`);
process.exit(bad ? 1 : 0);
