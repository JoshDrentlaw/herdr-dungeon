// Checks what the Files editor makes of a file (mods/dungeon-files/edit.js).   node checks/edit-check.mjs
import { indentOf, languageOf, toDisk } from "../mods/dungeon-files/edit.js";
const indent = (text, size, tabs) => { const i = indentOf(text); return i.size === size && i.tabs === tabs; };
const cases = [
  ["an extension the editor knows", () => languageOf("a/b.php", "") === "php"],
  ["TypeScript goes by its nearest language", () => languageOf("a.d.ts", "") === "js"],
  ["an extension in capitals", () => languageOf("A.PHP", "") === "php"],
  ["a script without an extension goes by its #! line", () => languageOf("bin/x", "#!/usr/bin/env python3\n") === "py"],
  ["only a first line counts as #!", () => languageOf("bin/x", "text\n#!/bin/sh\n") === "txt"],
  ["a file known by name", () => languageOf("x/.env.local", "") === "sh" && languageOf(".gitignore", "") === "sh"],
  ["a makefile", () => languageOf("Makefile", "") === "makefile"],
  ["an unknown dotfile has no extension", () => languageOf(".foo", "") === "txt"],
  ["a file with a two-space indent", () => indent("a\n  b\n    c\n  d\n", 2, false)],
  ["a file with a four-space indent", () => indent("a\n    b\n        c\n", 4, false)],
  ["a file with tabs", () => indent("a\n\tb\n\t\tc\n", 4, true)],
  ["mostly spaces, one tab", () => indent("a\n  b\nc\n  d\n\te\n", 2, false)],
  ["a CRLF file stays CRLF, new lines too", () => toDisk("a\r\nb\nc", "a\r\nc") === "a\r\nb\r\nc"],
  ["an LF file stays LF", () => toDisk("a\nb", "a\n") === "a\nb"],
];
let failed = 0;
for (const [name, ok] of cases) { let r = false; try { r = ok(); } catch {} if (!r) { failed++; console.log("FAIL", name); } }
console.log(failed ? `${failed} failed` : `all ${cases.length} passed`);
process.exit(failed ? 1 : 0);
