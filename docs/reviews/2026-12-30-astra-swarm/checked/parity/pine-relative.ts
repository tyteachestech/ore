// bun codex-out/check-parity/pine-relative.ts
import { strict as assert } from "node:assert";
import { BINDINGS, label } from "../../apps/desktop/src/keys";
const src = new URL("../../apps/desktop/src/", import.meta.url);
const read = (file: string) => Bun.file(new URL(file, src)).text();
const reader = await read("Reader.tsx");
const phone = await read("phone/PhoneApp.tsx");
const add = await read("phone/AddLink.tsx");
const start = reader.indexOf("const followLink = (href:");
const stop = reader.indexOf("const onClick = (e: MouseEvent)", start);
assert(start > 0 && stop > start);
const run = new Function("PHONE", "p", "keys", "label",
  new Bun.Transpiler({ loader: "ts" }).transformSync(reader.slice(start, stop)) +
    '\nfollowLink("more%20examples.pdf");');
const target = phone.match(/className="phone-icon phone-add" aria-label="([^"]+)"/)?.[1];
const file = add.match(/<FileText \/> ([^<]+) <CaretRight \/>/)?.[1];
assert(target && file && add.includes(' : "' + target + '"}'));
const keys = { file: BINDINGS.find(b => b.id === "file")!.combo };
for (const mobile of [false, true]) {
  let text = "";
  run(mobile, { notify: (s: string) => { text = s; } }, keys, label);
  console.log({ mobile, text, target: mobile ? target + " › " + file : label(keys.file) });
  assert(text.includes("more examples.pdf"));
  if (mobile) assert(text.includes(file) && (text.includes(target) || text.includes("+")), "Name the actual + sheet that offers Choose a file");
  else assert(text.includes(label(keys.file)));
}
