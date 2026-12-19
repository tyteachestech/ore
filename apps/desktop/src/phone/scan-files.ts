// Keep the phone's write acknowledgments and the browser shell in step with scan.rs (wanted, picture).
export const PICTURE = /(?:^|\/)(thumbnail|course-cover)\.(jpe?g|png|webp|gif)$/i;
export const listed = (path: string) =>
  /(?:^|\/)\.skill$/.test(path) || /\.(md|ya?ml|jsonl?|excalidraw|vtt)$/i.test(path) || PICTURE.test(path);

/** An early listing and a normal command allow the same age for the last scan. */
export const FRESH_MS = 1000;
export function recentScan(startedAt: number, within = FRESH_MS) {
  const age = Date.now() - startedAt;
  return age >= 0 && age < within;
}
