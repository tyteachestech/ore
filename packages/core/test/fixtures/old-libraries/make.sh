#!/bin/bash
# make.sh <old checkout> <library> <date>: a library as the Ore of that date wrote it, with no AI and no network,
# begun four days before so its last review falls on the date.
# Every kind of thing a library holds, each made by that checkout's own CLI: an article, a snippet, a video with
# its transcript, a PDF, an EPUB book, highlights on each, a source note saved twice with history between, a
# diagram, Explain and Fact exercises, and reviews over three days (a miss, a recall, one taken back).
# Then: copy it in without .index, with .git packed as history.bundle (see old-libraries.test.ts).
set -e
old=$1; lib=$2
plus() { bun -e "console.log(new Date(Date.parse('$1T00:00:00Z') + $2 * 864e5).toISOString().slice(0, 10))"; } # macOS date has no -d
day=$(plus "$3" -4)
here=$(cd "$(dirname "$0")" && pwd); fix=$here/../intake
tmp=$(mktemp -d); rm -rf "$lib"
export ORE_LIBRARY=$lib ORE_DEVICE=mac ORE_AI=none
at() { export ORE_FAKE_OFFSET=$(bun -e "console.log(Date.parse('${day}T$1:00Z') - Date.now())"); } # the clock jumps there and runs on
ore() { bun --preload "$here/fake-now.ts" "$old/packages/cli/src/ore.ts" "$@" --json; }
id() { jq -r '.id // .item.id // .annotation.id'; }
snap() { (cd "$old/packages/core" && bun -e "
const { openLibrary } = await import('./src/library.ts');
const { snapshot } = await import('./src/history.ts');
snapshot(openLibrary(process.env.ORE_LIBRARY), { force: true });"); }

# yt-dlp stands in: the saved video's info, its captions read from the file beside it.
mkdir "$tmp/bin"
jq --arg u "file://$fix/video/talk.en.vtt" '.automatic_captions.en[0].url = $u' "$fix/video/talk.info.json" > "$tmp/info.json"
printf '#!/bin/sh\ncat %s\n' "$tmp/info.json" > "$tmp/bin/yt-dlp"; chmod +x "$tmp/bin/yt-dlp"
export PATH=$tmp/bin:$PATH

at "09:00"
ore init "$lib" >/dev/null
ore skills add "Statistics" >/dev/null
ore skills add "Memory" >/dev/null
cat > "$tmp/src.md" <<'MD'
# Regression to the mean

Extreme results tend to be followed by ordinary ones. A pilot who lands badly after praise was not hurt by the praise.

## Why it happens

Any measure is skill plus luck. The luck part does not repeat, so the next measure drifts back toward the average.
MD
item=$(ore add "$tmp/src.md" --skill statistics --no-enrich | id)
ore opened "$item" >/dev/null
ann=$(ore highlight "$item" --exact "The luck part does not repeat" --intent card --note "the core idea" | id)
ore highlight "$item" --exact "Extreme results tend to be followed by ordinary ones" --intent keep >/dev/null
ore snippet --text "Correlation is not causation." --url https://example.com/c --skill statistics --no-enrich >/dev/null

video=$(ore add "https://www.youtube.com/watch?v=oreGolden01" --skill memory --no-enrich | id)
vann=$(ore highlight "$video" --exact "forgetting curve" --intent card | id)
pdf=$(ore add "$fix/files/outline.pdf" --skill statistics --no-enrich | id)
book=$(ore add "$fix/files/book.epub" --skill memory --no-enrich | id)
ore opened "$book" >/dev/null
ore highlight "$pdf" --exact "Each fresh cue weakens the small question a little" --intent keep >/dev/null
ore highlight "$book" --exact "Most of what we read is gone within a week" --intent question --note "why a week?" >/dev/null
ore pin "$book" >/dev/null

# The source note, saved twice: the first words stay in the library's history (D5).
ore notes "$item" --set $'# My notes\n\nSkill and luck.\n' >/dev/null
snap
echo '{"type":"excalidraw","version":2,"elements":[{"id":"a","type":"rectangle","x":0,"y":0,"width":120,"height":60,"version":1},{"id":"b","type":"text","x":10,"y":20,"width":100,"height":20,"text":"skill + luck","version":1}],"appState":{},"files":{}}' | ore diagram "$item" luck --set >/dev/null
ore notes "$item" --set $'# My notes\n\nSkill plus luck; luck fades.\n\n![[luck.excalidraw]]\n' >/dev/null

card() { # card <kind> <item> <annotation> <skill> <question> <answer> <rubric json>
  (cd "$old/packages/core" && K=$1 I=$2 A=$3 S=$4 Q=$5 W=$6 R=$7 bun --preload "$here/fake-now.ts" -e "
const { openLibrary } = await import('./src/library.ts');
const { writeNewCard } = await import('./src/cards.ts');
const e = process.env;
const c = writeNewCard(openLibrary(e.ORE_LIBRARY), { kind: e.K, item: e.I, annotation: e.A || undefined, skills: [e.S], topics: [], content_type: 'concept', question: e.Q, answer: e.W, rubric: JSON.parse(e.R) });
console.log(c.meta.id);")
}
explain=$(card prompt "$item" "$ann" statistics "Why do extreme results drift back toward the average?" "A result is skill plus luck, and the luck does not repeat." '["skill plus luck","luck does not repeat"]')
fact=$(card card "$video" "$vann" memory "What is the curve of memory fading over time called?" "The forgetting curve" '[]')

# Three days of review: a recall and a miss, the miss again, then one rated and taken back.
at "09:30"
ore session start >/dev/null
ore review "$explain" --rating 3 --confidence 2 --answer "luck fades" --elapsed-ms 9000 >/dev/null
ore review "$fact" --rating 1 --confidence 1 --answer "decay line" --elapsed-ms 4000 >/dev/null
ore session end >/dev/null
ore goal --minutes 15 --new-per-day 5 >/dev/null
ore status "$item" done >/dev/null
day=$(plus "$day" 1); at "08:00"
ore session start >/dev/null
ore review "$fact" --rating 3 --confidence 2 --answer "forgetting curve" --elapsed-ms 3000 >/dev/null
ore session end >/dev/null
day=$(plus "$day" 3); at "08:00"
ore session start >/dev/null
ore review "$explain" --rating 4 --confidence 3 --in-head --elapsed-ms 5000 >/dev/null
ts=$(ore review "$fact" --rating 2 --confidence 2 --answer "the curve" --elapsed-ms 2000 | jq -r '.ts // .review.ts')
ore review "$fact" --undo "$ts" >/dev/null
ore session end >/dev/null
snap
git -C "$lib" bundle create "$lib/history.bundle" --all 2>/dev/null
rm -rf "$lib/.git" "$lib/.index" "$lib/.ore" "$tmp"
echo "$item $video $pdf $book $explain $fact"
