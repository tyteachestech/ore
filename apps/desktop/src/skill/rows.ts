import type { KeyboardEvent } from "react";
import { toEnd } from "../typeahead";

/** ↑ ↓ move between the rows of a list at the left (questions, tries), Home and End to its ends, as in any list here; Enter or a click opens one. */
export function moveRow(e: KeyboardEvent<HTMLElement>) {
  const end = toEnd(e);
  if (!end && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const rows = [...(e.currentTarget.closest(".desk-list")?.querySelectorAll<HTMLElement>(".desk-row") ?? [])];
  e.preventDefault();
  (end ? rows.at(end < 0 ? 0 : -1) : rows[rows.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)])?.focus();
}

/** ↓ or Enter in a list's search goes to its first row. */
export function toFirstRow(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== "ArrowDown" && e.key !== "Enter") return;
  e.preventDefault();
  (e.currentTarget.closest(".desk-split, .phone-sheet") ?? document).querySelector<HTMLElement>(".desk-row")?.focus();
}
