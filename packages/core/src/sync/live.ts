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
  /** How long news waits before it is weighed (ms): this device's own write is news too, and its sync saves where
   *  it has got to only as it ends. */
  settle?: number;
  /** How long a line must stay open before its next drop is dialled from `first` again (ms). */
  steady?: number;
}

/** Where this device's sync has got to: the log's sequence and the log's id. */
export interface Had {
  seq: number;
  log?: string;
}

/** Listens on `server`'s live line as the session's person (read again each time the line opens, so a new sign-in
 *  is used). `have` is where this device's sync has got to; `news` is called when the server's log is elsewhere
 *  (further on, or started again). Returns the stop. */
export function listenLive(server: string, session: () => string, have: () => Had, news: () => void, opts: LiveOptions = {}): () => void {
  const first = opts.first ?? 1000;
  const most = opts.most ?? 5 * 60_000;
  let wait = first;
  let stopped = false;
  let ws: WebSocket | null = null;
  let again: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  let weigh: ReturnType<typeof setTimeout> | undefined;
  let latest: Had | null = null;
  const differs = (h: Had) => {
    const mine = have();
    return h.seq !== mine.seq || (!!h.log && !!mine.log && h.log !== mine.log);
  };
  const url = `${server.replace(/^http/, "ws")}/sync/live`;
  const open = () => {
    if (stopped) return;
    // Bun takes headers on a WebSocket; the session goes as it does on every other call, never in the address.
    const line = new WebSocket(url, { headers: { authorization: `Bearer ${session()}` } } as unknown as string[]);
    ws = line;
    const every = opts.ping ?? 50_000;
    let opened = 0;
    let heard = 0;
    line.onopen = () => {
      opened = heard = Date.now();
      ping = setInterval(() => {
        // The server answers every ping. Two gone unanswered is a line that looks open and isn't (the Mac slept,
        // the network changed): closed here, so it is dialled again, not left deaf until the system gives up on it.
        // Dialled again here, not when its close comes back: a dead peer never answers that either.
        if (Date.now() - heard > 2 * every) return gone(), line.close();
        if (line.readyState === WebSocket.OPEN) line.send("ping");
      }, every);
    };
    line.onmessage = (e) => {
      heard = Date.now();
      const said = (() => {
        try {
          return JSON.parse(String(e.data)) as { seq?: unknown; log?: unknown };
        } catch {
          return null;
        }
      })();
      if (typeof said?.seq !== "number") return;
      latest = { seq: said.seq, log: typeof said.log === "string" ? said.log : undefined };
      clearTimeout(weigh);
      weigh = setTimeout(() => latest && differs(latest) && news(), opts.settle ?? 1500);
    };
    let over = false;
    const gone = () => {
      if (over) return;
      over = true;
      clearInterval(ping);
      if (stopped || ws !== line) return;
      // A line that held is a line that works: its drop waits from the start again. One that opened, said its
      // number and dropped at once is dialled less and less often, as one that never opened is.
      if (opened && Date.now() - opened >= (opts.steady ?? 10_000)) wait = first;
      again = setTimeout(open, wait);
      wait = Math.min(wait * 2, most);
    };
    line.onclose = gone;
  };
  open();
  return () => {
    stopped = true;
    clearTimeout(again);
    clearTimeout(weigh);
    clearInterval(ping);
    ws?.close();
  };
}
