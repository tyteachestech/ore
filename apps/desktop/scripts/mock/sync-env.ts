// A test library never syncs with Tyler's real Ore Sync. `ore sync` finds the sync key and Ore Cloud session in
// ~/Library/Application Support/com.tylerpoelking.ore unless ORE_SYNC_HOME says otherwise, so a mock or a nightly
// run on his Mac once synced its throwaway library with his real one and deleted his files on the server
// (F-new-e2e-real-sync). Every run that starts `ore` or the app on a test library takes its env from here.
import { join } from "node:path";

/** The env for `ore` (or the app) on a test library: its own empty sync home inside the library's `.ore/`, and an
 *  Ore Cloud address nothing answers, unless the run set them on purpose. */
export const testSyncEnv = (lib: string, env: Record<string, string | undefined> = process.env) => ({
  ORE_SYNC_HOME: env.ORE_SYNC_HOME || join(lib, ".ore", "sync-home"),
  ORE_CLOUD_URL: env.ORE_CLOUD_URL || "http://127.0.0.1:9",
});
