import type { FirstScan, LibraryMode, Scan } from "./fs";
import { recentScan } from "./scan-files";

type Folder = LibraryMode & { root: string | null };
type Invoke = <T>(command: string, args: Record<string, unknown>) => Promise<T>;

/** Start the selected folder while the app loads. A share must land there before the
 * first listing. The screen consumes a failed lookup once, then can ask again. */
export function phoneOpening(invoke: Invoke) {
  const deliverPendingShares = () => invoke<number>("share_inbox", {}).catch(() => 0);
  let opening: Promise<(Folder & { firstScan(): Promise<FirstScan> }) | null> | undefined;
  function lookup(choice?: boolean) {
    return opening ??= invoke<Folder | null>("library_dir", { choice }).then((folder) => {
      if (!folder) return null;
      const { root, local } = folder;
      const scan = () => deliverPendingShares().then(async () => {
        const startedAt = Date.now();
        return { ...await invoke<Scan>("library_scan", { root, local }), startedAt };
      });
      let first = root ? scan() : undefined;
      // Mount will report the original error even if the scan finishes before React starts.
      void first?.catch(() => {});
      return {
        ...folder,
        async firstScan() {
          const listing = first;
          first = undefined;
          if (!listing) return scan();
          const rows = await listing;
          // The phone may have gone to sleep between opening and mounting.
          return recentScan(rows.startedAt) ? rows : scan();
        },
      };
    });
  }
  async function directory(choice?: boolean) {
    const pending = lookup(choice);
    let folder;
    try {
      folder = await pending;
      return folder;
    } finally {
      if (!folder?.root && pending === opening) opening = undefined;
    }
  }
  return { deliverPendingShares, prepare: () => lookup(), directory };
}
