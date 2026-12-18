// The two devices a direction is drawn for.
export function size(device: string) {
  if (device === "iphone") return { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  if (device === "mac") return { viewport: { width: 1280, height: 800 } };
  throw new Error(`device must be iphone or mac, not ${device}`);
}
