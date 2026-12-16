import { openLibrary } from "@ore/core";
import type { Command } from "./types.ts";
import { need } from "./util.ts";

export const syncCommands: Record<string, Command> = {
  sync: {
    usage: `[on | code | join <recovery code> | off | status | history [blob]]   Ore Sync (docs/design/ore-sync.md): with nothing, one sync of the library with Ore Cloud (pulls, merges, sends), answering { changed, conflicts, refused?, pending? }. on makes this library's key (or keeps it) and prints its recovery code, to enter on the iPhone; code shows it without turning sync on; join takes the key another device made; off pauses sync here (key and files stay); status says { on, signedIn }; watch runs until its parent quits, writing one \`{"watch":"changed"}\` line on stderr each time a synced file has changed and the folder is quiet again, or Ore Sync's live line says another device wrote (the app syncs then)`,
    async run([sub, ...args]) {
      // Loaded here: the Mac's files and folders, which the iPhone's in-app commands never reach.
      const { joinLibrary, syncNow, syncStatus, turnOff, turnOn } = await import("@ore/core/sync/mac");
      if (sub === "history") {
        const { noteHistory } = await import("@ore/core/sync/mac");
        const data = await noteHistory(openLibrary(), args[0]);
        return { data, text: typeof data === "string" ? data : JSON.stringify(data, null, 2) };
      }
      if (sub === "watch") {
        if (!syncStatus().on) throw new Error("Ore Sync is off for this library.");
        const { watchLibrary } = await import("@ore/core/sync/watch");
        const { listenForNews } = await import("@ore/core/sync/mac");
        const lib = openLibrary();
        const ask = () => process.stderr.write(JSON.stringify({ watch: "changed" }) + "\n");
        // This folder changed, or another device wrote (Ore Sync's live line): either way the app syncs.
        watchLibrary(lib.root, ask);
        listenForNews(lib.root, ask);
        // The app that started it quit (it was handed to launchd, or the pipe it writes to is gone): never outlive it.
        process.stderr.on("error", () => process.exit(0));
        const parent = process.ppid;
        return new Promise<never>(() => setInterval(() => process.ppid !== parent && process.exit(0), 2000));
      }
      if (sub === "status") {
        const s = syncStatus();
        return { data: s, text: `Ore Sync is ${s.on ? "on" : "off"}${s.signedIn ? "" : "; not signed in to Ore Cloud"}` };
      }
      if (sub === "code") {
        const { showCode } = await import("@ore/core/sync/mac");
        const code = showCode();
        return { data: { code }, text: `Recovery code (keep it safe):\n  ${code}` };
      }
      if (sub === "on") {
        const code = turnOn();
        return { data: { code }, text: `Ore Sync is on. Recovery code (enter it on your iPhone, and keep it safe):\n  ${code}` };
      }
      if (sub === "join") {
        const code = joinLibrary(need(args.join(" ") || undefined, "<recovery code>"));
        return { data: { code }, text: "Ore Sync is on, with the library's key." };
      }
      if (sub === "off") {
        turnOff();
        return { data: { on: false }, text: "Ore Sync is off on this Mac. Your library stays as it is." };
      }
      if (sub) throw new Error(`unknown subcommand "${sub}" (on|code|join|off|status|history|watch)`);
      const r = await syncNow(openLibrary());
      const lines = [`Synced: ${r.changed} file${r.changed === 1 ? "" : "s"} changed here`, ...r.conflicts.map((p) => `  Changed on both devices (yours kept, the other is a version): ${p}`), ...(r.refused ? [`  ${r.refused}`] : []), ...(r.pending ? ["  Some changes wait for the next sync."] : [])];
      return { data: r, text: lines.join("\n") };
    },
  },
};
