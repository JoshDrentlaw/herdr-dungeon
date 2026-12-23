// The Temple's board logic: rooms, order, the case shown, clocks, and bad hook answers.
const m = await import(process.env.MOD ?? new URL("../mods/dungeon-temple/temple.js", import.meta.url).pathname);
const p = (id, state, since, visits) => ({ id, state, since, visits });
const board = patients => m.parseBoard(JSON.stringify({ patients }));
const ids = (b, s) => m.inRoom(b, s).map(x => x.id).join();
const secs = md => m.sections(md).map(s => `${s.title}=${s.body}`).join("|");
const b = board([p("a", "watching", 50), p("b", "watching", 10), p("c", "discharged", 1), p("d", "discharged", 9), p("e", "waiting", 5), p("f", "cursed", 5)]);
const cases = [
  ["not JSON is an error", () => m.parseBoard("oops") instanceof Error],
  ["no patients list is an error", () => m.parseBoard("{}") instanceof Error],
  ["a case without visits gets an empty list", () => m.parseBoard('{"patients":[{"id":7}]}').patients[0].visits.length === 0],
  ["a number id becomes text", () => m.parseBoard('{"patients":[{"id":7,"visits":[]}]}').patients[0].id === "7"],
  ["a room lists the longest there first", () => ids(b, "watching") === "b,a"],
  ["the discharged list the newest first", () => ids(b, "discharged") === "d,c"],
  ["an unknown state lands in needs", () => ids(b, "needs") === "f"],
  ["the picked case is shown", () => m.shownCase(b, "c").id === "c"],
  ["a pick that left falls back in room order", () => m.shownCase(board([p("w", "watching", 1), p("q", "waiting", 1)]), "gone").id === "q"],
  ["only the discharged: the newest is shown", () => m.shownCase(board([p("c", "discharged", 1), p("d", "discharged", 9)]), null).id === "d"],
  ["an empty board shows nothing", () => m.shownCase(board([]), null) === null],
  ["any visit's flag flags the case", () => m.flagged(p("x", "waiting", 1, [{ flag: true }, { flag: false }])) === true],
  ["no flags: not flagged", () => m.flagged(p("x", "waiting", 1, [{ flag: false }])) === false],
  ["seconds", () => m.span(59) === "59s"],
  ["minutes", () => m.span(60) === "1m"],
  ["hours", () => m.span(3661) === "1h 1m"],
  ["days", () => m.span(90000) === "1d"],
  ["a countdown", () => m.clock({ until: 700, since: 1 }, 100) === "in 10m"],
  ["a countdown that ran out", () => m.clock({ until: 90, since: 1 }, 100) === "any moment"],
  ["time in the room", () => m.clock({ since: 40 }, 100) === "1m"],
  ["## headings make sections", () => secs("## A\nx\n\n## B\ny") === "A=x|B=y"],
  ["bold labels make sections, with the rest of their line as a sentence", () => secs("**A:** x\ny") === "A=X\ny"],
  ["text before the first heading has no title", () => secs("hi\n## A\nx") === "=hi|A=x"],
  ["a bold sentence is not a heading", () => secs("**All done.** ok") === "=**All done.** ok"],
  ["a bold label in a list is not a heading", () => secs("- **A:** x") === "=- **A:** x"],
  ["a # in a code block is not a heading", () => secs("```\n# x\n```") === "=```\n# x\n```"],
  ["bold ranges cover the stars", () => JSON.stringify(m.bolds("a **b** c **d**")) === "[[2,7],[10,15]]"],
];
const bad = cases.filter(([, ok]) => { try { return !ok(); } catch { return true; } });
for (const [name] of bad) console.log(`FAIL ${name}`);
console.log(bad.length ? `${bad.length} failed` : `all ${cases.length} passed`); process.exit(bad.length ? 1 : 0);
