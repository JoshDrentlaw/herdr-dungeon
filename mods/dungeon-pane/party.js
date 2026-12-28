// Master copy. dungeon-pane, dungeon-sheet, dungeon-tabs and dungeon-toast hold identical copies (Herdr blocks
// imports and symlinks across mod folders): after editing, cp this file over theirs.
import { shared } from "herdr";

// Dungeon: the party, shared by every dungeon mod. A character is a hero on a roster, and a session
// wears one: dungeon-tabs rolls a fresh hero at random for each new session and shares
// "dungeon.heroes" = { roster: {id: {cls, race, name, seed}}, worn: {address: {id, born, agent?}},
// bonds: {agent: id} }. A hero outlives its session, so any session can put one on again. A bond ties a
// hero to a Claude Code agent (`claude --agent morg`): every session started as that agent wears it, several
// at once (Morg, Morg II…), so the hero is a role. House is the built-in bond: `--agent house` sessions are
// House the Human Cleric. Until a session wears a hero (and in the checks) it shows the old roll from its
// terminal address; a new session shows a rolling die instead (rolling, below).
export const PARTY = ["Wizard", "Artificer", "Fighter", "Rogue", "Sorcerer", "Ranger", "Barbarian", "Druid", "Warlock", "Monk", "Paladin", "Bard"];
// Each class's color, a theme ANSI slot so it follows the theme.
export const CLASS_COLORS = {
  Wizard: "ansi13", Warlock: "ansi5", Sorcerer: "ansi9", Barbarian: "ansi1", Artificer: "ansi11", Paladin: "ansi3",
  Fighter: "ansi12", Monk: "ansi4", Rogue: "ansi2", Ranger: "ansi10", Druid: "ansi6", Bard: "ansi14", Cleric: "ansi15",
};
export const hash = s => { let h = 0; for (const c of s ?? "") h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
const roll = address => PARTY[hash(address) % PARTY.length];
const heroOf = address => { const h = shared("dungeon.heroes"); return h?.roster?.[h?.worn?.[address]?.id]; };
export const classOf = address => heroOf(address)?.cls ?? roll(address);
// What the portrait's extras roll from: the hero's seed (a saved session's is its old address, so it looks the same).
export const seedOf = address => heroOf(address)?.seed ?? address;

// Race and name roll from the address too, each with its own salt so they don't move in step with the class.
// Adding a race reshuffles races and names once. Human crabs are the plain <class>.svg; every other race
// has <class>-<race>.svg, and the sheet portrait has a body for each.
export const RACES = ["Human", "Elf", "Dwarf", "Halfling", "Gnome", "Dragonborn", "Orc", "Tiefling", "Goliath", "Aasimar", "Fey"];
const oldRace = address => RACES[hash(`${address}#race`) % RACES.length];
export const raceOf = address => heroOf(address)?.race ?? oldRace(address);
export const NAMES = {
  Human: ["Rodric", "Alden", "Bram", "Edda", "Garrick", "Hollis", "Isolde", "Jory", "Kestrel", "Lenna", "Marten", "Nell",
    "Osric", "Perrin", "Quill", "Rowan", "Sabine", "Tamsin", "Ulric", "Wren", "Yorick", "Brannagh", "Corwin", "Maud"],
  Dragonborn: ["Vorrak", "Kaldris", "Thessa", "Rhazgar", "Saphyx", "Torvane", "Ixendra", "Bharrox", "Zalthir", "Kezzra", "Durnax", "Vyreth",
    "Ormathra", "Skarn", "Halvex", "Tyrrash", "Quorra", "Mazrith", "Velkara", "Drakkon", "Surrah", "Graxxis", "Nyssar", "Ruhvald"],
  Elf: ["Aelindra", "Thalorin", "Sylvaris", "Caelith", "Ilyndra", "Faerwyn", "Myrelle", "Tanathiel", "Vaelis", "Elowen", "Sorrindel", "Ithariel",
    "Naeris", "Quessa", "Aranthil", "Celenor", "Lyriel", "Faelar", "Nimriel", "Saelwyn", "Orythel", "Vaelora", "Thindrel", "Ysmera"],
  Fey: ["Bramblewick", "Thistle", "Puckett", "Moth", "Larkspur", "Fennel", "Wisp", "Nettle", "Juniper", "Sorrel", "Tansy", "Mirabel",
    "Cobweb", "Pipwhistle", "Bellwort", "Dewdrop", "Flicker", "Gossamer", "Hazel", "Lumen", "Marigold", "Quince", "Rue", "Willowisp"],
  Halfling: ["Pim", "Tobin", "Milo", "Rosie", "Wendle", "Posy", "Barnaby", "Clover", "Fitch", "Hob", "Jessamy", "Nib",
    "Perrywinkle", "Quincy", "Rufus", "Tilda", "Wilber", "Dobbin", "Fennick", "Maple", "Ned", "Bungle", "Tuck", "Biscuit"],
  Dwarf: ["Thorgrim", "Brunhilda", "Durgan", "Helga", "Korgan", "Magna", "Balderk", "Gunnhild", "Torvik", "Ingrid", "Ragnor", "Dagna",
    "Brokk", "Sigrun", "Hamrik", "Olga", "Grimbald", "Frida", "Ulfgar", "Thyra", "Borin", "Ketta", "Dolgrin", "Astrid"],
  Gnome: ["Fizzwick", "Nim", "Tinkerby", "Bixie", "Gimble", "Pocket", "Wrenkle", "Zook", "Dibble", "Spindle", "Orryn", "Tibbet",
    "Quorbin", "Sprocket", "Fonkin", "Ellywick", "Boddle", "Twitch", "Nackle", "Pell", "Zanna", "Wobble", "Gizmo", "Lirra"],
  Orc: ["Grukk", "Shagra", "Morg", "Urzul", "Thrak", "Brogha", "Karg", "Yazra", "Dush", "Gorza", "Rukh", "Mogra",
    "Zogg", "Hruna", "Barak", "Ulgra", "Krosh", "Sharn", "Vurg", "Ogha", "Durk", "Gashna", "Throm", "Kezza"],
  Tiefling: ["Malice", "Zariel", "Vex", "Nyx", "Kallista", "Morthos", "Ruin", "Seraphine", "Damaris", "Ash", "Lilith", "Xaro",
    "Torment", "Hollow", "Mordai", "Ember", "Ravel", "Sorrow", "Ishtar", "Cinder", "Velis", "Hex", "Akmenos", "Riven"],
  Goliath: ["Kavaki", "Thalai", "Aukan", "Manneo", "Gauthak", "Orilo", "Vimak", "Keothi", "Paavu", "Ilikan", "Nalla", "Thotham",
    "Eglath", "Kuori", "Lo-Kag", "Vaunea", "Gae-Al", "Maveith", "Uthal", "Pethani", "Kanu", "Ruvak", "Seyla", "Tavok"],
  Aasimar: ["Lumina", "Cassiel", "Auriel", "Solenne", "Theron", "Celestine", "Ariel", "Halcyon", "Seraph", "Gloria", "Dawnis", "Radiant",
    "Iolanthe", "Lucan", "Elara", "Benedict", "Aurelia", "Valen", "Caelum", "Oriel", "Sunniva", "Zadkiel", "Amara", "Bright"],
};
const oldName = (address, race) => NAMES[race][hash(`${address}#name`) % NAMES[race].length];
// Sessions sharing a bonded hero are numbered by start: Morg, Morg II, Morg III…
const ORDINALS = ["", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX", " X"];
export const nameOf = address => {
  const h = shared("dungeon.heroes"), w = h?.worn?.[address], hero = h?.roster?.[w?.id];
  if (!hero) return oldName(address, raceOf(address));
  const n = Object.entries(h.worn).filter(([a, o]) => o.id === w.id && (o.born < w.born || (o.born === w.born && a < address))).length;
  return hero.name + (ORDINALS[n] ?? ` ${n + 1}`);
};
// The agent a session's hero is bonded to (its role), or null.
export const roleOf = address => {
  const h = shared("dungeon.heroes"), id = h?.worn?.[address]?.id;
  return id ? Object.keys(h.bonds ?? {}).find(a => h.bonds[a] === id) ?? null : null;
};
// The Cleric is reserved for House, the built-in bond: rolls never make one.
export const HOUSE = { cls: "Cleric", race: "Human", name: "House", seed: "house" };
// A session as it looked before heroes were kept, saved as a hero so nothing about it changes.
export const heroFromAddress = address => { const race = oldRace(address); return { cls: roll(address), race, name: oldName(address, race), seed: address }; };
// A fresh hero at random. Names already on the roster are skipped while the race has any left.
// A follower passes its leader's class (cls); race and name still roll.
export const rollHero = (roster, rand = Math.random, cls = null) => {
  const pick = list => list[Math.floor(rand() * list.length)];
  cls ??= pick(PARTY);
  const race = pick(RACES), taken = new Set(Object.values(roster ?? {}).map(h => h.name));
  const free = NAMES[race].filter(n => !taken.has(n));
  return { cls, race, name: pick(free.length ? free : NAMES[race]), seed: `h${Date.now().toString(36)}${Math.floor(rand() * 1e9).toString(36)}` };
};
// A hero as its terminal's dungeon.look label ("cls|race|name|seed"), so every Herdr window that shows the
// terminal (this computer's, or another computer connected to its machine) shows the same hero.
export const lookLabel = h => [h.cls, h.race, h.name, h.seed].join("|");
export const heroFromLook = s => {
  const [cls, race, name, seed] = (s ?? "").split("|");
  return cls && race && name && seed && (PARTY.includes(cls) || cls === "Cleric") && RACES.includes(race) ? { cls, race, name, seed } : null;
};
// A terminal on another machine (its address is machine/t7): the window on that machine owns its hero.
export const remote = address => address.includes("/");
// One scan's worth of changes to the roster, applied to the latest copy in one step (so a Become… that
// landed while the scan waited on hc isn't undone): sessions that ended let go of their heroes, and each
// session the scan saw (address -> its terminal's created_ms) gets a hero if it has none. A session
// started as a bonded agent (agents: address -> agent name) wears that bond's hero. Otherwise a terminal
// started before heroes were kept (`since`) is saved as it already looked; a newer one rolls a fresh hero,
// of its leader's class when it is a follower (parents: address -> its leader's address).
// looks (address -> hero from its dungeon.look label): a terminal on another machine always wears its label's
// hero; one here takes it only when it is new to this window (another window named it first).
export const settle = (saved, live, borns, agents = {}, parents = {}, now = Date.now(), looks = {}) => {
  const heroes = JSON.parse(JSON.stringify(saved ?? { since: now, roster: {}, worn: {} }));
  heroes.roster.house ??= HOUSE;
  heroes.bonds = { house: "house", ...heroes.bonds };
  for (const address of Object.keys(heroes.worn)) if (!live.has(address)) delete heroes.worn[address];
  // Oldest first, so a leader has its hero before its followers roll.
  for (const [address, born] of Object.entries(borns).sort((a, b) => a[1] - b[1])) {
    const label = looks[address];
    if (label && remote(address)) {
      if (heroes.worn[address]?.id !== label.seed || heroes.worn[address].born !== born) heroes.worn[address] = { id: label.seed, born };
      heroes.roster[label.seed] = label;
      continue;
    }
    const agent = agents[address], bond = agent && heroes.bonds[agent];
    if (bond) { if (heroes.worn[address]?.id !== bond || heroes.worn[address].born !== born) heroes.worn[address] = { id: bond, born, agent }; continue; }
    if (heroes.worn[address]?.born === born) continue;
    if (label) { heroes.roster[label.seed] ??= label; heroes.worn[address] = { id: label.seed, born }; continue; }
    const lead = heroes.roster[heroes.worn[parents[address]]?.id]?.cls;
    const hero = born < heroes.since ? heroFromAddress(address) : rollHero(heroes.roster, Math.random, lead);
    heroes.roster[hero.seed] = hero;
    heroes.worn[address] = { id: hero.seed, born };
  }
  return heroes;
};
// Heroes no session is wearing, for the Become… menu, by name.
// A session puts on a hero (a free one, a fresh roll, or one another session wears). The one it wore stays
// on the roster: free, or, when the new hero came from another session, on that session (a trade).
export const wear = (heroes, address, hero) => {
  if (!heroes?.worn?.[address]) return heroes;
  const worn = { ...heroes.worn, [address]: { ...heroes.worn[address], id: hero.seed } };
  const other = Object.keys(heroes.worn).find(a => a !== address && heroes.worn[a].id === hero.seed);
  if (other) worn[other] = { ...heroes.worn[other], id: heroes.worn[address].id };
  return { ...heroes, roster: { ...heroes.roster, [hero.seed]: hero }, worn };
};
// Bonds a hero to an agent, replacing any bond either had; agent null unbonds the hero. Sessions already
// wearing it keep it; the next session started as that agent wears it too.
export const bond = (heroes, id, agent) => {
  const bonds = Object.fromEntries(Object.entries(heroes?.bonds ?? {}).filter(([, h]) => h !== id));
  return { ...heroes, bonds: agent ? { ...bonds, [agent]: id } : bonds };
};
// Every hero but the session's own and bonded ones (roles belong to their agents), free ones first, then
// worn ones, each by name; worn ones carry `by`, the address wearing them.
export const otherHeroes = (heroes, address) => {
  const by = Object.fromEntries(Object.entries(heroes?.worn ?? {}).map(([a, w]) => [w.id, a]));
  const bonded = new Set(Object.values(heroes?.bonds ?? {}));
  return Object.values(heroes?.roster ?? {}).filter(h => by[h.seed] !== address && !bonded.has(h.seed)).map(h => ({ ...h, by: by[h.seed] ?? null }))
    .sort((a, b) => (a.by ? 1 : 0) - (b.by ? 1 : 0) || a.name.localeCompare(b.name));
};
// Coins at D&D's own exchange rates (10 cp = 1 sp, 10 sp = 1 gp, 10 gp = 1 pp), with 1 gp = $1.
// Electrum (1 ep = 5 sp) is left out, as most tables do. $63.69 -> 6 pp, 3 gp, 6 sp, 9 cp.
export const COINS = [["pp", 1000, "#e5e4e2"], ["gp", 100, "#ffd700"], ["sp", 10, "#c0c0c8"], ["cp", 1, "#d2804a"]];
export const coins = dollars => {
  let cp = Math.round((Number(dollars) || 0) * 100);
  const out = COINS.map(([unit, size, color]) => { const n = Math.floor(cp / size); cp -= n * size; return { n, unit, color }; }).filter(c => c.n > 0);
  return out.length ? out : [{ n: 0, unit: "cp", color: COINS[3][2] }];
};
export const coinText = dollars => coins(dollars).map(c => `${c.n} ${c.unit}`).join(" ");

// Followers: the hc helpers a session starts (its child terminals). Each class calls them something else;
// Claude's own subagents are summons instead, and show in the sheet's spellbook.
export const FOLLOWERS = { Wizard: "apprentice", Artificer: "construct", Fighter: "shieldbearer", Rogue: "lookout",
  Sorcerer: "familiar", Ranger: "hound", Barbarian: "packmate", Druid: "beast", Warlock: "imp", Monk: "novice",
  Paladin: "squire", Bard: "understudy", Cleric: "acolyte" };
export const followerOf = leader => FOLLOWERS[classOf(leader)] ?? "follower";
// A new session shows a rolling d20 until its hero lands, never a stand-in that turns into someone else.
// Shared "dungeon.rolling" = {address: when its roll began, or 0 when the scan couldn't read its terminal, which
// falls back to the old roll from the address}. The die stays up ROLL_MS even when the hero is ready sooner;
// dungeon-tabs (tend) starts the scan and clears landed rolls.
export const ROLL_MS = 2000;
export const DIE = "mods/dungeon-side/dice/d20.svg";
export const rolling = (address, now = Date.now()) => {
  const h = shared("dungeon.heroes"), at = shared("dungeon.rolling")?.[address];
  if (!h || at === 0) return false;
  return !h.worn?.[address] || (at !== undefined && now - at < ROLL_MS);
};
// Names, races and classes to flick past while the die rolls. Fixed per address, so a redraw doesn't restart them.
export const reel = (address, what = "name") => Array.from({ length: 12 }, (_, i) => {
  const n = hash(`${address}#reel`) + i * 7, race = RACES[n % RACES.length];
  return what === "race" ? race : what === "class" ? PARTY[n % PARTY.length] : NAMES[race][n % NAMES[race].length];
});
// "dungeon.rolling" after a scan: `scanned` is address -> whether its terminal could be read, `seen` is
// address -> when it first showed up. A label's hero (looks) was rolled in another window, so it lands at once.
export const rolls = (was, before, after, scanned, seen, looks, now = Date.now()) => {
  const out = Object.fromEntries(Object.entries(was ?? {}).filter(([a, at]) => at && now - at < ROLL_MS && after.worn[a]));
  for (const [a, ok] of Object.entries(scanned)) {
    if (!after.worn[a]) { if (!ok) out[a] = 0; }
    else if (before && !before.worn?.[a] && !looks[a]) out[a] = seen[a] ?? now;
  }
  return out;
};
// The dressed crab for a session (the die while its hero rolls), with its race's trait (horns, ears, wings, shorter).
export const crabOf = address => {
  if (rolling(address)) return DIE;
  const race = raceOf(address);
  return `mods/dungeon-side/crabs/${classOf(address).toLowerCase()}${race === "Human" ? "" : "-" + race.toLowerCase()}.svg`;
};
