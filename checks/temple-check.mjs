// The Temple's board logic: rooms, order, the case shown, clocks, and bad hook answers.
const m = await import(process.env.MOD ?? new URL("../mods/dungeon-temple/temple.js", import.meta.url).pathname);
const p = (id, state, since, visits) => ({ id, state, since, visits });
const board = patients => m.parseBoard(JSON.stringify({ patients }));
const ids = (b, s) => m.inRoom(b, s).map(x => x.id).join();
const secs = md => m.sections(md).map(s => `${s.title}=${s.body}`).join("|");
const none = { base: 10, at: {}, opened: {} };
const msg = (first, then) => p("x", "watching", 1, [{ at: 20, verdict: first, flag: true, report: "r0" }, { at: 30, verdict: then, report: "r1" }]);
const seen = state => ({ state, steps: true, visits: [{ report: "r1" }, { report: "r2" }] });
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
  ["a message flags the case, later visits or not", () => m.flagged(msg("deferred", "approved"), none) === true],
  ["no message: not flagged", () => m.flagged(p("x", "waiting", 1, [{ at: 20, report: "r0" }]), none) === false],
  ["opening the visit clears its message", () => m.flagged(msg("deferred", "approved"), { ...none, opened: { r0: 1 } }) === false],
  ["an approval clears changes requested", () => m.flagged(msg("changes", "approved"), none) === false],
  ["a held verdict doesn't clear changes requested", () => m.flagged(msg("changes", "deferred"), none) === true],
  ["an approval before the request doesn't clear it", () => m.flagged(p("x", "watching", 1, [{ at: 20, verdict: "approved" }, { at: 30, verdict: "changes", flag: true, report: "r" }]), none) === true],
  ["messages from before it began don't count", () => m.flagged(msg("deferred", "approved"), { ...none, base: 25 }) === false],
  ["a visit since your click is unread", () => m.unread(p("x", "watching", 1, [{ at: 20 }, { at: 30 }]), { ...none, at: { x: 25 } }) === true],
  ["a click after the last visit reads it", () => m.unread(p("x", "watching", 99, [{ at: 20 }]), { ...none, at: { x: 25 } }) === false],
  ["leaving the board's rooms is news", () => m.unread(p("x", "discharged", 40, [{ at: 20 }]), { ...none, at: { x: 25 } }) === true],
  ["a new case is unread", () => m.unread(p("x", "treating", 40, []), none) === true],
  ["a new case you clicked stays read when its run starts", () => m.unread(p("x", "treating", 40, []), { ...none, at: { x: 25 } }) === false],
  ["what came before it began is read", () => m.unread(p("x", "discharged", 9, [{ at: 8 }]), none) === false],
  ["read marks the case and the report", () => JSON.stringify(m.read(none, board([p("x", "watching", 1, [{ report: "r" }])]), ["x"], "r", 50)) === '{"base":10,"at":{"x":50},"opened":{"r":1}}'],
  ["read forgets what left the board", () => JSON.stringify(m.read({ base: 10, at: { gone: 1 }, opened: { old: 1 } }, board([]), [], null, 50)) === '{"base":10,"at":{},"opened":{}}'],
  ["the last visit is shown", () => m.shownView(seen("watching"), null) === "r2"],
  ["a picked visit is shown", () => m.shownView(seen("watching"), "r1") === "r1"],
  ["picked steps are shown", () => m.shownView(seen("watching"), "steps") === "steps"],
  ["steps come first while it's treated", () => m.shownView(seen("treating"), null) === "steps"],
  ["a picked visit stays while it's treated", () => m.shownView(seen("treating"), "r1") === "r1"],
  ["steps when there's no visit yet", () => m.shownView({ state: "waiting", steps: true, visits: [] }, null) === "steps"],
  ["a hook without steps never shows them", () => m.shownView({ ...seen("treating"), steps: false }, "steps") === "r2"],
  ["nothing to show", () => m.shownView({ state: "waiting", visits: [] }, null) === null],
  ["three beds fit at 3x", () => JSON.stringify(m.bedRow(3, 228)) === '{"k":3,"fits":true}'],
  ["one pixel short: the beds shrink", () => JSON.stringify(m.bedRow(3, 227)) === '{"k":2,"fits":true}'],
  ["shrunk beds stay as wide as their label, so five don't fit", () => JSON.stringify(m.bedRow(5, 290)) === '{"k":2,"fits":false}'],
  ["an approval earns the halo", () => m.blessed(msg("changes", "approved")) === true],
  ["changes requested after it take the halo away", () => m.blessed(msg("approved", "changes")) === false],
  ["a held verdict after it leaves the halo", () => m.blessed(msg("approved", "deferred")) === true],
  ["no visit, no halo", () => m.blessed(p("x", "watching", 1, [])) === false],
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
