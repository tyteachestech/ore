import { useCallback, useEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type RenderTask } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { Hint } from "./Hint";
import { PHONE } from "./ore";
import { load, save } from "./util";
import { CaretLeft, CaretRight } from "./icons";
import { Working } from "./Working";
import { lines, passage, type Box } from "./original-match";
import { pdfData } from "../../../packages/core/src/ingest/pdf-data";

GlobalWorkerOptions.workerSrc = workerUrl;

/** The page being drawn. Still here when the tab opens: it took the window down, and opening the source again died on
 *  it each time (month rehearsal, clinician M5). It is left undrawn until he turns to it himself. */
const DRAWING = "ore.original-drawing";

/** The Original tab (D202): the PDF's own page beside its text, as Preview draws it. `page` is the page being
 *  read, and the tab follows it; ‹ › look at another, until the reading moves to a new page. Loaded only when
 *  the tab is opened (pdf.js is a chunk of its own). `lit` is the passage he clicked in the text: the tab turns
 *  to its page and marks where it sits there (D315), or marks nothing when the page's own words
 *  don't hold it (a scan, a formula). */
export default function OriginalPage({ file, page, pageInView, lit }: { file: string; page: number; pageInView: () => number; lit?: { page: number; text: string } | null }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState(false);
  /** A page that failed to draw (a damaged image or font on it): it says so; the other pages still turn. */
  const [broken, setBroken] = useState<number | null>(null);
  // A scroll may still be waiting for its animation frame. Remember where the text is
  // at the turn, so that earlier scroll cannot take back a later Next or Previous.
  const [turn, setTurn] = useState<{ to: number; from: number } | null>(null);
  const turnTo = useCallback((to: number) => setTurn({ to, from: pageInView() }), [pageInView]);
  const own = turn?.to ?? null;
  const [width, setWidth] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  /** On the phone a pinch zooms the page (Books): once it settles, the page is drawn again that much sharper. */
  const [sharp, setSharp] = useState(1);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => setTurn((t) => t?.from === page ? t : null), [page]);
  useEffect(() => void (lit && turnTo(lit.page)), [lit, turnTo]);
  const [bars, setBars] = useState<Box[]>([]);
  /** The page the canvas shows: a turned page keeps the last one's picture until its own is drawn, and the marks wait for it. */
  const [drawn, setDrawn] = useState(0);
  const first = useRef<HTMLElement>(null);
  useEffect(() => setSharp(1), [own, page, file]);
  useEffect(() => {
    let gone = false;
    let task: ReturnType<typeof getDocument> | undefined;
    setPdf(null);
    setDrawn(0);
    setError(false);
    // The bytes are fetched here: pdf.js only fetches http(s) itself, and the app's files come over `asset:`.
    fetch(convertFileSrc(file))
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => (task = getDocument({ data, ...pdfData, useSystemFonts: true })).promise)
      .then((d) => !gone && setPdf(d))
      .catch(() => !gone && setError(true));
    return () => {
      gone = true;
      void task?.destroy();
    };
  }, [file]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const count = pdf?.numPages ?? 0;
  const shown = Math.min(Math.max(own ?? page, 1), count || 1);
  useEffect(() => {
    const c = canvas.current;
    if (!pdf || !c || !width) return;
    const at = `${file}#${shown}`;
    if (own === null && load(DRAWING) === at) return setBroken(shown);
    save(DRAWING, at);
    const settled = () => load(DRAWING) === at && save(DRAWING, "");
    let gone = false;
    let task: RenderTask | undefined;
    void pdf.getPage(shown).then((pg) => {
      if (gone) return;
      const base = pg.getViewport({ scale: 1 });
      const view = pg.getViewport({ scale: (width / base.width) * (window.devicePixelRatio || 1) * sharp });
      // Drawn off the page and swapped in whole, so a turned page never shows half-drawn.
      const draft = document.createElement("canvas");
      draft.width = Math.round(view.width);
      draft.height = Math.round(view.height);
      task = pg.render({ canvas: draft, viewport: view });
      return task.promise.then(() => {
        if (gone) return;
        c.width = draft.width;
        c.height = draft.height;
        c.getContext("2d")?.drawImage(draft, 0, 0);
        c.dataset.page = String(shown);
        setDrawn(shown);
        setBroken(null);
      });
    }).catch(() => !gone && setBroken(shown)).finally(() => gone || settled()); // one given up is settled already, and its page may be drawing again
    return () => {
      gone = true;
      task?.cancel();
      settled();
    };
  }, [pdf, shown, width, sharp, own === null]); // Try again asks for the same page by hand

  useEffect(() => {
    setBars([]);
    if (!pdf || !lit || lit.page !== shown || drawn !== shown) return;
    let gone = false;
    void pdf.getPage(shown).then(async (pg) => {
      const view = pg.getViewport({ scale: 1 });
      const runs = (await pg.getTextContent()).items.flatMap((it) => ("str" in it ? [it] : []));
      const found = passage(runs.map((r) => r.str), lit.text);
      if (gone || !found) return;
      setBars(lines(runs.slice(found[0], found[1] + 1).map((r) => {
        // A run's box in the PDF's own units, from its baseline: a little below for descenders.
        const [x, y] = [r.transform[4] as number, r.transform[5] as number];
        const [x1, y1] = view.convertToViewportPoint(x, y - r.height * 0.22) as [number, number];
        const [x2, y2] = view.convertToViewportPoint(x + r.width, y + r.height * 0.82) as [number, number];
        return { left: (Math.min(x1, x2) / view.width) * 100, top: (Math.min(y1, y2) / view.height) * 100, width: (Math.abs(x2 - x1) / view.width) * 100, height: (Math.abs(y2 - y1) / view.height) * 100 };
      })));
    }).catch(() => {});
    return () => void (gone = true);
  }, [pdf, shown, lit, drawn]);
  // The lit passage comes into the panel's view when it is below or above what shows.
  useEffect(() => void (bars.length && first.current?.scrollIntoView({ block: "nearest" })), [bars]);
  const sheet = (
    <div className="original-page">
      <canvas ref={canvas} role="img" aria-label={`Page ${shown} of the original`} hidden={broken === shown} />
      {broken === shown && <p className="loading">{PHONE ? "This page can’t be shown here. Its text is in the source." : "This page can’t be shown here. Open the original from ⋯ to see it."}{own === null && <> <button className="settings-btn" onClick={() => turnTo(shown)}>Try again</button></>}</p>}
      {bars.map((b, i) => <i key={i} ref={i ? undefined : first} className="original-lit" style={{ left: `${b.left}%`, top: `${b.top}%`, width: `${b.width}%`, height: `${b.height}%` }} />)}
    </div>
  );

  return (
    <div className="original" ref={box}>
      {error ? (
        // The phone's ⋯ has no Open original for a file (it stays on the Mac): it names what it can do (Codex UX sweep 7).
        <p className="loading">{PHONE ? "This file’s pages can’t be shown here. Its text is in the source, and the original opens on your Mac." : "This file’s pages can’t be shown here. Open the original from ⋯ to see them."}</p>
      ) : !pdf ? (
        <p className="loading"><Working label="Opening the original…" /></p>
      ) : (
        <>
          {count > 1 && (
            <div className="original-pager" role="group" aria-label="Pages of the original">
              <Hint text="Previous page" side="bottom">
                <button className="icon-btn" aria-label="Previous page" disabled={shown === 1} onClick={() => turnTo(shown - 1)}><CaretLeft size={11} aria-hidden="true" /></button>
              </Hint>
              <span aria-live="polite">{shown} / {count}</span>
              <Hint text="Next page" side="bottom">
                <button className="icon-btn" aria-label="Next page" disabled={shown === count} onClick={() => turnTo(shown + 1)}><CaretRight size={11} aria-hidden="true" /></button>
              </Hint>
            </div>
          )}
          {PHONE ? (
            <TransformWrapper
              key={shown}
              minScale={1}
              maxScale={4}
              doubleClick={{ mode: "toggle", step: 1.2 }}
              panning={{ disabled: !zoomed }}
              onTransformed={(_, t) => setZoomed(t.scale > 1.01)}
              onZoomStop={(r) => setSharp(Math.min(3, Math.max(1, Math.ceil(r.state.scale))))}
              onPinchingStop={(r) => setSharp(Math.min(3, Math.max(1, Math.ceil(r.state.scale))))}
            >
              <TransformComponent wrapperStyle={{ width: "100%" }} contentStyle={{ width: "100%" }}>
                {sheet}
              </TransformComponent>
            </TransformWrapper>
          ) : sheet}
        </>
      )}
    </div>
  );
}
