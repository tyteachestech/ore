import type { Browser, BrowserContextOptions } from "playwright";

/** WebKit can play through the Mac's speakers even headless. Mute only the last step so the
 *  sound settings, ambience meter, playback clock and end events still work in tests. */
export async function newMutedPage(browser: Browser, options?: BrowserContextOptions) {
  // The run's own zone, given to the page: WebKit on a Mac doesn't read `TZ`, and no journey ran there (F-new-mac-zone).
  const page = await browser.newPage({ timezoneId: process.env.TZ, ...options });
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
