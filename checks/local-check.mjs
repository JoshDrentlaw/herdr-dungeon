// Checks the reader for your own menu items (dungeon-side/local.js, dungeon.local.json). MOD= points at a mutant copy.
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { spawnSync } from "child_process";
import { tmpdir } from "os";
const src = readFileSync(process.env.MOD ?? new URL("../mods/dungeon-side/local.js", import.meta.url).pathname, "utf8");
const { parseLocal, localItems, replaceRows, tabCommand } = await import(`data:text/javascript,${encodeURIComponent(src)}`);

const HOME = "/home/a.b";
const down = { label: "down {2}", folder: "~/dev/(?:[^/]+-wt/)?(wt|ll)(?:-review)?-(\\d+)", run: ["~/bin/tree", "down", "{2}", "a~/b"], tab: "bye {2}" };
const read = menus => parseLocal(JSON.stringify({ menus }), HOME);
const errors = item => read({ realm: [item] }).errors.join("; ");
const at = (folder, item = down) => localItems(read({ worktree: [item] }), "worktree", folder, HOME)[0];
const mixed = read({ realm: [{ label: "bad" }, { label: "good", dialog: "x" }] });
const run = ["x"];
const labels = rows => replaceRows(rows).map(r => r.label).join();

// Runs a tab's real command with stand-ins for hc and herdr-app, and returns what they and the item were asked.
function ran(item, ends) {
  const dir = mkdtempSync(`${tmpdir()}/local-check-`), log = `${dir}/log`;
  for (const name of ["hc", "herdr-app", "work"]) {
    writeFileSync(`${dir}/${name}`, `#!/bin/bash\n[ "$1" = ls ] && { echo '{"terminal":"t1","pane":"p1"}'; exit; }\necho "${name}: $*" >> "${log}"\n[ "$1" != fail ]\n`);
    chmodSync(`${dir}/${name}`, 0o755);
  }
  writeFileSync(log, "");
  const [cmd, ...args] = tabCommand(item, ends);
  spawnSync(cmd, args, { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, HC_TERMINAL_ID: "t1" } });
  const out = readFileSync(log, "utf8").trim().split("\n");
  rmSync(dir, { recursive: true });
  return out;
}
const CLOSED_TAB = "herdr-app: do pane.close --pane p1", CLOSED_SPACE = "herdr-app: do space.close --id sp1 --confirmed true";
const closing = { run: ["work", "down"], then: "close-space" };

