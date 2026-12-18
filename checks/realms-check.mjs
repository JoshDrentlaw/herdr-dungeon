// The combined sidebar's realm order (mods/dungeon-side/realms.js arrange): realm groups stay whole, sort by
// their most urgent member, keep space order on a tie, and worktree rows take their members' quest.
const src = (await import("fs")).readFileSync(new URL("../mods/dungeon-side/realms.js", import.meta.url).pathname, "utf8")
  .replace(/^import .*$/gm, "");
const { arrange, fold, dropFollowerRows } = await import("data:text/javascript," + encodeURIComponent(src));
const fail = m => { throw new Error(m); };
// Three realms: herdr-app (idle), mossbros.loc with two worktrees (one blocked), docker (idle).
const rows = [
  { id: "herdr-app", tree: false, g: { linked: false } },
  { id: "mossbros", tree: false, g: { linked: false } },
  { id: "wt-1", tree: true, g: { linked: true } },
  { id: "wt-2", tree: true, g: { linked: true } },
  { id: "docker", tree: false, g: { linked: false } },
];
const members = { "herdr-app": ["faelar"], mossbros: ["lyriel"], "wt-1": ["cinder"], "wt-2": [], docker: ["morg"] };
const status = { faelar: 1, lyriel: 1, cinder: 4, morg: 1 };
const quests = { cinder: { ticket: "MOSS-1" }, lyriel: { ticket: "MOSS-9" } };
const out = arrange(rows, r => members[r.id], a => quests[a], a => status[a]);
const order = out.map(r => r.id).join(",");
if (order !== "mossbros,wt-1,wt-2,herdr-app,docker") fail(`blocked realm first, whole, rest in order: ${order}`);
if (out.find(r => r.id === "wt-1").quest?.ticket !== "MOSS-1") fail("worktree row takes its member's quest");
if (out.find(r => r.id === "mossbros").quest) fail("a hall row has no quest, even when its member names one");
// All equal: space order stays.
const calm = arrange(rows, r => members[r.id], () => null, () => 1).map(r => r.id).join(",");
if (calm !== "herdr-app,mossbros,wt-1,wt-2,docker") fail(`equal realms keep order: ${calm}`);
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
console.log("all 12 passed");
