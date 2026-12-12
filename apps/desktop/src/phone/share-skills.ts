// What the share card (apps/phone/share, native Swift) needs to draw a skill as the app does: its name, its
// icon as the lit cells of the 16 grid (the drawing `dots()` makes, centred the same way) and its colour.
import auto from "../skill-icons.json";
import { cells } from "../dots";
import { FIXES } from "../skill-icon-fixes";

const COLORS: Record<string, string> = { gray: "#999999", red: "#fd7a74", orange: "#fd8a16", yellow: "#eabd1b", green: "#21e3ac", teal: "#20ddde", blue: "#2fb3fd", purple: "#b58ffd", pink: "#f86ec0" };

const rows = (name: string): readonly string[] | undefined =>
  FIXES[name] ?? (auto as Record<string, string[]>)[name]?.map((h) => parseInt(h, 16).toString(2).padStart(16, "0").replace(/1/g, "#"));

export type ShareSkill = { id: string; name: string; dots?: number[]; color?: string };

/** `dots` is x, y, x, y… of each lit cell; a skill with no icon, or one the set no longer has, sends none. */
export const shareList = (skills: { id: string; name: string; icon?: string; color?: string }[]): ShareSkill[] =>
  skills.map(({ id, name, icon, color }) => {
    const on = icon?.startsWith("mc:") ? cells(rows(icon.slice(3)) ?? []) : [];
    return { id, name, ...(on.length ? { dots: on.flat() } : {}), ...(color && COLORS[color] ? { color: COLORS[color] } : {}) };
  });
