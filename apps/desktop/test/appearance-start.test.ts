import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// main.tsx imports PhoneApp on both platforms. Run its startup statements on each.
test("only the phone starts appearance polling and listens for the first touch", () => {
  const source = readFileSync(new URL("../src/phone/PhoneApp.tsx", import.meta.url), "utf8");
  const startup = source.slice(0, source.indexOf("function slide(")).replace(/^import .*;$/gm, "");
  const run = new Function("PHONE", "followAppearance", "addEventListener", new Bun.Transpiler({ loader: "tsx" }).transformSync(startup));
  const start = (phone: boolean) => {
    const calls: string[] = [];
    run(phone, () => calls.push("appearance"), (event: string) => calls.push(event));
    return calls;
  };
  expect(start(true)).toEqual(["appearance", "pointerdown"]);
  expect(start(false)).toEqual([]);
});
