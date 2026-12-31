/** Whether the last mousemove changed the pointer's position. WebKit also fires one when content
 *  moves under a resting pointer, which must not count as pointing at a row. */
let moved = false;
let at = "";
globalThis.window?.addEventListener("mousemove", (e) => {
  const now = `${e.clientX},${e.clientY}`;
  moved = now !== at;
  at = now;
}, true);
export const pointerMoved = () => moved;
