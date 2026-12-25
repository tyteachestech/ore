import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ANSWER_DRAWING_LIMITS as limits, type AnswerDrawing } from "../../../packages/core/src/answer-drawing";
import { Hint } from "./Hint";
import { ArrowCounterClockwise, ArrowClockwise, ArrowRight, Eraser, PencilSimple, Square, TextT } from "./icons";
import { is } from "./keys";
import type { El, Pt } from "./draw/model";
import { Element } from "./draw/render";
import { checkedDrawing, drawingElement, drawingPoint, DrawingStroke, type Mark } from "./drawing-marks";
import "./AnswerDrawing.css";

const tools = [["Pen", PencilSimple], ["Arrow", ArrowRight], ["Box", Square], ["Label", TextT], ["Eraser", Eraser]] as const;
type Tool = (typeof tools)[number][0];
const { width, height } = limits;
const viewBox = `0 0 ${width} ${height}`;
const empty: Mark[] = [];
const ink = (color: string) => color === "transparent" ? color : "currentColor";
const scene = (els: El[]) => els.map((e) => <Element key={e.id} e={e} map={ink} />);

/** Quitting the app or hiding Quick Quiz can unmount a focused pad without a blur.
 *  Commit a valid label or keyboard stroke through the normal edit path first. */
export function finishDrawingEdit() {
  const active = document.activeElement;
  if ((active instanceof HTMLInputElement || active instanceof SVGSVGElement) && active.closest("[data-answer-drawing]")) active.blur();
}

export function DrawingPicture({ value }: { value: AnswerDrawing }) {
  const elements = useMemo(() => value.marks.map(drawingElement), [value]);
  const labels = value.marks.flatMap((m) => m.kind === "label" ? [m.text] : []);
  return (
    <svg className="answer-drawing-picture" viewBox={viewBox} role="img" aria-label={["Your drawing", ...labels].join(", ")}>
      {scene(elements)}
    </svg>
  );
}

const initial = (value?: AnswerDrawing) => ({ steps: [value], at: 0 });
const keyboard = -1;

/** One pad per exercise. Text/Draw can hide it without losing its own Undo.
 *  Review's capture handler leaves keys inside data-answer-drawing to this component. */
