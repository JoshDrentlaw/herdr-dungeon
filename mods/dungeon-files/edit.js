// Dungeon: what the Files editor needs to know about a file's text.

// The editor highlights by these names. A file without a known extension goes by its name, then its #! line.
const EXT = { ts: "js", tsx: "js", mts: "js", cts: "js", jsx: "js", mjs: "js", cjs: "js", toml: "yaml", jsonc: "json", lock: "json", jsonl: "json",
  svelte: "html", vue: "html", svg: "html", xml: "html", twig: "html", htm: "html", phtml: "php", inc: "php", tpl: "php",
  zsh: "sh", conf: "sh", ini: "sh", cnf: "sh", env: "sh", service: "sh", timer: "sh", scss: "css", less: "css" };
const NAMES = [[/^\.env|^\.?(bash|zsh|git|docker|npm|editor)[a-z_]*$|^\.profile$|^(Dockerfile|Caddyfile)/i, "sh"], [/^(GNU)?makefile$/i, "makefile"]];
const SHEBANG = [[/\b(ba|z|da|k)?sh\b/, "sh"], [/\bpython/, "py"], [/\b(node|bun|deno)\b/, "js"], [/\bphp/, "php"], [/\bruby\b/, "rb"], [/\bperl\b/, "pl"]];
export function languageOf(path, text) {
  const name = path.split(/[\\/]/).pop();
  const byName = NAMES.find(([re]) => re.test(name));
  if (byName) return byName[1];
  const ext = /[^.]\.([^.]+)$/.exec(name)?.[1].toLowerCase();
  if (ext) return EXT[ext] ?? ext;
  const first = /^#!.*/.exec(text)?.[0];
  return SHEBANG.find(([re]) => first && re.test(first))?.[1] ?? "txt";
}

// The indent a file already uses, so Tab matches it.
export function indentOf(text) {
  const steps = {};
  let tabs = 0, spaces = 0, last = 0;
  for (const line of text.split("\n", 2000)) {
    if (!line.trim()) continue;
    const lead = /^[\t ]*/.exec(line)[0];
    if (lead.startsWith("\t")) { tabs++; continue; }
    if (lead) spaces++;
    const step = lead.length - last;
    if (step === 2 || step === 4 || step === 8) steps[step] = (steps[step] ?? 0) + 1;
    last = lead.length;
  }
  if (tabs > spaces) return { size: 4, tabs: true };
  const [best] = Object.entries(steps).sort((a, b) => b[1] - a[1]);
  return { size: best ? Number(best[0]) : 4, tabs: false };
}

// The editor's text as it goes to disk: with the line endings `base` (the file as it was read) has.
export const toDisk = (text, base) => base.includes("\r\n") ? text.replace(/\r?\n/g, "\r\n") : text;
