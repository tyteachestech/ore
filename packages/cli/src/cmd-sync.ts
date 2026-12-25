import { openLibrary } from "@ore/core";
import type { Command } from "./types.ts";
import { need } from "./util.ts";

const codeAnswer = (code: string) => ({ code });
export type SyncCode = ReturnType<typeof codeAnswer>;

const RESTORE_DELETED = "ore sync restore --deleted skips existing files. For each missing file marked deleted, it restores the newest listed version.";
const RESTORE_MODES = `ore sync restore <version> can replace an existing local file. ${RESTORE_DELETED}`;

export const syncCommands: Record<string, Command> = {
  sync: {
    usage: `[on | code | join <recovery code> | off | status | local --confirm | history [blob] | restore [<version> | --deleted] | watch]   Ore Sync (docs/design/ore-sync.md). With no subcommand, sync once and return { changed, conflicts, replaced?, savedEdits?, refused?, pending? }. local --confirm copies and verifies the iCloud library on this Mac, then switches ~/Ore and keeps the original. on enables sync and prints the recovery code. code shows it without changing the key. join takes another device’s code. off pauses sync here and keeps the key and files. status shows { on, signedIn, folder? }. history opens earlier note versions. ore sync restore lists versions from the last 30 days for paths this Mac knows. ${RESTORE_MODES} watch writes one \`{"watch":"changed"}\` line to stderr after a local or remote change until the parent quits, sync stops or the folder changes.`,
    options: { confirm: { type: "boolean" }, deleted: { type: "boolean" } },
    async run([sub, ...args], flags) {
      if (flags.deleted && sub !== "restore") throw new Error(`Use --deleted only with restore. ${RESTORE_DELETED}`);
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
        if (args.length > (flags.deleted ? 0 : 1) || args[0]?.trim() === "") {
          throw new Error(`Pass one version or --deleted alone. ${RESTORE_MODES}`);
        }
        const { restoreList, restoreNow } = await import("@ore/core/sync/mac");
        const lib = openLibrary();
        if (!args.length && !flags.deleted) {
          const list = await restoreList(lib);
          const day = (s: number) => new Date(s * 1000).toISOString().slice(0, 16).replace("T", " ");
          return { data: list, text: list.length ? list.map((v) => `${day(v.replaced)}  ${v.deleted ? "deleted " : "replaced"}  ${v.path}  ${v.blob}`).join("\n") + `\n\nUse the last column for <version>. ${RESTORE_MODES}` : "No versions from the last 30 days are available to restore on this Mac." };
        }
        const done = await restoreNow(lib, args[0]);
        return { data: done, text: done.restored.length ? `Restored:\n${done.restored.map((p) => `  ${p}`).join("\n")}\nThe next sync sends ${done.restored.length === 1 ? "it" : "them"} to your other devices.` : "No file marked deleted in the list is missing on this Mac." };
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
      const r = await syncNow(openLibrary());
      const lines = [`Synced: ${r.changed} file${r.changed === 1 ? "" : "s"} changed here`, ...r.conflicts.map((p) => `  Changed on both devices (yours kept, the other is a version): ${p}`), ...(r.replaced ?? []).map((p) => `  No shared history (the synced copy is in the file, this Mac's is set aside in .ore/conflicts): ${p}`), ...(r.savedEdits ?? []).map((p) => `  Saved your edits in ${p}`), ...(r.refused ? [`  ${r.refused}`] : []), ...(r.pending ? ["  Some changes wait for the next sync."] : [])];
      return { data: r, text: lines.join("\n") };
    },
  },
};
