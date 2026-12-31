import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// Check the row sent to Reader before show answers, including opening from Archive.
test("phone Reader opens with just the matching source’s title and author (PARITY-29)", () => {
  const app = readFileSync(new URL("../src/phone/PhoneApp.tsx", import.meta.url), "utf8");
  const props = app.slice(app.indexOf("<Reader\n"), app.indexOf("onImportance=", app.indexOf("<Reader\n")));
  const known = props.match(/known=\{(.+)\}/)?.[1];
  const lookup = new Function("items", "archived", "openId", `return ${known}`);
  const a = { id: "a", title: "Spacing", author: "A. Writer" };
  const b = { id: "b", title: "Teaching", author: "B. Writer", archived_at: "2026-12-01" };
  expect(lookup([a], [b], "a")).toEqual(a);
  expect(lookup([a], [b], "b")).toEqual(b);
  expect(lookup(null, null, "a")).toBeUndefined();
  expect(lookup([a], [b], "gone")).toBeUndefined();
  expect(lookup([{ ...a, preview: true }], [], "a")).toBeUndefined();
});
