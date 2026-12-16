#!/bin/bash
# Herdr mods can't share files, so party.js is copied into five mods. dungeon-side holds the master;
# the copies must match it byte for byte. Fix a mismatch with:
#   for m in pane sheet tabs toast; do cp mods/dungeon-side/party.js mods/dungeon-$m/; done
cd "$(dirname "$0")/.."
bad=0
for m in pane sheet tabs toast; do
  cmp -s mods/dungeon-side/party.js "mods/dungeon-$m/party.js" || { echo "FAIL dungeon-$m/party.js differs from dungeon-side's"; bad=1; }
done
# move.js is copied the same way, into dungeon-peek.
cmp -s mods/dungeon-side/move.js mods/dungeon-peek/move.js || { echo "FAIL dungeon-peek/move.js differs from dungeon-side's"; bad=1; }
[ $bad = 0 ] && echo PASS
exit $bad
