// Ore Sync's live line (docs/design/ore-sync.md, "Keeping in step"): while the app is open, a WebSocket to the
// library's object on Ore Cloud, which says its log's newest sequence when the line opens and after every write. A
// sequence past what this device has synced asks for a sync, so a change made on the iPhone reaches an open Mac in
// about a second, not at the next minute's sync. The line carries no file, name or path: only that number.

export interface LiveOptions {
  /** The wait before trying again after the line drops, doubling up to `most` (ms). */
  first?: number;
  most?: number;
  /** How often to say something, so no proxy on the way takes a quiet line for a dead one (ms). */
  ping?: number;
}

/** Listens on `server`'s live line as the session's person. `have` is the sequence this device has synced to;
 *  `news` is called when the server's is past it. Returns the stop. */
export function listenLive(server: string, session: string, have: () => number, news: () => void, opts: LiveOptions = {}): () => void {
  const first = opts.first ?? 1000;
  const most = opts.most ?? 5 * 60_000;
  let wait = first;
  let stopped = false;
  let ws: WebSocket | null = null;
  let again: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  const url = `${server.replace(/^http/, "ws")}/sync/live`;
  const open = () => {
    if (stopped) return;
    // Bun takes headers on a WebSocket; the session goes as it does on every other call, never in the address.
    const line = new WebSocket(url, { headers: { authorization: `Bearer ${session}` } } as unknown as string[]);
    ws = line;
    line.onopen = () => {
      wait = first;
      ping = setInterval(() => line.readyState === WebSocket.OPEN && line.send("ping"), opts.ping ?? 50_000);
    };
    line.onmessage = (e) => {
      const seq = (() => {
        try {
          return (JSON.parse(String(e.data)) as { seq?: unknown }).seq;
        } catch {
          return null;
        }
      })();
      if (typeof seq === "number" && seq > have()) news();
    };
    line.onclose = () => {
      clearInterval(ping);
      if (stopped || ws !== line) return;
      again = setTimeout(open, wait);
      wait = Math.min(wait * 2, most);
    };
  };
  open();
  return () => {
    stopped = true;
    clearTimeout(again);
    clearInterval(ping);
    ws?.close();
  };
}
