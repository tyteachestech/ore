// Drawings made from memory on the skill page, kept on this Mac: when, and which pieces came back. (New data: the
// library has no place for a drawing recall yet.)
import { load, save } from "../util";

export type Drawn = { at: string; came: string[]; missed: string[] };
const key = (skill: string, name: string) => `ore.diagram-recall.${skill}.${name}`;

export const lastDrawn = (skill: string, name: string): Drawn | null => {
  try {
    return JSON.parse(load(key(skill, name)) ?? "null") as Drawn | null;
  } catch {
    return null;
  }
};
export const keepDrawn = (skill: string, name: string, d: Drawn) => save(key(skill, name), JSON.stringify(d));

export const day = (at: string) => new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
