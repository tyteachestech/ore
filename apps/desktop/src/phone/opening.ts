import type { LibraryMode, Scan } from "./fs";
import { FRESH_MS } from "./scan-files";

type Folder = LibraryMode & { root: string | null };
type Invoke = <T>(command: string, args: Record<string, unknown>) => Promise<T>;

/** Start the selected folder while the app loads. A share must land there before the
 * first listing. The screen consumes a failed lookup once, then can ask again. */
export function phoneOpening(invoke: Invoke) {
  const shared = () => invoke<number>("share_inbox", {}).catch(() => 0);
  let opening: Promise<(Folder & { firstScan(): Promise<Scan> }) | null> | undefined;
  function lookup(choice?: boolean) {
    return opening ??= invoke<Folder | null>("library_dir", { choice }).then((folder) => {
      if (!folder) return null;
      const { root, local } = folder;
      let began = 0;
      const scan = () => shared().then(() => {
        began = Date.now();
        return invoke<Scan>("library_scan", { root, local });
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
          const age = Date.now() - began;
          return age >= 0 && age < FRESH_MS ? rows : scan();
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
  return { shared, prepare: () => lookup(), directory };
}
