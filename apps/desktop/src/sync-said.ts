// What Ore Sync says after a sync, the same on the Mac and the iPhone: each conflict, and a refusal or a failure
// once while it lasts (the same news a minute later isn't news), said again if it comes back after a good sync.
import type { Result } from "../../../packages/core/src/sync/client";

export type SyncSay = (text: string, kind: "info" | "error") => void;

export function syncTeller(device: string, say: SyncSay) {
  const told = new Set<string>();
  return (r: Pick<Result, "changed" | "conflicts" | "refused"> | Error) => {
    if (r instanceof Error) {
      if (!told.has("failed")) (told.add("failed"), say(`Ore Sync couldn’t sync: ${r.message}`, "error"));
      return;
    }
    told.delete("failed");
    for (const p of r.conflicts) say(`Changed on both devices: kept ${device}’s, the other is a version. ${p.split("/").pop()}`, "info");
    if (!r.refused) told.delete("refused");
    else if (!told.has("refused")) (told.add("refused"), say(r.refused, "error"));
  };
}
