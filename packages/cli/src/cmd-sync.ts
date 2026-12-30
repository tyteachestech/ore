import { openLibrary } from "@ore/core";
import { FOLDERS, emptiedText } from "@ore/core/sync/client";
import type { Command } from "./types.ts";
import { need } from "./util.ts";

const codeAnswer = (code: string) => ({ code });
export type SyncCode = ReturnType<typeof codeAnswer>;

export const syncCommands: Record<string, Command> = {
  sync: {
    usage: `[on | code | join <recovery code> | off | status | local --confirm | history [blob] | restore [blob | --deleted] | watch | --put-back <folders> | --emptied <folders>]   Ore Sync (docs/design/ore-sync.md). With no subcommand, sync once and return { changed, conflicts, replaced?, refused?, pending?, emptied? }. emptied means that every file of these main folders is gone here: nothing was synced. --put-back cards,items brings them back from Ore Cloud. --emptied cards,items (only when the user says they deleted them) deletes them on every device. local --confirm copies and verifies the iCloud library on this Mac, then switches ~/Ore and keeps the original. on enables sync and prints the recovery code. code shows it without changing the key. join takes another device’s code. off pauses sync here and keeps the key and files. status shows { on, signedIn, folder? }. history opens earlier note versions. watch writes one \`{"watch":"changed"}\` line to stderr after a local or remote change until the parent quits, sync stops or the folder changes.`,
    options: { confirm: { type: "boolean" }, deleted: { type: "boolean" }, emptied: { type: "string" }, "put-back": { type: "string" } },
    async run([sub, ...args], flags) {
      // Loaded here: the Mac's files and folders, which the iPhone's in-app commands never reach.
      const { joinLibrary, syncNow, syncStatus, turnOff, turnOn } = await import("@ore/core/sync/mac");
      if (sub === "local") {
        if (!flags.confirm || args.length) throw new Error("Run ore sync local --confirm to copy and verify your library on this Mac, then switch ~/Ore. The iCloud original stays in place.");
        const { moveLocal } = await import("@ore/core/sync/mac");
        const data = await moveLocal();
        return { data, text: `Using ${data.local}. The original stays at ${data.original}.` };
      }
      if (sub === "history") {
        const { noteHistory } = await import("@ore/core/sync/mac");
        const data = await noteHistory(openLibrary(), args[0]);
        return { data, text: typeof data === "string" ? data : JSON.stringify(data, null, 2) };
      }
      if (sub === "restore") {
        const { restoreList, restoreNow } = await import("@ore/core/sync/mac");
        const lib = openLibrary();
        if (!args[0] && !flags.deleted) {
          const list = await restoreList(lib);
          const day = (s: number) => new Date(s * 1000).toISOString().slice(0, 16).replace("T", " ");
          return { data: list, text: list.length ? list.map((v) => `${day(v.replaced)}  ${v.deleted ? "deleted " : "replaced"}  ${v.path}  ${v.blob}`).join("\n") + "\n\nPut one back: ore sync restore <the last column>. Every deleted file: ore sync restore --deleted." : "Nothing was deleted or replaced by a sync in the last 30 days." };
        }
        const done = await restoreNow(lib, flags.deleted ? undefined : args[0]);
        return { data: done, text: done.restored.length ? `Restored:\n${done.restored.map((p) => `  ${p}`).join("\n")}\nThe next sync sends ${done.restored.length === 1 ? "it" : "them"} to your other devices.` : "No deleted file to restore." };
      }
      if (sub === "watch") {
        if (!syncStatus().on) throw new Error("Ore Sync is off for this library.");
        const { realpathSync } = await import("node:fs");
        const { watchLibrary } = await import("@ore/core/sync/watch");
        const { listenForNews } = await import("@ore/core/sync/mac");
        const lib = openLibrary();
        const watching = realpathSync(lib.root);
        const ask = () => process.stderr.write(JSON.stringify({ watch: "changed" }) + "\n");
        // This folder changed, or another device wrote (Ore Sync's live line): either way the app syncs.
        watchLibrary(lib.root, ask);
        listenForNews(lib.root, ask);
        // The app that started it quit (it was handed to launchd, or the pipe it writes to is gone): never outlive it.
        process.stderr.on("error", () => process.exit(0));
        const parent = process.ppid;
        // A separate CLI can switch ~/Ore or turn sync off. The app reopens a watch at its next sync.
        return new Promise<never>(() => setInterval(() => {
          try {
            if (process.ppid !== parent || realpathSync(lib.root) !== watching || !syncStatus(lib.root).on) process.exit(0);
          } catch { process.exit(0); }
        }, 2000));
      }
      if (sub === "status") {
        const s = syncStatus();
        const folder = s.folder === "icloud" ? " Library in iCloud Drive." : s.folder === "local" ? " Library on this Mac." : "";
        return { data: s, text: `Ore Sync is ${s.on ? "on" : "off"}${s.signedIn ? "" : "; not signed in to Ore Cloud"}.${folder}` };
      }
      if (sub === "code") {
        const { showCode } = await import("@ore/core/sync/mac");
        const code = showCode();
        return { data: codeAnswer(code), text: `Recovery code (keep it safe):\n  ${code}` };
      }
      if (sub === "on") {
        const code = await turnOn();
        return { data: codeAnswer(code), text: `Ore Sync is on. Recovery code (enter it on your iPhone, and keep it safe):\n  ${code}` };
      }
      if (sub === "join") {
        const code = await joinLibrary(need(args.join(" ") || undefined, "<recovery code>"));
        return { data: codeAnswer(code), text: "Ore Sync is on, with the library's key." };
      }
      if (sub === "off") {
        await turnOff();
        return { data: { on: false }, text: "Ore Sync is off on this Mac. Your library stays as it is." };
      }
      if (sub) throw new Error(`unknown subcommand "${sub}" (on|code|join|off|status|local|history|restore|watch)`);
      const said = [flags["put-back"], flags.emptied].filter((f) => f !== undefined);
      const folders = String(said[0] ?? "").split(",").map((f) => f.trim());
      // A name that matches nothing would run as an ordinary sync, and delete what he asked to have back.
      if (said.length > 1 || (said.length && !folders.every((f) => FOLDERS.includes(f)))) throw new Error(`Give --put-back or --emptied the folders, with commas between them: ${FOLDERS.join(", ")}`);
      const r = await syncNow(openLibrary(), undefined, said.length ? { folders, back: flags["put-back"] !== undefined } : undefined);
      if (r.emptied) {
        const names = r.emptied.map((e) => e.folder).join(",");
        // Folders gone at once were lost or deleted together: one answer covers them, and one for a part does nothing.
        if (said.length) throw new Error(`Nothing was put back or deleted: more folders are empty than you named. Give all of them at once: ${names}`);
        return { data: r, text: `${emptiedText(r.emptied)}
To put them back: ore sync --put-back ${names}
To delete them everywhere: ore sync --emptied ${names}` };
      }
      const lines = [`Synced: ${r.changed} file${r.changed === 1 ? "" : "s"} changed here`, ...r.conflicts.map((p) => `  Changed on both devices (yours kept, the other is a version): ${p}`), ...(r.replaced ?? []).map((p) => `  No shared history (the synced copy is in the file, this Mac's is set aside in .ore/conflicts): ${p}`), ...(r.refused ? [`  ${r.refused}`] : []), ...(r.pending ? ["  Some changes wait for the next sync."] : [])];
      return { data: r, text: lines.join("\n") };
    },
  },
};
