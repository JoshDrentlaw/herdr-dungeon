// Checks the Quest Board's ticket/PR parsing against the live quests.js (MOD= points at a mutant copy).
import { readFileSync } from "fs";
const src = readFileSync(process.env.MOD ?? new URL("../mods/dungeon-side/quests.js", import.meta.url).pathname, "utf8");
const pick = name => src.split("\n").find(l => l.startsWith(`const ${name} =`) || l.startsWith(`export const ${name} =`)).replace(/^export /, "");
const { ticketIn, PR, branchWords } = new Function(`${pick("TICKET")}\n${pick("NOT_TICKET")}\n${pick("ticketIn")}\n${pick("PR")}\n${pick("branchWords")}\nreturn { ticketIn, PR, branchWords };`)();
const pr = s => { const m = PR.exec(s); return m && (m[1] ?? m[2]); };
const cases = [
  ["branch", ticketIn("hotfix/MOSS-8558"), "MOSS-8558"],
  ["worktree name is not a ticket", ticketIn("wt-8558"), undefined],
  ["House title: ticket", ticketIn("House · PR 11167 · MOSS-8680"), "MOSS-8680"],
  ["look-alike skipped, real one found", ticketIn("UTF-8 fix for MOSS-12"), "MOSS-12"],
  ["look-alike alone", ticketIn("SHA-256 hashing"), undefined],
  ["House title: PR", pr("House · PR 11167 · MOSS-8680"), "11167"],
  ["review worktree: PR", pr("wt-review-11168"), "11168"],
  ["no PR", pr("Herdr configurable settings"), null],
  ["branch words: type and ticket dropped", branchWords("feature/MOSS-8746-fix-login_redirect"), "fix login redirect"],
  ["branch words: lower-case ticket, no type", branchWords("moss-12-tidy-up"), "tidy up"],
  ["branch words: a bare ticket has none", branchWords("hotfix/MOSS-8558"), ""],
  ["branch words: a branch with no ticket has none", branchWords("development"), ""],
];
let bad = 0;
for (const [name, got, want] of cases) if (got !== want) { bad++; console.log(`FAIL ${name}: got ${got}, want ${want}`); }
console.log(bad ? `${bad} failed` : `all ${cases.length} passed`);
process.exit(bad ? 1 : 0);
