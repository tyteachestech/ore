#!/usr/bin/env bash
# already-passed.sh <owner/repo>, in a checkout of a commit on master: says yes when the pull request it merged passed its
# own checks on this very code. Docs may differ, and so may the numbers `bun run ship` gives new bug and decision rows
# as it merges (F-new-<slug> becomes F2400, in comments and test names): that last push is merged before its run ends, so
# the run that passed is on the commit before it. Anything else says no, and so does a question GitHub does not answer.
set -uo pipefail
repo=$1
no() { echo no; exit; }
m=$(git rev-parse HEAD)
head=$(gh api "repos/$repo/commits/$m/pulls" --jq "[.[] | select(.merge_commit_sha == \"$m\")][0].head.sha // empty") && [ -n "$head" ] || no
passed() { [ "$(gh api "repos/$repo/actions/workflows/test.yml/runs?head_sha=$1&event=pull_request" --jq 'any(.workflow_runs[]; .conclusion == "success")')" = true ]; }
passed "$head" || { head=$(gh api "repos/$repo/commits/$head" --jq '.parents[0].sha') && passed "$head" || no; }
git fetch -q --depth=1 origin "$head" || no
# Each change alone: what it took out and what it put in must read the same once the names are numbers.
git diff -U0 --no-renames "$head" HEAD -- . ':!docs' ':!.claude' ':(exclude,glob)*.md' |
  sed -E '/^-/s/(^|[^A-Za-z0-9])([FD])-new-[a-z0-9]+(-[a-z0-9]+)*/\1\2#/g; /^[+]/s/([^A-Za-z0-9])([FD])[0-9]+/\1\2#/g' |
  awk 'function check() { if (was != now) bad = 1; was = now = "" }
    /^diff /{ check(); lines = 0; next } /^@@ /{ check(); lines = 1; next }
    !lines { if (/^(new|deleted|old) |^Binary/) bad = 1; next }
    /^-/{ was = was substr($0, 2) "\n" } /^\+/{ now = now substr($0, 2) "\n" }
    END { check(); exit bad }' && echo yes || echo no
