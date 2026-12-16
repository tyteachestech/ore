import { allOrNone } from "./change";
import type { AddedSource, ore } from "./ore";
import { inOrder } from "./util";

/** An add joins history once the import has landed. Restoration and filing are independent
 *  changes, even when they came from one paste. Keep them together on failure and retry. */
export function importHistory(results: AddedSource[], run: typeof ore, refresh: () => Promise<void>, close?: (id: string) => void) {
  const steps: ((redo: boolean) => Promise<unknown>)[] = [];
  const archive = new Set<string>();
  for (const r of results) {
    if (!r.kept || r.restored) archive.add(r.id);
    if (r.filed?.length && r.skills) {
      const now = r.skills;
      const before = now.filter((id) => !r.filed!.includes(id));
      steps.push((redo) => run("edit", r.id, "--skills", (redo ? now : before).join(",")));
    }
  }
  for (const id of archive) steps.push((redo) => run("archive", id, ...(redo ? ["--undo"] : [])));
  if (!steps.length) return {};
  const write = (redo: boolean) => inOrder(results.map((r) => r.id), () => allOrNone(steps, redo))
    .then(() => { if (!redo && close) archive.forEach(close); })
    .finally(refresh);
  return { undo: () => write(false), redo: () => write(true) };
}
