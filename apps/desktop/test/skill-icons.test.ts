import { expect, test } from "bun:test";
import { ink } from "../scripts/mingcute";
import { findSkillIcons, SKILL_ICON_SET, skillIconFile } from "../src/skill-icon-set";

// Every icon the picker offers has its MingCute drawing (vite.config.ts serves it), so none falls back to nothing, and no
// two draw the same picture.
test("every skill icon has a drawing of its own", () => {
  const names = SKILL_ICON_SET.map(([n]) => n);
  expect(new Set(names).size).toBe(names.length);
  expect(new Set(names.map((n) => ink(skillIconFile(n)))).size).toBe(names.length);
});

// Tyler, 2026-11-11: search finds an icon by what it is for, not only by its name. Every icon carries related
// words (synonyms, the subjects someone studying it would type), and a word matches only from its start.
test("icon search finds a subject by related words, without matches from the middle of a word", () => {
  const found = (q: string) => findSkillIcons(q).map((i) => i.name);
  for (const [q, name] of [["teacher", "black_board"], ["psychology", "brain"], ["finance", "coin"], ["spanish", "translate"], ["gym", "barbell"], ["machine learning", "ai"], ["nutrition", "fork_knife"], ["cybersecurity", "lock"], ["startup", "rocket"], ["mindfulness", "zazen"], ["Biology ", "microscope"]] as const)
    expect(found(q).includes(name) ? name : `${q}: ${found(q)}`).toBe(name);
  expect(found("ai")[0]).toBe("ai");
  for (const noise of ["train", "paint_brush", "brain", "mountain"]) expect(found("ai")).not.toContain(noise);
  expect(found("art")[0]).toBe("palette");
  expect(found("xyzzy")).toEqual([]);
  expect(findSkillIcons("").length).toBe(SKILL_ICON_SET.length);
  for (const [name, words = ""] of SKILL_ICON_SET) expect(words.split(" ").filter(Boolean).length >= 3 ? "ok" : name).toBe("ok");
});