const cases = [
  ["no file: no items, no errors", () => parseLocal(null, HOME), { newMenu: null, menus: { realm: [], worktree: [], follower: [] }, errors: [] }],
  ["broken JSON is reported", () => parseLocal("{", HOME).errors[0]?.startsWith("not valid JSON"), true],
  ["newMenu is read", () => parseLocal('{"newMenu":"mine"}', HOME).newMenu, "mine"],
  ["a bad item is named by its place", () => mixed.errors, ["menus.realm[0]: needs either dialog or run"]],
  ["a bad item leaves the others working", () => mixed.menus.realm.map(i => i.label), ["good"]],
  ["an unknown menu is reported", () => read({ relm: [] }).errors, ["menus.relm: unknown menu"]],
  ["dialog and run together are refused", () => errors({ label: "a", dialog: "x", run }), "menus.realm[0]: needs either dialog or run"],
  ["run must be a list", () => errors({ label: "a", run: "rm -rf" }), "menus.realm[0]: run must be a list of strings"],
  ["a bad regex is reported", () => errors({ label: "a", run, folder: "(" }), "menus.realm[0]: folder isn't a valid regex"],
  ["a number past the last group is refused", () => errors({ label: "a", run: ["x", "{2}"], folder: "~/(a)" }), "menus.realm[0]: {2} has no group in folder"],
  ["a number with no folder is refused", () => errors({ label: "a {0}", run }), "menus.realm[0]: {0} has no group in folder"],
  ["an unknown then is refused", () => errors({ label: "a", run, then: "explode" }), 'menus.realm[0]: then can only be "close-space", with run, in the realm or worktree menu'],
  ["an unknown first is refused", () => read({ follower: [{ label: "a", run, first: "explode" }] }).errors[0], 'menus.follower[0]: first can only be "dismiss", with run, in the follower menu'],
  ["dismiss outside the follower menu is refused", () => errors({ label: "a", run, first: "dismiss" }), 'menus.realm[0]: first can only be "dismiss", with run, in the follower menu'],
  ["close-space in the follower menu is refused", () => read({ follower: [{ label: "a", run, then: "close-space" }] }).errors[0], 'menus.follower[0]: then can only be "close-space", with run, in the realm or worktree menu'],
  ["label is filled in", () => at(`${HOME}/dev/wt-12`)?.label, "down 12"],
  ["tab is filled in", () => at(`${HOME}/dev/wt-12`)?.tab, "bye 12"],
  ["run is filled in, and only a leading ~ is home", () => at(`${HOME}/dev/wt-12`)?.run, [`${HOME}/bin/tree`, "down", "12", "a~/b"]],
  ["a folder per app matches too", () => at(`${HOME}/dev/app-wt/ll-review-34`)?.run[2], "34"],
  ["root is the checkout, from a folder deeper in it", () => at(`${HOME}/dev/wt-12/src/deep`)?.root, `${HOME}/dev/wt-12`],
  ["a longer folder name is not a match", () => at(`${HOME}/dev/wt-12-old`), undefined],
  ["a match must begin at the start", () => at(`/backup${HOME}/dev/wt-12`), undefined],
  ["dots in home are plain dots", () => at("/home/aXb/dev/wt-12"), undefined],
  ["no folder is no match", () => at(null), undefined],
  ["an item with no pattern shows anywhere", () => at("/elsewhere", { label: "any", run })?.root, null],
  ["a filled-in value isn't filled in again", () => at("/x/{2}/y", { label: "{1}", folder: "/x/([^/]+)/(y)", run })?.label, "{2}"],
  ["a row takes the place of the one it replaces", () => labels([{ label: "A" }, { label: "B" }, { label: "mine", replaces: "A" }]), "mine,B"],
  ["a row whose target isn't there stays", () => labels([{ label: "B" }, { label: "mine", replaces: "A" }]), "B,mine"],
  ["a tab closes itself when its run succeeds", () => ran({ run: ["work", "up"] }), ["work: up", CLOSED_TAB]],
  ["a failed run closes nothing", () => ran({ ...closing, run: ["work", "fail"] }, { space: "sp1" }), ["work: fail"]],
  ["close-space closes the space", () => ran(closing, { space: "sp1" }), ["work: down", CLOSED_SPACE]],
  ["a visitor row closes its tab, never its host's space", () => ran(closing, { space: null }), ["work: down", CLOSED_TAB]],
  ["dismiss ends the follower before the run", () => ran({ run: ["work", "down"], first: "dismiss" }, { follower: "t9" }), ["hc: kill t9", "hc: wait t9", "hc: rm t9", "work: down", CLOSED_TAB]],
  ["a follower stays when the item doesn't dismiss it", () => ran({ run: ["work", "up"] }, { follower: "t9" }), ["work: up", CLOSED_TAB]],
  ["words from a folder's name are never run", () => ran({ run: ["work", "$(work oops); work oops"] })[0], "work: $(work oops); work oops"],
];
let bad = 0;
for (const [name, get, want] of cases) {
  let got;
  try { got = JSON.stringify(get()); } catch (e) { got = `threw ${e.message}`; }
  if (got !== JSON.stringify(want)) { bad++; console.log(`FAIL ${name}: got ${got}, want ${JSON.stringify(want)}`); }
}
console.log(bad ? `${bad} failed` : `all ${cases.length} passed`);
process.exit(bad ? 1 : 0);
