#!/bin/bash
# make.sh <old checkout> <library>: a library as that Ore wrote it, with no AI.
set -e
old=$1; lib=$2; rm -rf "$lib"; mkdir -p /tmp/oldbuild
export ORE_LIBRARY=$lib ORE_DEVICE=mac ORE_AI=none
ore() { bun "$old/packages/cli/src/ore.ts" "$@" --json; }
ore init "$lib" >/dev/null
ore skills add "Statistics" >/dev/null
cat > /tmp/oldbuild/src.md <<'MD'
# Regression to the mean

Extreme results tend to be followed by ordinary ones. A pilot who lands badly after praise was not hurt by the praise.

## Why it happens

Any measure is skill plus luck. The luck part does not repeat, so the next measure drifts back toward the average.
MD
item=$(ore add /tmp/oldbuild/src.md --skill statistics --no-enrich | jq -r '.id // .item.id')
ore opened "$item" >/dev/null
ann=$(ore highlight "$item" --exact "The luck part does not repeat" --intent card --note "the core idea" | jq -r '.id // .annotation.id')
ore highlight "$item" --exact "Extreme results tend to be followed by ordinary ones" --intent keep >/dev/null
ore notes "$item" --set $'# My notes\n\nSkill plus luck; luck fades.\n' >/dev/null
ore snippet --text "Correlation is not causation." --url https://example.com/c --skill statistics --no-enrich >/dev/null
cd "$old/packages/core" && bun -e "
const { openLibrary } = await import('./src/library.ts');
const { writeNewCard } = await import('./src/cards.ts');
const lib = openLibrary('$lib');
const c = writeNewCard(lib, { kind: 'card', item: '$item', annotation: '$ann', skills: ['statistics'], topics: [], content_type: 'concept', question: 'Why do extreme results drift back toward the average?', answer: 'A result is skill plus luck, and the luck does not repeat.', rubric: ['skill plus luck', 'luck does not repeat'] });
console.log(c.meta.id);" > /tmp/oldbuild/card
card=$(cat /tmp/oldbuild/card)
ore session start >/dev/null
ore review "$card" --rating 3 --confidence 2 --answer "luck fades" --elapsed-ms 9000 >/dev/null
ore session end >/dev/null
ore goal --minutes 15 --new-per-day 5 >/dev/null
ore status "$item" done >/dev/null
echo "$item $card"
