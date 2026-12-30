// Checks the Quest Board's ticket/PR parsing against the live quests.js (MOD= points at a mutant copy).
import { readFileSync } from "fs";
const src = readFileSync(process.env.MOD ?? new URL("../mods/dungeon-side/quests.js", import.meta.url).pathname, "utf8");
const pick = name => src.split("\n").find(l => l.startsWith(`const ${name} =`) || l.startsWith(`export const ${name} =`)).replace(/^export /, "");
const { ticketIn, PR, branchWords, answer } = new Function(`${pick("TICKET")}\n${pick("NOT_TICKET")}\n${pick("ticketIn")}\n${pick("PR")}\n${pick("branchWords")}\n${pick("answer")}\nreturn { ticketIn, PR, branchWords, answer };`)();
const pr = s => { const m = PR.exec(s); return m && (m[1] ?? m[2]); };
const cases = [
  ["branch", ticketIn("hotfix/ABC-8558"), "ABC-8558"],
  ["worktree name is not a ticket", ticketIn("wt-8558"), undefined],
  ["House title: ticket", ticketIn("House · PR 11167 · ABC-8680"), "ABC-8680"],
  ["look-alike skipped, real one found", ticketIn("UTF-8 fix for ABC-12"), "ABC-12"],
  ["look-alike alone", ticketIn("SHA-256 hashing"), undefined],
  ["House title: PR", pr("House · PR 11167 · ABC-8680"), "11167"],
  ["review worktree: PR", pr("wt-review-11168"), "11168"],
  ["no PR", pr("Herdr configurable settings"), null],
  ["branch words: type and ticket dropped", branchWords("feature/ABC-8746-fix-login_redirect"), "fix login redirect"],
  ["branch words: lower-case ticket, no type", branchWords("abc-12-tidy-up"), "tidy up"],
  ["branch words: a bare ticket has none", branchWords("hotfix/ABC-8558"), ""],
  ["branch words: a branch with no ticket has none", branchWords("development"), ""],
  ["a hook's new title replaces the old", answer("New", { title: "Old" }, 5).title, "New"],
  ["a failed hook keeps the old title", answer("", { title: "Old" }, 5).title, "Old"],
  ["a failed hook waits its turn too", answer("", { title: "Old", at: 1 }, 5).at, 5],
  ["a hook that never answered has none", answer("", undefined, 5).title, ""],
];
let bad = 0;
for (const [name, got, want] of cases) if (got !== want) { bad++; console.log(`FAIL ${name}: got ${got}, want ${want}`); }
console.log(bad ? `${bad} failed` : `all ${cases.length} passed`);
process.exit(bad ? 1 : 0);
