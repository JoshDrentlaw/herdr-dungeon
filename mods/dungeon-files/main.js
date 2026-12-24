// A lazy file browser for the focused pane's folder.
// Dungeon: with an editor (Ctrl+S saves), and the tree beside the file when the panel is wide enough.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState } from "gpui-base";
import { spaces, panes, focused, exec, readTextFile, writeTextFile, watchFolder, theme, settings, window, props, layoutOptions } from "herdr";
import { indentOf, languageOf, toDisk } from "./edit.js";

// Dungeon: scale text by the layout's Label size. Jersey 10 gets hard to read
// below MIN px, so text that would land under it uses Geist at its original size.
const MIN = 16;
const T = n => el => { const s = Number(layoutOptions().label_size ?? 100) / 100 * n; return s >= MIN ? el.text_size(s) : el.font_family("Geist").text_size(n); };

// The panels share data in one VM, but their host tasks belong to separate copies.
const scans = globalThis[Symbol.for("herdr.repoStatus.v2")] ??= new Map();

async function repoStatus(root, on, { after, visiting, urgent, allowInactive }, cx, current) {
  const repo = JSON.stringify([on, root]), now = Date.now();
  for (const [key, scan] of scans) {
    if (scan.pollAt <= now || (!scan.pollAt && scan.task.is_done())) scans.delete(key);
  }
  while (current()) {
    let scan = scans.get(repo);
    const pending = scan && !scan.pollAt && !scan.task.is_done();
    const reusable = scan?.status?.code === 0 && Date.now() < scan.pollAt
      && (scan.started >= after || (!urgent && Date.now() < scan.watchAt));
    if (!reusable && (!pending || (visiting && scan.started !== undefined && scan.started < after))) {
      if (!allowInactive && window()?.active === false) return null;
      const next = {};
      next.task = cx.spawn(async cx => {
        await cx.sleep(25); // Let both listeners for a watch batch join before starting Git.
        if (!allowInactive && window()?.active === false) return;
        next.started = Date.now();
        try {
          next.status = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all"], { cwd: root, on });
        } catch (error) {
          next.error = error;
        } finally {
          const finished = Date.now(), duration = finished - next.started;
          const delay = duration < 500 ? 0 : Math.min(60000, 5 * duration);
          next.watchAt = finished + delay;
          next.pollAt = finished + Math.max(10000, delay);
          if (next.status?.code !== 0 && scans.get(repo) === next) scans.delete(repo);
        }
      });
      scans.set(repo, next);
      scan = next;
    }
    // Resume through our own host task, so another copy's close cannot cancel our follow-up work.
    while (current() && !scan.pollAt && !scan.task.is_done()) await cx.sleep(50);
    if (!current()) return null;
    if (!scan.pollAt) continue; // The scanning copy closed or reloaded.
    return scan;
  }
  return null;
}

function location() {
  const space = spaces().find(s => s.active), f = focused();
  const pane = f?.pane ? panes().find(p => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder, on, space: space?.id };
}
const key = () => JSON.stringify(location());
const under = (root, path) => `${root.endsWith("/") ? root : root + "/"}${path}`;
const BIG = 400000;
// The tree goes beside the file from this width (px at zoom 1).
const BESIDE = 640;
const PER_FOLDER = 500, TOTAL = 5000;

