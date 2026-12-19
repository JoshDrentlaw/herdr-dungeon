// The combined sidebar's rows (mods/dungeon-side/realms.js): arrange keeps the space order (dragging a realm
// row sets it) and worktree rows take their members' quest; fold, and dropFollowerRows.
const src = (await import("fs")).readFileSync(new URL("../mods/dungeon-side/realms.js", import.meta.url).pathname, "utf8")
  .replace(/^import .*$/gm, "");
const { arrange, fold, dropFollowerRows, filterRows, foldAll, filterOf, filtering, passes } = await import("data:text/javascript," + encodeURIComponent(src));
const fail = m => { throw new Error(m); };
// Three realms: herdr-app, mossbros.loc with two worktrees, docker.
const rows = [
  { id: "herdr-app", tree: false, g: { linked: false } },
  { id: "mossbros", tree: false, g: { linked: false } },
  { id: "wt-1", tree: true, g: { linked: true } },
  { id: "wt-2", tree: true, g: { linked: true } },
  { id: "docker", tree: false, g: { linked: false } },
];
const members = { "herdr-app": ["faelar"], mossbros: ["lyriel"], "wt-1": ["cinder"], "wt-2": [], docker: ["morg"] };
const quests = { cinder: { ticket: "MOSS-1" }, lyriel: { ticket: "MOSS-9" } };
const out = arrange(rows, r => members[r.id], a => quests[a]);
// Cinder (wt-1) is the one who needs you; the realms still keep the space order.
const calm = out.map(r => r.id).join(",");
if (calm !== "herdr-app,mossbros,wt-1,wt-2,docker") fail(`realms keep the space order: ${calm}`);
if (out.find(r => r.id === "wt-1").quest?.ticket !== "MOSS-1") fail("worktree row takes its member's quest");
if (out.find(r => r.id === "mossbros").quest) fail("a hall row has no quest, even when its member names one");
// Folding mossbros hides its two worktree rows and carries them; a realm row counts its worktrees either way.
const shut = fold(calm.split(",").map(id => rows.find(r => r.id === id)), k => k === "mossbros");
const ids = shut.map(r => r.id).join(","), moss = shut.find(r => r.id === "mossbros");
if (ids !== "herdr-app,mossbros,docker") fail(`a folded realm hides its worktrees: ${ids}`);
if (moss.inside.map(r => r.id).join() !== "wt-1,wt-2") fail("a folded realm carries its worktrees (their party stays counted)");
const open = fold(rows, () => false);
if (open.find(r => r.id === "mossbros").kids !== 2 || open.find(r => r.id === "docker").kids !== 0) fail("a realm row counts its worktrees");
if (open.map(r => r.id).join() !== rows.map(r => r.id).join()) fail("nothing folded hides nothing");
// A worktree held only by followers goes (their lines name it); one with a leader too, a realm row, or an
// empty one stays.
const held = { "wt-1": ["ragnor"], "wt-2": ["ragnor", "cinder"], mossbros: ["moth"], docker: [] };
const kept = dropFollowerRows([...rows, { id: "wt-3", tree: true }], r => held[r.id] ?? [], a => ["ragnor", "moth"].includes(a)).map(r => r.id).join();
if (kept.includes("wt-1")) fail(`a followers-only worktree row goes: ${kept}`);
if (!kept.includes("wt-2")) fail(`a worktree with a leader stays: ${kept}`);
if (!kept.includes("wt-3")) fail(`an empty worktree row stays: ${kept}`);
if (!kept.includes("mossbros")) fail(`a realm row stays even with only followers: ${kept}`);
// Filter: a worktree row stays with a member left; its realm row stays to head it; a realm with none goes.
const left = { "herdr-app": [], mossbros: [], "wt-1": ["cinder"], "wt-2": [], docker: ["morg"] };
const shown = filterRows(rows, r => left[r.id].length > 0).map(r => r.id).join();
if (shown !== "mossbros,wt-1,docker") fail(`a filter keeps matching rows and their realm: ${shown}`);
// Status and time in that state.
const now = 10 * 86400000, f = s => filterOf(s);
if (!passes(f({ states: ["blocked"] }), "blocked", null, now) || passes(f({ states: ["blocked"] }), "idle", null, now)) fail("status filter");
if (!passes(f({ age: "30m" }), "idle", now - 3600000, now) || passes(f({ age: "30m" }), "idle", now - 60000, now)) fail("30m+ filter");
if (!passes(f({ age: "fresh" }), "idle", now - 60000, now) || passes(f({ age: "fresh" }), "idle", now - 3600000, now)) fail("<10m filter");
if (passes(f({ age: "2h" }), "idle", null, now)) fail("an unknown time doesn't pass an age filter");
if (filtering(f(null)) || filtering(f({ states: ["nope"], age: "soon" }))) fail("an empty or unknown filter filters nothing");
// Fold all: realms or worktree rows, added to what's folded; open clears.
const folds = new Set(["docker"]);
if ([...foldAll("realms", rows, new Set())].join() !== "herdr-app,mossbros,docker") fail("fold all realms");
if ([...foldAll("quests", rows, folds)].sort().join() !== "docker,wt-1,wt-2") fail("fold all quests keeps other folds");
if (foldAll("open", rows, folds).size) fail("open all clears folds");
console.log("all 20 passed");
