// Coins split dollars at D&D's exchange rates (1 gp = $1, 10 cp = 1 sp, 10 sp = 1 gp, 10 gp = 1 pp).
const src = (await import("fs")).readFileSync(process.env.MOD ?? new URL("../mods/dungeon-side/party.js", import.meta.url).pathname, "utf8")
  .replace('import { shared } from "herdr";', "const shared = () => undefined;");
const m = await import("data:text/javascript," + encodeURIComponent(src));
const cases = [[63.69, "6 pp 3 gp 6 sp 9 cp"], [0, "0 cp"], [0.004, "0 cp"], [0.07, "7 cp"], [1, "1 gp"], [10.5, "1 pp 5 sp"],
  [92.93, "9 pp 2 gp 9 sp 3 cp"], [0.1 + 0.2, "3 sp"], [1234.56, "123 pp 4 gp 5 sp 6 cp"], [undefined, "0 cp"], [0.29, "2 sp 9 cp"], [1.15, "1 gp 1 sp 5 cp"]];
let bad = 0;
for (const [d, want] of cases) { const got = m.coinText(d); if (got !== want) { bad++; console.log(`FAIL ${d}: got "${got}", want "${want}"`); } }
console.log(bad ? `${bad} failed` : `all ${cases.length} passed`); process.exit(bad ? 1 : 0);
