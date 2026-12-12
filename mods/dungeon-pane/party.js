// Master copy. dungeon-pane, dungeon-sheet, dungeon-tabs and dungeon-toast hold identical copies (Herdr blocks
// imports and symlinks across mod folders): after editing, cp this file over theirs.
import { shared } from "herdr";

// Dungeon: the party, shared by every dungeon mod. Each session rolls a class from its terminal
// address, so it keeps the same class for as long as the terminal lives. Adding a class reshuffles
// everyone once. Dr. House reviews are Clerics: dungeon-tabs spots them and shares "dungeon.classes".
export const PARTY = ["Wizard", "Artificer", "Fighter", "Rogue", "Sorcerer", "Ranger", "Barbarian", "Druid", "Warlock", "Monk", "Paladin", "Bard"];
// Each class's color, a theme ANSI slot so it follows the theme.
export const CLASS_COLORS = {
  Wizard: "ansi13", Warlock: "ansi5", Sorcerer: "ansi9", Barbarian: "ansi1", Artificer: "ansi11", Paladin: "ansi3",
  Fighter: "ansi12", Monk: "ansi4", Rogue: "ansi2", Ranger: "ansi10", Druid: "ansi6", Bard: "ansi14", Cleric: "ansi15",
};
export const hash = s => { let h = 0; for (const c of s ?? "") h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
const roll = address => PARTY[hash(address) % PARTY.length];
export const classOf = address => shared("dungeon.classes")?.[address] ?? roll(address);

// Race and name roll from the address too, each with its own salt so they don't move in step with the class.
// Adding a race reshuffles races and names once. Human crabs are the plain <class>.svg; every other race
// has <class>-<race>.svg, and the sheet portrait has a body for each.
export const RACES = ["Human", "Elf", "Dwarf", "Halfling", "Gnome", "Dragonborn", "Orc", "Tiefling", "Goliath", "Aasimar", "Fey"];
// The Cleric is only ever Dr. House (see classOf), so he doesn't roll: always House the Human Cleric.
export const raceOf = address => classOf(address) === "Cleric" ? "Human" : RACES[hash(`${address}#race`) % RACES.length];
const NAMES = {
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
export const nameOf = address => { if (classOf(address) === "Cleric") return "House"; const names = NAMES[raceOf(address)]; return names[hash(`${address}#name`) % names.length]; };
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
// The dressed crab for a session, with its race's trait (horns, ears, wings, shorter).
export const crabOf = address => {
  const race = raceOf(address);
  return `mods/dungeon-side/crabs/${classOf(address).toLowerCase()}${race === "Human" ? "" : "-" + race.toLowerCase()}.svg`;
};
