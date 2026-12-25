import type { Browser, BrowserContextOptions, Locator, Page } from "playwright";

/** WebKit can play through the Mac's speakers even headless. Mute only the last step so the
 *  sound settings, ambience meter, playback clock and end events still work in tests. */
export async function newMutedPage(browser: Browser, options?: BrowserContextOptions) {
  // Mac WebKit otherwise uses the system clock even when the test library runs at midday.
  const page = await browser.newPage({ timezoneId: process.env.TZ || undefined, ...options });
  await page.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) {
        super(options);
        const silent = this.createGain();
        silent.gain.value = 0;
        silent.connect(this.destination);
        Object.defineProperty(this, "destination", { value: silent });
      }
    };

    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      this.muted = true;
      return play.call(this);
    };

    if (window.speechSynthesis) {
      const speak = speechSynthesis.speak.bind(speechSynthesis);
      speechSynthesis.speak = (utterance) => {
        utterance.volume = 0;
        speak(utterance);
      };
    }
  });
  return page;
}

/** A real touch on the middle of what the locator finds, once it has stopped moving (a page or sheet sliding in). */
export async function tap(page: Page, target: Locator) {
  const el = target.first();
  await el.scrollIntoViewIfNeeded();
  let b = await el.boundingBox();
  for (let i = 0; i < 20; i++) {
    await Bun.sleep(50);
    const now = await el.boundingBox();
    if (now && b && now.x === b.x && now.y === b.y) break;
    b = now;
  }
  if (!b) throw new Error(`nothing on screen to tap: ${target}`);
  // An error can cover the last row for eight seconds (D317). A progress toast may stay.
  // In that case fail here, before a tap intended for the row reaches the toast itself.
  const end = Date.now() + 10_000;
  while (b && await el.evaluate((e, [x, y]) => {
    const hit = document.elementFromPoint(x, y);
    return !e.contains(hit) && !!hit?.closest(".toasts");
  }, [b.x + b.width / 2, b.y + b.height / 2] as const)) {
    if (Date.now() >= end) throw new Error(`a toast still covers the tap on ${target}`);
    await Bun.sleep(200);
    await el.scrollIntoViewIfNeeded();
    b = await el.boundingBox();
  }
  if (!b) throw new Error(`nothing on screen to tap: ${target}`);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
}

/** Drags across a phrase in the reader, as he selects with the mouse. */
export async function select(page: Page, phrase: string) {
  const find = () => page.evaluate((phrase) => {
    const walk = document.createTreeWalker(document.querySelector(".doc")!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      const i = n.data.indexOf(phrase);
      if (i < 0) continue;
      n.parentElement!.scrollIntoView({ block: "center" });
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + phrase.length);
      const rects = r.getClientRects();
      const a = rects[0]!, z = rects[rects.length - 1]!;
      // A nearby picture can push the words down as it loads (F888). A picture below the last
      // line or in a parked slab can't, and WebKit may never request it while the reader sits here.
      const loading = [...document.querySelectorAll<HTMLImageElement>(".doc img")].some((img) => {
        if (img.complete) return false;
        const b = img.getClientRects()[0];
        return b && b.bottom > -innerHeight && b.top < z.bottom;
      });
      return { x1: a.left + 1, y1: a.top + a.height / 2, x2: z.right - 1, y2: z.top + z.height / 2, loading };
    }
    return null;
  }, phrase);
  // The source's head shows before its text has loaded (F913): wait for the words.
  let box = await find();
  for (const until = Date.now() + 5000; !box && Date.now() < until; box = await find()) await page.waitForTimeout(50);
  // Wait for both ends of the drag to settle. On a wrapped line the end can move by itself.
  const end = Date.now() + 5000;
  for (let last = ""; box; box = await find()) {
    const now = [box.x1, box.y1, box.x2, box.y2].map(Math.round).join(",");
    if (!box.loading && now === last) break;
    if (Date.now() >= end) throw new Error(box.loading ? `a picture near “${phrase}” is still loading` : `“${phrase}” did not settle in the reader`);
    last = box.loading ? "" : now;
    await page.waitForTimeout(50);
  }
  if (!box) throw new Error(`“${phrase}” is not in the reader`);
  await page.mouse.move(box.x1, box.y1);
  await page.mouse.down();
  await page.mouse.move(box.x2, box.y2, { steps: 5 });
  await page.mouse.up();
}
