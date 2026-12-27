// What the share card (apps/phone/share, native Swift) needs to draw a skill as the app does: its name, its colour and
// its icon as a picture, since the extension can read neither the app's icons nor SVG.
import { iconUrl } from "../IconPicker";

const COLORS: Record<string, string> = { gray: "#999999", red: "#fd7a74", orange: "#fd8a16", yellow: "#eabd1b", green: "#21e3ac", teal: "#20ddde", blue: "#2fb3fd", purple: "#b58ffd", pink: "#f86ec0" };

/** An icon as a 60px PNG in base64 (20 pt on a 3× screen), black on clear: the card gives it its colour. */
async function png(url: string): Promise<string> {
  const d = / d="([^"]+)"/.exec(await (await fetch(url)).text())![1];
  const c = document.createElement("canvas");
  c.width = c.height = 60;
  const ctx = c.getContext("2d")!;
  ctx.scale(60 / 24, 60 / 24);
  ctx.fill(new Path2D(d), "evenodd");
  return c.toDataURL("image/png").split(",")[1]!;
}

export type ShareSkill = { id: string; name: string; icon?: string; color?: string };

/** A skill with no icon, or one the set no longer has, sends none; nor does one that can't be drawn just now. */
export const shareList = (skills: { id: string; name: string; icon?: string; color?: string }[], draw = png): Promise<ShareSkill[]> =>
  Promise.all(
    skills.map(async ({ id, name, icon, color }) => {
      const url = icon && iconUrl(icon)?.slice(4, -1);
      const pic = url ? await draw(url).catch(() => undefined) : undefined;
      return { id, name, ...(pic ? { icon: pic } : {}), ...(color && COLORS[color] ? { color: COLORS[color] } : {}) };
    }),
  );

let asked = 0;
/** Sends the card its list once drawn, unless a newer list was asked for meanwhile: the old one would land over it. */
export async function sendList(skills: Parameters<typeof shareList>[0], send: (list: ShareSkill[]) => unknown, draw = png) {
  const mine = ++asked;
  const list = await shareList(skills, draw);
  if (mine === asked) await send(list);
}