export function DrawingPad({ value, onChange, disabled = false }: {
  value?: AnswerDrawing;
  onChange: (next: AnswerDrawing | undefined) => void;
  disabled?: boolean;
}) {
  const marks = value?.marks ?? empty;
  const elements = useMemo(() => marks.map(drawingElement), [marks]);
  const board = useRef<SVGSVGElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const drag = useRef<{ id: number; stroke: DrawingStroke } | null>(null);
  const frame = useRef<number | null>(null);
  const [tool, setTool] = useState<Tool>("Pen");
  const [history, setHistory] = useState(() => initial(value));
  const [preview, setPreview] = useState<El[] | null>(null);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [label, setLabel] = useState<Pt | null>(null);
  const [error, setError] = useState("");
  const keys = useId(), warning = useId();
  const focusBoard = () => board.current?.focus({ preventScroll: true });
  const cancel = () => {
    drag.current = null;
    setPreview(null);
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };
  useLayoutEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);
  // An externally restored answer replaces local history, including any gesture in flight.
  useLayoutEffect(() => {
    const last = history.steps[history.at];
    const changed = last !== value && JSON.stringify(last) !== JSON.stringify(value);
    if (changed) setHistory(initial(value));
    if (changed || disabled) {
      cancel();
      setCursor(null);
      setLabel(null);
      setError("");
    }
  }, [value, history, disabled]);

  const commit = (next: Mark[]) => {
    if (disabled || next === marks) return true;
    const result = checkedDrawing(next);
    if ("error" in result) {
      setError(result.error);
      return false;
    }
    setError("");
    const steps = [...history.steps.slice(0, history.at + 1), result.value];
    setHistory({ steps, at: steps.length - 1 });
    onChange(result.value);
    return true;
  };
  const step = (by: -1 | 1) => {
    if (disabled || label) return;
    cancel();
    setError("");
    const at = history.at + by;
    if (at < 0 || at >= history.steps.length) return;
    setHistory({ ...history, at });
    onChange(history.steps[at]);
  };
  const clickHistory = (by: -1 | 1) => {
    if (field.current) return field.current.focus();
    step(by);
    focusBoard();
  };
  const finishLabel = (input: HTMLInputElement) => {
    const text = input.value.trim();
    if (label && text && !commit([...marks, { kind: "label", at: label, text }])) return false;
    input.value = ""; // Enter also blurs the input.
    setLabel(null);
    setError("");
    return true;
  };
  const start = (point: Pt, id: number) => {
    cancel();
    setError("");
    if (tool === "Label") return setLabel(point);
    const stroke = new DrawingStroke(tool, marks, elements);
    stroke.add(point);
    drag.current = { stroke, id };
    setPreview(stroke.scene());
  };
  const move = (point: Pt, id: number, end = false) => {
    const active = drag.current;
    if (!active || active.id !== id) return;
    active.stroke.add(point);
    if (end) {
      cancel();
      commit(active.stroke.marks());
    } else if (id === keyboard) setPreview(active.stroke.scene());
    else if (frame.current === null) {
      // Keep all the pen samples, but lay out the preview only once per frame.
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        if (drag.current === active) setPreview(active.stroke.scene());
      });
    }
  };
  // Leaving for Text, Compare, or a different input method finishes a keyboard
  // stroke. Escape cancels it. A pointer stroke commits only on release.
  const leaveBoard = () => {
    if (drag.current?.id === keyboard) commit(drag.current.stroke.marks());
    cancel();
    setCursor(null);
  };
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return drawingPoint((e.clientX - rect.left) * width / rect.width, (e.clientY - rect.top) * height / rect.height);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (disabled || e.nativeEvent.isComposing || e.keyCode === 229 || e.target === field.current) return;
    if (is(e.nativeEvent, "undo") || is(e.nativeEvent, "redo") || (e.ctrlKey && !e.altKey && e.key.toLowerCase() === "z")) {
      e.preventDefault();
      if (!e.repeat) step(is(e.nativeEvent, "redo") || e.ctrlKey && e.shiftKey ? 1 : -1);
      return;
    }
    const review = board.current?.closest<HTMLElement>(".review[role=dialog]");
    if (e.key === "Escape") {
      e.preventDefault();
      if (label) setLabel(null); // Tab can leave an invalid label open with focus on the board.
      else if (!drag.current && !error) review?.focus({ preventScroll: true });
      cancel();
      setCursor(null);
      setError("");
      return;
    }
    if (e.target === board.current && is(e.nativeEvent, "finish")) {
      e.preventDefault();
      const check = review?.querySelector<HTMLButtonElement>("#review-check");
      if (check && !check.disabled && !e.repeat && !drag.current && !label && !error) check.click();
      return;
    }
    if (e.target !== board.current || e.metaKey || e.ctrlKey || e.altKey || label || (drag.current && drag.current.id !== keyboard)) return;
    const p = cursor ?? [width / 2, height / 2];
    const d = e.shiftKey ? 2 : 12;
    const delta: Record<string, Pt> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
    if (e.key === " " || e.key === "Enter") {
      if (!e.repeat) drag.current ? move(p, keyboard, true) : start(p, keyboard);
      setCursor(p);
    } else if (delta[e.key]) {
      const [dx, dy] = delta[e.key]!;
      const next = drawingPoint(p[0] + dx, p[1] + dy);
      setCursor(next);
      move(next, keyboard);
    } else return;
    e.preventDefault();
  };

  return (
    <div className="answer-drawing" data-answer-drawing="" data-editing={!!(label || preview) || undefined} onKeyDown={key} onKeyUp={(e) => e.stopPropagation()}>
      <div className="answer-drawing-tools" role="group" aria-label="Drawing tools">
        {tools.map(([name, Icon]) => (
          <Hint key={name} text={name} side="top">
            <button type="button" aria-label={name} aria-pressed={tool === name} disabled={disabled}
              onClick={() => {
                if (field.current) return field.current.focus();
                cancel();
                setError("");
                setTool(name);
                focusBoard();
              }}>
              <Icon size={18} aria-hidden="true" />
            </button>
          </Hint>
        ))}
        <span className="answer-drawing-history">
          <Hint text="Undo drawing" keys="undo" side="top">
            <button type="button" aria-label="Undo drawing" disabled={disabled || !history.at} onClick={() => clickHistory(-1)}>
              <ArrowCounterClockwise size={18} aria-hidden="true" />
            </button>
          </Hint>
          <Hint text="Redo drawing" keys="redo" side="top">
            <button type="button" aria-label="Redo drawing" disabled={disabled || history.at === history.steps.length - 1} onClick={() => clickHistory(1)}>
              <ArrowClockwise size={18} aria-hidden="true" />
            </button>
          </Hint>
        </span>
      </div>
      <div className="answer-drawing-board">
        <svg ref={board} viewBox={viewBox} className="answer-drawing-picture" tabIndex={disabled ? -1 : 0}
          role="application" aria-label="Draw your answer" aria-describedby={keys} aria-disabled={disabled} aria-invalid={!label && !!error || undefined}
          onBlur={leaveBoard}
          onPointerDown={(e) => {
            if (e.defaultPrevented || disabled || e.button || !e.isPrimary || (drag.current && drag.current.id !== keyboard)) return;
            e.preventDefault();
            if (drag.current?.id === keyboard) return leaveBoard();
            if (field.current) {
              if (finishLabel(field.current)) focusBoard();
              else field.current.focus();
              return;
            }
            focusBoard();
            if (tool !== "Label") e.currentTarget.setPointerCapture(e.pointerId);
            setCursor(null);
            start(point(e), e.pointerId);
          }}
          onPointerMove={(e) => { if (drag.current) move(point(e), e.pointerId); }}
          onPointerUp={(e) => { if (drag.current) move(point(e), e.pointerId, true); }}
          onLostPointerCapture={(e) => { if (drag.current?.id === e.pointerId) cancel(); }}
          onPointerCancel={(e) => { if (drag.current?.id === e.pointerId) cancel(); }}>
          {scene(preview ?? elements)}
          {cursor && <circle cx={cursor[0]} cy={cursor[1]} r={5} stroke="currentColor" fill="var(--bg)" strokeWidth={2} />}
        </svg>
        <span hidden id={keys}>Arrow keys move. Shift moves in smaller steps. Space starts and finishes. Escape cancels.</span>
        {label && (
          <input ref={field} className="field" aria-label="Diagram label" type="text" autoFocus autoComplete="off"
            aria-invalid={!!error} aria-describedby={error ? warning : undefined}
            style={{ left: `clamp(4px, ${100 * label[0] / width}%, 100% - var(--label-width) - 4px)`, top: `clamp(23px, ${100 * label[1] / height}%, 100% - 23px)` }}
            onChange={() => setError("")}
            onBlur={(e) => { if (!disabled) finishLabel(e.currentTarget); }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229 || (e.key !== "Enter" && e.key !== "Escape")) return;
              e.preventDefault();
              if (e.key === "Escape") e.currentTarget.value = "";
              if (finishLabel(e.currentTarget)) focusBoard();
            }}
          />
        )}
      </div>
      {error && <div className="answer-drawing-error" role="alert" id={warning}>{error}</div>}
    </div>
  );
}
