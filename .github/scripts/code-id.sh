#!/usr/bin/env bash
# One id for all the code in this checkout: every file's path, mode and content as staged, docs left out.
set -euo pipefail
git ls-files -s -- . ':!docs' ':!.claude' ':(exclude,glob)*.md' | git hash-object --stdin
