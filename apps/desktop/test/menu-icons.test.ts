import { expect, test } from "bun:test";
import { menuIcon } from "../src/menu-icons";

test("every row of Review's ⋯ and a try's ⋯ has its icon, and Delete exercise a bin", () => {
  const rows = ["later", "retire", "bad-version", "rehearse", "passage", "pick", "reopen"];
  expect(rows.filter((id) => !menuIcon({ id, label: "" }))).toEqual([]);
  expect(menuIcon({ id: "retire", label: "Delete exercise" })).toBe(menuIcon({ id: "delete", label: "" }));
});
