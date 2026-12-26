#!/usr/bin/env bash
# code-id.sh [numbered]: one id for all the code in this checkout, every file's path, mode and content, docs left out.
# `numbered` first gives the PR's new rows the numbers `bun run ship` will as it merges (`bun run ids`), then takes them back:
# a PR's id is then the id of the commit it makes on master, unless master's code has moved. No id where that can't be told.
set -euo pipefail
if [ "${1:-}" = numbered ]; then
  [ -z "$(git status --porcelain)" ] || { echo "code-id: commit first, taking the numbers back would lose the rest" >&2; exit 1; }
  trap 'git reset -q --hard' EXIT
  bun packages/core/scripts/ids.ts > /dev/null
  git add -u
fi
git ls-files -s -- . ':!docs' ':!.claude' ':(exclude,glob)*.md' | git hash-object --stdin
