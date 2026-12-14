// Ore Sync's live line (packages/core/src/sync/live.ts): the server says its log's newest sequence when a device
// connects and after each write; the device asks for a sync only when that is past what it has, and comes back
// after the line drops.
import { afterEach, expect, test } from "bun:test";
import type { Server, ServerWebSocket } from "bun";
import { listenLive } from "../src/sync/live.ts";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// News that must come is waited for until it has, not for a fixed 50 ms: a busy runner took longer once (F-new-sync-live-fixed-wait).
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 400 && !ok(); i++) await wait(10);
};
let server: Server<unknown> | null = null;
let stop = () => {};
afterEach(() => {
  stop();
  server?.stop(true);
});

function stand(seq: number) {
  const open = new Set<ServerWebSocket<unknown>>();
  const auth: (string | null)[] = [];
  let drop = false;
  server = Bun.serve({
    port: 0,
    fetch(req, s) {
      auth.push(req.headers.get("authorization"));
      if (new URL(req.url).pathname !== "/sync/live") return new Response("no", { status: 404 });
      return s.upgrade(req, { data: null }) ? undefined : new Response("upgrade", { status: 426 });
    },
    websocket: {
      open: (ws) => void (open.add(ws), ws.send(JSON.stringify({ seq })), drop && ws.close()),
      message() {},
      close: (ws) => void open.delete(ws),
    },
  });
  return { url: `http://127.0.0.1:${server.port}`, open, auth, dropping: () => void (drop = true), tell: (n: number) => open.forEach((ws) => ws.send(JSON.stringify({ seq: n }))) };
}

test("news past what this device has asks for a sync; what it already has asks for none", async () => {
  const s = stand(5);
  let have = 5;
  const asked: number[] = [];
  stop = listenLive(s.url, () => "the-session", () => ({ seq: have }), () => asked.push(have), { first: 20, settle: 10 });
  await wait(150);
  expect(s.auth).toEqual(["Bearer the-session"]);
  expect(asked).toEqual([]);
  s.tell(6);
  await until(() => asked.length > 0);
  await wait(30);
  expect(asked).toEqual([5]);
  have = 7;
  s.tell(7);
  await wait(50);
  expect(asked).toEqual([5]);
});

test("a line that drops comes back, and a change made meanwhile asks for a sync", async () => {
  const s = stand(1);
  const asked: string[] = [];
  stop = listenLive(s.url, () => "x", () => ({ seq: 1 }), () => asked.push("sync"), { first: 20, settle: 10 });
  await wait(150);
  expect(s.open.size).toBe(1);
  // The server restarts with a write this device missed.
  const port = server!.port;
  server!.stop(true);
  await wait(30);
  server = Bun.serve({ port, fetch: (req, srv) => (srv.upgrade(req, { data: null }) ? undefined : new Response("", { status: 426 })), websocket: { open: (ws) => void ws.send(JSON.stringify({ seq: 2 })), message() {} } });
  await until(() => asked.length > 0);
  await wait(50);
  expect(asked).toEqual(["sync"]);
});

test("stopped, it closes the line and never comes back", async () => {
  const s = stand(1);
  stop = listenLive(s.url, () => "x", () => ({ seq: 1 }), () => {}, { first: 20, settle: 10 });
  await wait(150);
  stop();
  await wait(100);
  expect(s.open.size).toBe(0);
  expect(s.auth.length).toBe(1);
});

test("this device's own write, news of which comes before its sync has saved, asks for nothing once it has", async () => {
  const s = stand(3);
  let have = 3;
  const asked: number[] = [];
  stop = listenLive(s.url, () => "x", () => ({ seq: have }), () => asked.push(have), { first: 20, settle: 80 });
  await wait(150);
  s.tell(4);
  await wait(20);
  have = 4;
  await wait(150);
  expect(asked).toEqual([]);
});

test("a log that started again (another account, a wipe) is news even at a lower sequence", async () => {
  const s = stand(0);
  const asked: string[] = [];
  stop = listenLive(s.url, () => "x", () => ({ seq: 500, log: "old" }), () => asked.push("sync"), { first: 20, settle: 10 });
  await wait(150);
  expect(asked).toEqual(["sync"]);
  s.open.forEach((ws) => ws.send(JSON.stringify({ seq: 3, log: "new" })));
  await until(() => asked.length > 1);
  await wait(30);
  expect(asked).toEqual(["sync", "sync"]);
});

test("a line gone quiet (the Mac slept, the network changed) is closed and dialled again (F1297)", async () => {
  // This server never answers a ping, as a half-open socket doesn't.
  const s = stand(5);
  stop = listenLive(s.url, () => "s", () => ({ seq: 5 }), () => {}, { first: 20, settle: 10, ping: 30 });
  await wait(250);
  expect(s.auth.length).toBeGreaterThan(1);
});

test("a server that takes the line, says its number and drops it is dialled less and less often", async () => {
  const s = stand(5);
  s.dropping();
  stop = listenLive(s.url, () => "s", () => ({ seq: 5 }), () => {}, { first: 20, settle: 10, steady: 5000 });
  await wait(400);
  // 20, 40, 80, 160 ms apart: five dials or so, not one every 20 ms.
  expect(s.auth.length).toBeLessThan(8);
});

test("a deaf line is dialled again at once, not when the dead peer's close finally times out", async () => {
  // A socket whose close never comes back, as one whose peer is gone: Bun waits about 36 s for it.
  const real = globalThis.WebSocket;
  const dials: number[] = [];
  class Deaf {
    static OPEN = 1;
    readyState = 1;
    onopen: (() => void) | null = null;
    onmessage: ((e: { data: string }) => void) | null = null;
    onclose: (() => void) | null = null;
    constructor() {
      dials.push(Date.now());
      setTimeout(() => this.onopen?.(), 1);
    }
    send() {}
    close() {}
  }
  globalThis.WebSocket = Deaf as unknown as typeof WebSocket;
  try {
    stop = listenLive("http://nowhere", () => "s", () => ({ seq: 5 }), () => {}, { first: 20, settle: 10, ping: 30 });
    await wait(300);
    expect(dials.length).toBeGreaterThan(1);
  } finally {
    stop();
    stop = () => {};
    globalThis.WebSocket = real;
  }
});
