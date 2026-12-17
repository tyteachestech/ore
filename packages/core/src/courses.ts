import { allItems, itemsForChange, listItems, setItemArchived, updateItemMeta, type Item } from "./items.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";
import { fileItemsUnderLock } from "./skills.ts";

// A course's lessons are sources that share `course.id` (D79); the course has no file of its own, so
// each change below is made on every lesson.

/** A course's lessons in course order; with `archived`, archived lessons too. */
export function courseLessons(lib: Library, id: string, opts: { archived?: boolean } = {}): Item[] {
  return orderedLessons(opts.archived ? allItems(lib) : listItems(lib), id);
}

// Course membership exists only in the source files. A best-effort list can show
// readable lessons, but it cannot tell us that every lesson has been changed.
function orderedLessons(all: Item[], id: string): Item[] {
  const lessons = all.filter((i) => i.meta.course?.id === id).sort((a, b) => a.meta.course!.part - b.meta.course!.part);
  if (!lessons.length) throw new Error(`no course matches "${id}"`);
  return lessons;
}

/** Renames a course on every lesson. */
export async function renameCourse(lib: Library, id: string, title: string): Promise<Item[]> {
  const t = title.trim();
  if (!t) throw new Error("a course needs a title");
  const lessons = orderedLessons(itemsForChange(lib), id);
  for (const l of lessons) await updateItemMeta(lib, l.meta.id, (m) => ({ ...m, course: { ...m.course!, title: t } }));
  return courseLessons(lib, id, { archived: true });
}

/** Files every lesson under exactly these skills (their cards follow, as for one source). */
export async function setCourseSkills(lib: Library, id: string, skills: string[], title?: string): Promise<Item[]> {
  const t = title?.trim();
  if (t === "") throw new Error("a course needs a title");
  return withLock(paths.lock(lib), () => {
    const lessons = orderedLessons(itemsForChange(lib), id);
    const edited = t ? lessons.map((l) => ({ ...l, meta: { ...l.meta, course: { ...l.meta.course!, title: t } } })) : lessons;
    const saved = fileItemsUnderLock(lib, edited, skills);
    return lessons.map((l, i) => ({ ...l, meta: saved[i]!.meta }));
  });
}

/** Archives every lesson (files and cards kept), or brings them all back; `only` keeps it to these lessons, so
 *  an Undo given what its Archive changed brings back those, not one archived before (F573).
 *  Returns the ids of the lessons it changed. */
export async function setCourseArchived(lib: Library, id: string, archived: boolean, only?: string[]): Promise<string[]> {
  if (only?.length === 0) return [];
  const lessons = orderedLessons(itemsForChange(lib, only && new Set(only)), id).filter((l) => !!l.meta.archived_at !== archived);
  for (const l of lessons) await setItemArchived(lib, l.meta.id, archived);
  return lessons.map((l) => l.meta.id);
}
