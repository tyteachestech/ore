// Extract both live error expressions, and check against the two audio dock rules.
import { strict as assert } from "node:assert";
import { PHONE } from "../../apps/desktop/src/ore";
const src = new URL("../../apps/desktop/src/", import.meta.url);
const css = await Bun.file(new URL("styles.css", src)).text();
const video = await Bun.file(new URL("Video.tsx", src)).text();
assert.match(css, /\.player-pin \{ position: sticky; top: 0;/);
assert.match(css, /\.phone-source \.player-pin:has\(> \.player\.audio\) \{\s*position: fixed; top: auto;[^}]*bottom: calc/);
const expressions = [...video.matchAll(/<div className="video-error">\s*\{(owed \? .*?)\}/g)];
assert.equal(expressions.length,2);
for(const phone of [false,true]) {
  const failures = expressions.map(m=>{
    const text = new Function("PHONE","owed","book","return " + m[1]);
    assert.match(text(phone,true,false),/transcript is on its way/);
    return text(phone,false,false);
  });
  console.log({phone,dock:phone?"bottom":"top",failures});
  for (const msg of failures) {
    assert.match(msg,/transcript/);
    assert.doesNotMatch(msg, phone ? /\bbelow\b/ : /\babove\b/, "Point to the side where the transcript is");
  }
}