async function directory(path, on) {
  const windowsDirectory = async () => {
    // Windows PowerShell otherwise uses the console code page; exec decodes UTF-8.
    // Links keep directory attributes even when dangling; check their target.
    // Other reparse points (OneDrive's folders) have no LinkType and are folders.
    // PowerShell reads curly single quotes as quotes too, so they're doubled like '.
    const r = await exec("powershell", ["-NoProfile", "-Command", "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); & { param($p) @(Get-ChildItem -LiteralPath $p -Force -ErrorAction Stop | Where-Object Name -ne '.git' | Select-Object -First 501 | ForEach-Object { @{ name=$_.Name; dir=($_.PSIsContainer -and (-not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -or -not $_.LinkType -or ($_.Target -and [IO.Directory]::Exists(([IO.Path]::Combine([IO.Path]::GetDirectoryName($_.FullName), $_.Target[0])))))) } }) | ConvertTo-Json -Compress } '" + path.replace(/['‘’‚‛]/g, "$&$&") + "'"], { on });
    if (r.code !== 0) throw new Error(r.stderr || "Cannot list this folder");
    const result = JSON.parse(r.stdout || "[]");
    return Array.isArray(result) ? result : [result];
  };
  if (!on && window()?.platform === "windows" && !settings()?.wsl) return windowsDirectory();
  const script = 'n=0; for p in "$1"/* "$1"/.[!.]* "$1"/..?*; do [ -e "$p" ] || [ -L "$p" ] || continue; name=${p##*/}; [ "$name" = .git ] && continue; if [ -d "$p" ]; then kind=d; else kind=f; fi; printf "%s\\0%s\\0" "$kind" "$name"; n=$((n+1)); [ "$n" -gt 500 ] && break; done; test -d "$1"';
  let r;
  try { r = await exec("sh", ["-c", script, "files", path], { on }); }
  catch (e) {
    if (on && String(e).includes("cannot start sh: program not found")) return windowsDirectory();
    throw e;
  }
  if (r.code !== 0) throw new Error(r.stderr || "Cannot list this folder");
  const fields = r.stdout.split("\0"), out = [];
  for (let i = 0; i + 1 < fields.length; i += 2) out.push({ name: fields[i + 1], dir: fields[i] === "d" });
  return out;
}

export default class Files extends View {
  init(_props, cx) {
    this.saved = new Map();
    this.drafts = new Map();   // unsaved edits by absolute path: { text, base }
    this.entries = new Map(); this.folders = new Set(); this.pending = new Set(); this.marks = {};
    this.refresh(cx);
    // Also while another window has the keyboard: an agent's edits show as they land.
    cx.timer.every(2000, cx => { if (this.full && window()?.visible) cx.spawn(async cx => { if (await this.follow()) cx.notify(); }); });
    cx.timer.every(500, cx => this.refreshIfDue(cx));
  }

  refreshIfDue(cx) {
    const active = window()?.active !== false, context = this.context;
    const refocused = active && this.windowActive === false;
    this.windowActive = active;
    if (!context) return;
    if (refocused && (context.dirtyAt || !context.watch)) context.catchUp = true;
    if (!active || this.loading) return;
    const now = Date.now();
    if (context.catchUp || (context.dirtyAt && now >= context.watchAt) || now >= context.pollAt) this.refresh(cx);
  }

  watch(root, context, cx) {
    if (context.on || context.watch?.root === root) return;
    context.watch?.pending?.cancel();
    const watch = { root };
    context.watch = watch;
    cx.spawn(async cx => {
      try {
        while (this.context === context && context.watch === watch) {
          watch.pending = watchFolder(root);
          const paths = await watch.pending;
          if (paths.length && context.watch === watch && this.current(context)) {
            context.dirtyAt = Date.now() + 1;
            this.refreshIfDue(cx);
          }
        }
      } catch {
        if (context.watch === watch) context.watch = null;
      }
    });
  }

  current(context) {
    return this.context === context && key() === context.key;
  }

  async loadFolder(path, context) {
    const { on, cwd: root } = context;
    const entries = await directory(path ? under(root, path) : root, on);
    if (!this.current(context) || (path && !this.folders.has(path))) return;
    const used = [...this.entries.entries()].filter(([p]) => p !== path).reduce((n, [, e]) => n + e.length, 0);
    this.entries.set(path, entries.slice(0, Math.max(0, Math.min(PER_FOLDER, TOTAL - used))).sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name)));
    if (entries.length > PER_FOLDER || used + entries.length > TOTAL) this.limited = true;
  }

  refresh(cx) {
    const { cwd, on } = location(), next = key();
    const visiting = next !== this.context?.key;
    if (visiting) {
      if (this.context) {
        this.saved.set(this.context.key, { folders: this.folders, file: this.file });
        this.context.watch?.pending?.cancel();
      }
      const saved = this.saved.get(next);
      this.context = { key: next, cwd, on, dirtyAt: 0 }; this.root = cwd; this.on = on; this.entries = new Map(); this.folders = new Set(saved?.folders);
      this.pending = new Set(); this.marks = {}; this.show(null); this.error = null; this.limited = false;
      this.loading = false;
      if (saved?.file) this.show(saved.file, cx);
    }
    const context = this.context;
    const now = Date.now();
    if (!cwd) {
      context.catchUp = false;
      context.dirtyAt = 0;
      context.pollAt = now + 10000;
      return;
    }
    if (this.loading) return;
    if (context.catchUp && !context.dirtyAt) context.dirtyAt = now + 1;
    const request = {
      after: visiting ? now + 1 : context.dirtyAt || (context.lastStatus ?? -1) + 1,
      visiting,
      urgent: visiting || context.catchUp,
      allowInactive: visiting,
    };
    context.catchUp = false;
    context.pollAt = context.watchAt = now + 10000;
    this.loading = true;
    this.limited = false;
    cx.spawn(async cx => {
      try {
        this.watch(cwd, context, cx);
        const dirtyAtListing = context.dirtyAt;
        for (const path of ["", ...this.folders]) {
          if (!this.current(context)) return;
          await this.loadFolder(path, context);
        }
        const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on }).catch(() => null);
        if (!this.current(context)) return;
        const marks = {};
        let covered = dirtyAtListing;
        if (top?.code === 0) {
          const root = top.stdout.trim();
          const scan = await repoStatus(root, on, request, cx, () => this.context === context);
          if (!scan || !this.current(context)) return;
          const { status, started, pollAt, watchAt } = scan;
          context.lastStatus = started;
          context.pollAt = pollAt;
          context.watchAt = watchAt;
          covered = Math.min(dirtyAtListing, started);
          if (request.urgent && request.after > started) context.catchUp = true;
          if (status?.code === 0) for (const entry of status.stdout.split("\0").filter(Boolean).slice(0, TOTAL)) {
            const xy = entry.slice(0, 2);
            marks[under(root, entry.slice(3))] = xy === "??" || xy.includes("A") ? "A" : xy.includes("U") ? "U" : xy.includes("D") ? "D" : "M";
          }
        } else {
          context.watchAt = Date.now();
        }
        if (!this.current(context)) return;
        if (context.dirtyAt <= covered) context.dirtyAt = 0;
        this.marks = marks; this.error = null;
      } catch (e) { if (this.current(context)) this.error = String(e); }
      finally {
        if (this.context === context) this.loading = false;
        cx.notify();
      }
    });
  }

  toggle(path, cx) {
    if (this.folders.has(path)) {
      for (const folder of [...this.folders]) if (folder === path || folder.startsWith(path + "/")) {
        this.folders.delete(folder);
        this.entries.delete(folder);
      }
    } else {
      this.folders.add(path);
      if (!this.entries.has(path) && !this.pending.has(path)) {
        const context = this.context;
        this.pending.add(path);
        cx.spawn(async cx => {
          try { await this.loadFolder(path, context); }
          catch (e) { if (this.current(context)) this.error = String(e); }
          finally { if (this.context === context) this.pending.delete(path); cx.notify(); }
        });
      }
    }
    cx.notify();
  }

  unsaved(path) { return path === this.file ? this.dirty : !this.on && this.drafts.has(under(this.root, path)); }

  // The text itself decides, not this.dirty: that one follows the editor's change event, only for drawing.
  edited() { return Boolean(this.code && this.full) && this.code.value() !== this.start; }

  // Puts the open file's unsaved edits aside, so another file, or another space, can show meanwhile.
  stash() {
    if (!this.code || !this.full) return;
    if (this.edited()) this.drafts.set(this.full, { text: this.code.value(), base: this.base });
    else this.drafts.delete(this.full);
  }

  show(path, cx) {
    this.stash();
    this.code?.release(); this.code = null; this.file = path; this.fileError = null;
    this.full = null; this.base = null; this.dirty = false; this.stale = false; this.note = null; this.locked = null;
    if (!path || !cx) return;
    const context = this.context, full = under(this.root, path), on = this.on;
    const showing = this.showing = {};
    cx.spawn(async cx => {
      try {
        const text = await readTextFile(full, { on });
        if (this.showing !== showing || this.file !== path || !this.current(context)) return;
        const draft = on ? null : this.drafts.get(full);
        if (text === null && !draft) { this.fileError = "This file is no longer available"; return; }
        if (text?.includes("\0")) { this.fileError = "Binary file · no text preview"; return; }
        const t = theme(), base = draft?.base ?? text, indent = indentOf(base), big = base.length > BIG;
        const make = (value, readonly) => EditorState.new({ language: languageOf(path, base), readonly, value, tab_size: indent.size, hard_tabs: indent.tabs,
          syntax: { keyword: t.ansi5, string: t.ansi2, comment: t.muted, function: t.ansi4, type: t.ansi3, number: t.ansi1, boolean: t.ansi1, constant: t.ansi6, variable: t.foreground, operator: t.ansi6 } });
        const code = make(big ? base.slice(0, BIG) + "\n… (file truncated)" : base, Boolean(on) || big);
        // What the editor made of the text. If it can't be turned back into the file as it was, editing could
        // change lines you never touched, so the file stays read-only.
        const start = code.value(), exact = big || toDisk(start, base) === base;
        this.locked = on ? "read-only: on another machine" : big ? "read-only: too large" : exact ? null : "read-only: mixed line endings";
        this.code = code;
        if (!exact) { this.code = make(base, true); code.release(); }
        this.base = base; this.start = start; this.stale = Boolean(draft) && draft.base !== text;
        if (this.locked) return;
        this.full = full;
        if (draft) { code.set_value(draft.text); this.dirty = true; }
        code.on("change", (_e, cx) => {
          if (this.code !== code) return;
          const dirty = code.value() !== this.start;
          if (dirty !== this.dirty) { this.dirty = dirty; cx.notify(); }
        });
      } catch { if (this.showing === showing) this.fileError = "Cannot preview this file (binary, too large, or unreadable)"; }
      finally { cx.notify(); }
    });
  }

  // The open file changed on disk (an agent edited it): shows the new text, unless you have unsaved edits.
  // True if there's something new to draw.
  async follow() {
    const code = this.code, full = this.full;
    if (!code || !full) return false;
    const text = await readTextFile(full).catch(() => undefined);
    if (text === undefined || this.code !== code || this.saving) return false;
    const stale = this.stale;
    if (text === this.base) { this.stale = false; return stale; }
    if (this.edited() || text === null || text.includes("\0") || text.length > BIG) { this.stale = true; return !stale; }
    const at = code.selected_range();
    code.set_value(text);
    this.base = text; this.start = code.value(); this.dirty = false; this.stale = false;
    const end = this.start.length;
    code.set_selected_range({ start: Math.min(at.start, end), end: Math.min(at.end, end) });
    return true;
  }

  save(cx) {
    const code = this.code, full = this.full;
    if (!code || !full || !this.edited() || this.saving) return;
    const value = code.value(), text = toDisk(value, this.base);
    this.saving = true; this.note = null;
    cx.spawn(async cx => {
      try {
        // Refused if the file isn't what it was when you opened it.
        await writeTextFile(full, text, this.base);
        this.drafts.delete(full);
        if (this.code === code) { this.base = text; this.start = value; this.dirty = code.value() !== value; this.stale = false; }
      } catch (e) {
        if (this.code === code) { if (String(e).includes("changed outside")) this.stale = true; else this.note = `Not saved: ${e?.message ?? e}`; }
      } finally { this.saving = false; cx.notify(); }
    });
  }

  // Drops your edits and shows the file as it is on disk.
  reload(cx) {
    this.drafts.delete(this.full);
    this.code?.release(); this.code = null;   // so show() doesn't put the edits aside again
    this.show(this.file, cx);
    cx.notify();
  }

  rows(prefix, depth, out, t) {
    if (out.length >= TOTAL || depth > 40) return out;
    for (const entry of this.entries.get(prefix) ?? []) {
      if (out.length >= TOTAL) break;
      const path = prefix ? `${prefix}/${entry.name}` : entry.name, open = this.folders.has(path), mark = this.marks[under(this.root, path)];
      out.push(h_flex().id(`file-${path}`).h(28).flex_none().pl(8 + depth * 18).pr(8).gap(7).items_center().rounded(7).cursor_pointer().when(this.file === path, el => el.bg(t.selected)).hover(s => s.bg(t.hover))
        .on_click((_e, cx) => entry.dir ? this.toggle(path, cx) : this.show(path, cx))
        .child(entry.dir ? svg(`mods/dungeon-files/chevron-${open ? "down" : "right"}.svg`).size(12).flex_none().text_color(t.dim) : div().w(12).flex_none())
        .child(svg(`mods/dungeon-files/${entry.dir ? "folder" : "file"}.svg`).size(14).flex_none().text_color(t.muted))
        .child(div().flex_1().min_w(0).truncate().child(entry.name))
        .when(this.unsaved(path), el => el.child(div().size(7).flex_none().bg(t.accent)))
        .when(Boolean(mark), el => el.child(div().map(T(11)).text_color(mark === "A" ? t.ansi2 : mark === "D" || mark === "U" ? t.ansi1 : t.blocked).child(mark))));
      if (entry.dir && open) this.rows(path, depth + 1, out, t);
    }
    return out;
  }

  render(cx) {
    if (key() !== this.context?.key) this.refresh(cx);
    else this.refreshIfDue(cx);
    const t = theme();
    const font = this.code ? settings() : null;
    const bare = props()?.bare === true;
    const beside = (this.width ?? 0) / settings().zoom >= BESIDE;
    const tree = v_flex().id("files-tree").min_h(0).overflow_y_scrollbar().p(6).children(this.rows("", 0, [], t))
      .when(Boolean(this.error) || !this.entries.get("")?.length, el => el.child(div().p(8).map(T(12)).text_color(t.dim).child(this.error || (this.loading ? "Loading files…" : this.root ? "No files" : "No folder"))))
      .when(this.limited, el => el.child(div().p(8).map(T(11)).text_color(t.dim).child("File list limited to 500 entries per folder and 5,000 total")));
    const button = (id, label, tip, color, action) => div().id(id).flex_none().px(8).border(1).border_color(t.border).text_color(color).cursor_pointer()
      .hover(s => s.bg(t.hover)).tooltip(tip).on_click((_e, cx) => action(cx)).child(label);
    const file = () => this.code
      ? Editor.new(this.code).font_family(font.font_family).text_size(font.font_size).flex_1().min_h(0)
      : div().p(12).text_color(t.dim).child(this.fileError || "Loading file…");
    return v_flex().id("files").size_full().min_h(0).overflow_hidden().text_color(t.foreground).map(T(13))
      .on_size_change(({ width }, cx) => { if (width !== this.width) { this.width = width; cx.notify(); } })
      .on_key_down((e, cx) => {
        if (e.key !== "s" || !(e.modifiers.control || e.modifiers.platform) || e.modifiers.alt || e.modifiers.shift) return;
        cx.stop_propagation(); this.save(cx); cx.notify();
      })
      .when(!bare, el => el.rounded(10).bg(t.background).border_1().border_color(t.border))
      .child(h_flex().h(bare ? 32 : 42).flex_none().px(14).gap(8).items_center()
        .when(bare, el => el.map(T(12.5)))
        .when(!bare, el => el.border_b(1).border_color(t.border))
        .when(Boolean(this.file) && !beside, el => el.child(div().id("files-back").w(20).cursor_pointer().text_color(t.muted).on_click((_e, cx) => { this.show(null); cx.notify(); }).child("←")))
        .child((bare ? div().font_medium() : div().font_semibold()).child("Files"))
        .child(div().flex_1().min_w(0).truncate().text_right().map(T(bare ? 12.5 : 12)).text_color(this.dirty ? t.foreground : t.dim).child(this.file ?? this.root?.split(/[\\/]/).pop() ?? ""))
        .when(Boolean(this.locked), el => el.child(div().flex_none().text_color(t.dim).child(this.locked)))
        .when(this.dirty, el => el.child(button("files-save", this.saving ? "Saving…" : "Save", "Save this file (Ctrl+S)", t.accent, cx => { this.save(cx); cx.notify(); }))))
      .when(this.stale || Boolean(this.note), el => el.child(h_flex().flex_none().px(14).py(4).gap(8).items_center().bg(t.raised).map(T(12)).text_color(t.blocked)
        .child(div().flex_1().min_w(0).child(this.stale ? "This file changed on disk since you opened it, so your edits can't be saved over it." : this.note))
        .when(this.stale, el => el.child(button("files-reload", "Drop my edits", "Show the file as it is on disk", t.foreground, cx => this.reload(cx))))))
      .when(beside, el => el.child(h_flex().flex_1().min_h(0).items_start().border_t(1).border_color(t.border)
        .child(tree.w(280).flex_none().h_full())
        .child(v_flex().flex_1().min_w(0).h_full().border_l(1).border_color(t.border)
          .child(this.file ? file() : div().p(12).text_color(t.dim).child("Pick a file to read or edit it")))))
      .when(!beside && !this.file, el => el.child(tree.flex_1()))
      .when(!beside && Boolean(this.file), el => el.child(file()));
  }
}
