#!/bin/bash
# Runs every check; stops at the first failure.
set -e
cd "$(dirname "$0")"
bash party-sync.sh
node names-check.mjs | tail -1
node portrait-check.mjs | tail -1
node quest-check.mjs | tail -1
bash spell-check.sh
