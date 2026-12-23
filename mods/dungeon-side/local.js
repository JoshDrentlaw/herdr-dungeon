// Your own menu items: ~/.config/herdr-app/dungeon.local.json (gitignored) adds rows to the sidebar's menus.
// Pure on purpose (no "herdr" import), so checks/local-check.mjs runs it as it is.
//
// { "newMenu": "my-new-menu",            the mod "+" opens instead of Herdr's new-menu
//   "menus": {
//     "realm":    [item, ...],           any space in a git repo, worktrees included
//     "worktree": [item, ...],           a linked worktree only
//     "follower": [item, ...] } }        a follower's menu
//
// An item has a "label" and one of:
//   "dialog": "<mod>"                    opens that mod, with "props" and optional "width" / "height"
//   "run": ["program", "arg", ...]       runs in a new tab, named by "tab" (else the label)
// and may have:
//   "icon":     one of Herdr's icon names
//   "folder":   a regex the folder must match, from its start and up to a "/" or its end. "~" is home. Its
//               groups fill {1}, {2}, ... in label, tab and run; {0} is the whole match.
//   "replaces": the label of a built-in row to show this one in place of
//   "first":    "dismiss" (follower only): ends the follower's session before run. Asks for a second click,
//               and hides while another live session is in the matched folder
//   "then":     "close-space" (realm and worktree only): closes the space once run succeeds
// A run's tab closes itself on success; a failure stays to be read. A dialog also gets the space and folder.
const MENUS = ["realm", "worktree", "follower"];
const isText = s => typeof s === "string" && s !== "";
const isObject = o => o != null && typeof o === "object" && !Array.isArray(o);
const literal = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pattern = (folder, home) => new RegExp(`^(?:${folder.replace(/^\^?~(?=\/)/, () => literal(home))})(?=/|$)`);

// Why an item can't be used, or null.
function wrong(item, home, menu) {
  if (!isObject(item)) return "must be an object";
  if (!isText(item.label)) return "needs a label";
  if ((item.dialog === undefined) === (item.run === undefined)) return "needs either dialog or run";
  if (item.dialog !== undefined && !isText(item.dialog)) return "dialog must be a mod's name";
  if (item.run !== undefined && !(Array.isArray(item.run) && isText(item.run[0]) && item.run.every(a => typeof a === "string"))) return "run must be a list of strings";
  if (item.tab !== undefined && !isText(item.tab)) return "tab must be text";
  if (item.first !== undefined && !(item.first === "dismiss" && item.run && menu === "follower")) return 'first can only be "dismiss", with run, in the follower menu';
  if (item.then !== undefined && !(item.then === "close-space" && item.run && menu !== "follower")) return 'then can only be "close-space", with run, in the realm or worktree menu';
  let groups = -1;
  if (item.folder !== undefined) {
    if (!isText(item.folder)) return "folder must be a regex";
    // An empty alternative always matches, so the result's length tells how many groups there are.
    try { pattern(item.folder, home); groups = new RegExp(`${item.folder}|`).exec("").length - 1; } catch { return "folder isn't a valid regex"; }
  }
  // A number with no group would reach the command as an empty argument.
  const lost = [item.label, item.tab ?? "", ...(item.run ?? [])].join("\n").match(/\{\d+\}/g)?.find(p => Number(p.slice(1, -1)) > groups);
  return lost ? `${lost} has no group in folder` : null;
}

// The file's text (null: no file) -> { newMenu, menus, errors }. A bad item is left out and named in errors;
// the others still work.
export function parseLocal(text, home) {
  const out = { newMenu: null, menus: { realm: [], worktree: [], follower: [] }, errors: [] };
  if (text == null) return out;
  let raw;
  try { raw = JSON.parse(text); } catch (e) { out.errors.push(`not valid JSON: ${e.message}`); return out; }
  if (!isObject(raw)) { out.errors.push("must be an object"); return out; }
  if (isText(raw.newMenu)) out.newMenu = raw.newMenu;
  else if (raw.newMenu !== undefined) out.errors.push("newMenu must be a mod's name");
  if (raw.menus !== undefined && !isObject(raw.menus)) { out.errors.push("menus must be an object"); return out; }
  for (const [menu, items] of Object.entries(raw.menus ?? {})) {
    if (!MENUS.includes(menu)) { out.errors.push(`menus.${menu}: unknown menu`); continue; }
    if (!Array.isArray(items)) { out.errors.push(`menus.${menu}: must be a list`); continue; }
    items.forEach((item, i) => {
      const why = wrong(item, home, menu);
      if (why) out.errors.push(`menus.${menu}[${i}]: ${why}`);
      else out.menus[menu].push(item);
    });
  }
  return out;
}

// The items a menu shows for a folder, filled in. root: the part of the folder the pattern matched (the
// checkout itself, when the session sits deeper in it), or null for an item with no pattern.
export function localItems(config, menu, folder, home) {
  return config.menus[menu].flatMap(item => {
    const m = item.folder === undefined ? null : pattern(item.folder, home).exec(folder ?? "");
    if (item.folder !== undefined && !m) return [];
    // One pass, so a folder name that contains "{1}" is never filled in again.
    const fill = s => m ? s.replace(/\{(\d+)\}/g, (_, n) => m[n] ?? "") : s;
    return [{ ...item, label: fill(item.label), tab: fill(item.tab ?? item.label), root: m?.[0] ?? null,
      ...(item.run && { run: item.run.map(a => fill(a.replace(/^~(?=\/)/, () => home))) }) }];
  });
}

// Puts each row that replaces another in that row's place; one that replaces nothing here stays where it is.
export function replaceRows(rows) {
  const has = label => rows.some(r => !r.replaces && r.label === label);
  return rows.filter(r => !r.replaces || !has(r.replaces)).flatMap(r => {
    const by = r.replaces ? [] : rows.filter(x => x.replaces === r.label);
    return by.length ? by : [r];
  });
}

// On success the tab closes its own pane.
const CLOSE_SELF = `herdr-app do pane.close --pane "$(herdr-app ls | jq -r --arg t "$HC_TERMINAL_ID" '.. | objects | select(.terminal? == $t) | .pane')" >/dev/null`;

// The argv for a run item's tab. follower: the terminal "first" ends. space: the one "then" closes, or null
// for a visitor row, whose space is its host's and must stay. The item's words are passed as arguments,
// never put in the script, so a folder's name can't run anything.
export function tabCommand(item, { follower = null, space = null } = {}) {
  const first = item.first && follower ? 'hc kill "$0"; hc wait "$0" >/dev/null 2>&1; hc rm "$0"; ' : "";
  const closes = item.then === "close-space" && space;
  const then = closes ? 'herdr-app do space.close --id "$0" --confirmed true >/dev/null' : CLOSE_SELF;
  return ["bash", "-c", `${first}"$@" && ${then}`, (closes ? space : follower) ?? "tab", ...item.run];
}
