// bun codex-out/check-parity/pine-opening.ts
// Compare what each caller gives the shared loading header for a known Sources row (D299).
import { strict as assert } from "node:assert";
import { inListOrder } from "../../apps/desktop/src/ore";
const src = new URL("../../apps/desktop/src/", import.meta.url);
const read = (path: string) => Bun.file(new URL(path, src)).text();
const reader = await read("Reader.tsx");
const opening = reader.slice(reader.indexOf("if (!doc)\n    return (\n      <div className=\"reader\">"), reader.indexOf("const keyboardPassage"));
assert.match(opening, /p\.known && \(\s*<header className="doc-opening">/);
assert.match(opening, /<h1[^>]*>\{p.known.title\}/);
assert.match(opening, /\{p.known.author\}/);
const target = { id: "essay", title: "Spaced practice", author: "A. Writer", captured_at: "2026-11-01", priority: "high" };
const items = inListOrder([target, { id: "other", title: "Another essay", captured_at: "2026-12-27" }] as any);
const props = async (file: string) => {
  const app = await read(file);
  const start = app.indexOf("<Reader\n");
  assert(start >= 0);
  const call = app.slice(start, app.indexOf("onImportance=", start));
  const value = (prop: string) => {
    const expression = call.match(new RegExp("\\n +"+prop+"=\\{([^\\n]*)\\}"))?.[1];
    return expression && new Function("items", "openId", "return (" + expression + ")")(items, target.id);
  };
  if (file.includes("Phone")) assert.equal(value("priority"), target.priority, "Verify we have the row on the phone");
  const known = value("known");
  return known && [known.title, known.author];
};
const mac = await props("App.tsx");
const iphone = await props("phone/PhoneApp.tsx");
console.log({ mac, iphone: iphone ?? null });
assert.deepEqual(mac, [target.title, target.author]);
assert.deepEqual(iphone, mac, "While show is pending the iPhone Reader receives neither known title nor author");
