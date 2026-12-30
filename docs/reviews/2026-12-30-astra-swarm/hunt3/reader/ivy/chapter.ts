import { Window } from "../../../apps/desktop/node_modules/happy-dom";
import { vttToBody, vttWords } from "../../../packages/core/src/ingest/youtube";
const w = new Window();
for (const k of ["document", "NodeFilter", "Node"] as const) Object.assign(globalThis, { [k]: w[k] });
const { indexText, skeletonOffset } = await import("../../../apps/desktop/src/text");
const { alignWords, wordAtOffset, wordAtTime } = await import("../../../apps/desktop/src/transcript");
let bad=0;
for (const phrase of ["復習", "استرجاع", "Practice"]) {
  const vtt = "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nWelcome.\n\n00:00:30.000 --> 00:00:34.000\n" + phrase + "\n\n00:00:42.000 --> 00:00:47.000\nNow we start.\n";
  const words = vttWords(vtt).map(({ t, w }) => [t, w] as [number, string]);
  for (const title of ["Overview", phrase]) {
    const body = vttToBody(vtt, [{ title, start_time: 30 }]);
    const root = document.createElement("article");
    // Match the Reader's rendered h3 and stamped paragraphs, as in apps/desktop/test/transcript.test.ts.
    root.innerHTML = body.trim().split("\n\n").map(p => p.startsWith("### ") ? "<h3>"+p.slice(4)+"</h3>" : '<p class="tp">'+p.replace(/^\[(\d+:\d+)\] /, '<span class="ts">$1</span>')+"</p>").join("\n");
    const idx = indexText(root);
    const map = alignWords(idx, words);
    const at30 = wordAtTime(map,30);
    const tag = idx.nodes[idx.node[map.pos[at30]]].parentElement.tagName;
    const target = root.querySelectorAll("p")[1].querySelector(".ts").nextSibling;
    const word = wordAtOffset(map, skeletonOffset(idx, target, 0));
    const seek = map.time[word] ?? null;
    console.log({phrase,title,body,spokenAt30:tag,seek});
    if (tag!=="P" || seek!==30) bad++;
  }
}
if (bad) throw Error(bad + " transcript lines lost their own playback time to a heading");
