// Keep the phone's write acknowledgments and the browser shell in step with scan.rs (wanted, picture).
export const PICTURE = /(?:^|\/)(thumbnail|course-cover)\.(jpe?g|png|webp|gif)$/i;
export const listed = (path: string) =>
  /(?:^|\/)\.skill$/.test(path) || /\.(md|ya?ml|jsonl?|excalidraw|vtt)$/i.test(path) || PICTURE.test(path);
