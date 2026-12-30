import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Run the Reader's actual messages for each device, without downloading an episode or deck.
const reader = readFileSync(new URL("../src/Reader.tsx", import.meta.url), "utf8");
const slides = readFileSync(new URL("../src/OriginalSlides.tsx", import.meta.url), "utf8");
const jsx = new Bun.Transpiler({ loader: "tsx", tsconfig: { compilerOptions: { jsx: "react" } } });

test("a failed transcript names Reimport only where it is available (PARITY-24)", () => {
  const empty = reader.match(/<p className="doc-empty">[\s\S]*?<\/p>/)![0];
  const render = new Function("React", "doc", "PHONE", "filling", jsx.transformSync(`return ${empty}`));
  const message = (phone: boolean, reimport: boolean) => renderToStaticMarkup(render(React,
    { owed: ["transcript"], owed_error: "Download failed.", reimport }, phone, null));
  expect(message(true, true)).toMatch(/Download failed.*Mac.*Reimport/);
  expect(message(false, true)).toContain("Reimport tries again");
  for (const phone of [false, true]) expect(message(phone, false)).not.toContain("Reimport");
});

test("a failed slide points to the Mac only for a file-only iPhone source (PARITY-24)", () => {
  const tag = reader.match(/<Slides [^>]+\/>/)![0];
  const error = slides.match(/if \(failed \|\| status === "error"\) return (<p[\s\S]*?<\/p>)/)![1];
  const render = new Function("React", "doc", "PHONE", jsx.transformSync(`
    const deck = "file.pptx", page = 1;
    const Slides = ({ canOpen }) => ${error};
    return ${tag};
  `));
  const message = (phone: boolean, url?: string) => renderToStaticMarkup(render(React, { url }, phone));
  expect(message(true)).toContain("Mac");
  expect(message(true)).not.toContain("⋯");
  expect(message(true, "https://example.org/deck")).toContain("⋯");
  expect(message(false)).toContain("⋯");
});
