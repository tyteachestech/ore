import { expect, test } from "bun:test";
import { headingSlug } from "../../../packages/core/src/ingest/markdown.ts";
import { headingFor, slug } from "../src/heading-link.ts";

test("a # link finds its heading by its words; a book's second \"Summary\" is #summary-1 (F1028)", () => {
  const heads = ["Prologue: The First Evening", "Summary", "2. Hills", "Summary", "Chapter 1"];
  expect(headingFor(heads, "prologue-the-first-evening")).toBe(0);
  expect(headingFor(heads, "Summary")).toBe(1);
  expect(headingFor(heads, "summary-1")).toBe(3);
  expect(headingFor(heads, "summary-2")).toBe(-1);
  // A heading that really ends in a number is itself, not the second "Chapter".
  expect(headingFor(heads, "chapter-1")).toBe(4);
  expect(headingFor(heads, "")).toBe(-1);
  // Import writes the link with the rule the Reader reads it by.
  for (const h of heads) expect(headingSlug(h)).toBe(slug(h));
});
