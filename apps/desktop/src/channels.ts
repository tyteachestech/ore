import { SOLID } from "./line-icons";

/* The ambience radio's channels (D254): what each is called, its icon, and how long one has played. */

export type ChannelId = "cave" | "rain" | "lamp" | "deep" | "focus";
export const CHANNELS: { id: ChannelId; name: string }[] = [
  { id: "cave", name: "Cave" },
  { id: "rain", name: "Rain" },
  { id: "lamp", name: "Lamp" },
  { id: "deep", name: "Deep mine" },
  { id: "focus", name: "Focus" },
];

/** Each channel's icon (line-icons.ts). */
export const CHANNEL_ICON: Record<ChannelId, string> = { cave: SOLID.Cave!, rain: SOLID.Rain!, lamp: SOLID.Lamp!, deep: SOLID.Deep!, focus: SOLID.Focus! };

/** Minutes and seconds, as a player shows them: 1:05. */
export function clock(seconds: number) {
  const e = Math.max(0, Math.floor(seconds));
  return `${Math.floor(e / 60)}:${String(e % 60).padStart(2, "0")}`;
}
