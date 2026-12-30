// Moves a live terminal (a session, with its history) into another space, without restarting it.
// terminal.park takes its pane away and clears its herdr.space/herdr.tab labels; once that lands, new
// labels place it again. A space id Herdr already has gets a new tab there; an id it doesn't know becomes
// a new space, named after the terminal's folder. Herdr doesn't follow a relabel of a terminal that
// still has its pane, hence the park. Park lands later (pending), so the script waits for its labels
// to clear first: labelling sooner gets wiped by the park.
import { exec, notify, panes, run } from "herdr";

const id = prefix => prefix + Array.from({ length: 32 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");

const SCRIPT = `for i in $(seq 50); do hc get "$0" | grep -q '"herdr.space"' || exec hc label "$0" "herdr.space=$1" "herdr.tab=$2"; sleep 0.1; done; exit 1`;

// The machine a session runs on: null for this one ("vps/t7" is on vps).
const machineOf = address => address.includes("/") ? address.split("/")[0] : null;
// A space's id as its own machine's labels write it: without the "vps/" this app puts in front.
export const labelId = (address, space) => { const m = machineOf(address); return m && space.startsWith(`${m}/`) ? space.slice(m.length + 1) : space; };
// The space for a session's folder, on the session's own machine.
export const realmOf = (spaces, address, cwd) => spaces.find(s => (s.machine ?? null) === machineOf(address) && s.folder === cwd);

// space: an existing space's id, or null for a new space of its own. A failed move leaves the terminal
// running but paneless, so the toast's click gives it a pane back.
// A helper that was never kept has no pane and no labels: it only needs the labels.
export async function moveTerminal(address, space = null) {
  if (panes().some(p => p.terminal === address)) run("terminal.park", { terminal: address });
  const r = await exec("sh", ["-c", SCRIPT, address, space ? labelId(address, space) : id("sp"), id("tb")]).catch(() => ({ code: 1 }));
  if (r.code !== 0) notify({ title: "Move didn't finish", body: `${address} is still running. Click to show it again.`,
    level: "error", action: { name: "terminal.keep", args: { terminal: address } } });
}
