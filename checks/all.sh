#!/bin/bash
# Runs every check; stops at the first failure.
set -eo pipefail
cd "$(dirname "$0")"
bash party-sync.sh
node names-check.mjs | tail -1
node portrait-check.mjs | tail -1
node quest-check.mjs | tail -1
node coins-check.mjs | tail -1
node supplies-check.mjs | tail -1
node heroes-check.mjs | tail -1
node realms-check.mjs | tail -1
node order-check.mjs | tail -1
node local-check.mjs | tail -1
node temple-check.mjs | tail -1
node held-check.mjs | tail -1
node spellbook-check.mjs | tail -1
node toast-check.mjs | tail -1
node panel-check.mjs | tail -1
node edit-check.mjs | tail -1
bash spell-check.sh
bash statusline-check.sh
bash install-check.sh
