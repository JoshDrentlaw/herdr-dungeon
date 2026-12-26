#!/bin/bash
# Runs install.sh in WSL's shape, with stand-ins for cmd.exe and wslpath, in throwaway homes: the app's files are
# copied to the Windows side, Claude's are linked on this side, and a second run changes nothing even after Herdr
# has added its own files to a mod.
[[ "$OSTYPE" == msys* || "$OSTYPE" == cygwin* ]] && { echo "skipped: Git Bash can't stand in for WSL"; exit 0; }
cd "$(dirname "$0")/.."
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
mkdir -p "$t/bin" "$t/linux/.claude" "$t/win/.config/herdr-app"
printf '#!/bin/sh\nprintf "C:\\\\\\\\Users\\\\\\\\x\\r\\n"\n' > "$t/bin/cmd.exe"
printf '#!/bin/sh\n[ "$2" = "C:\\\\Users\\\\x" ] && echo "%s/win"\n' "$t" > "$t/bin/wslpath"
chmod +x "$t/bin/"*
go() { env -u HERDR_APP_HOME HOME="$t/linux" PATH="$t/bin:$PATH" bash install.sh; }
fail() { echo "FAIL $1"; echo "$out"; exit 1; }
out=$(go 2>&1) || fail "first run"
app="$t/win/.config/herdr-app"
[[ -f "$app/mods/dungeon-tabs/main.js" && ! -L "$app/mods/dungeon-tabs" && -f "$app/layouts/dungeon.json" ]] || fail "app files not copied"
[[ -L "$t/linux/.claude/dungeon-statusline.sh" && ! -e "$t/linux/.config/herdr-app/mods" ]] || fail "status line not linked here"
touch "$app/mods/dungeon-temple/jsconfig.json" "$app/mods/dungeon-temple/herdr.d.ts"
out=$(go 2>&1) || fail "second run"
grep -qE '^(backup|copied|linked)' <<< "$out" && fail "second run changed something"
echo PASS
