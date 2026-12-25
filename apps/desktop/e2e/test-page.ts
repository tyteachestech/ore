import type { Browser, BrowserContextOptions } from "playwright";

/** WebKit can play through the Mac's speakers even headless. Mute only the last step so the
 *  sound settings, ambience meter, playback clock and end events still work in tests. */
export async function newMutedPage(browser: Browser, options?: BrowserContextOptions) {
  // The page takes this process's zone by name: on a Mac, WebKit keeps the Mac's own whatever TZ says (F1439).
  const page = await browser.newPage({ ...(process.env.TZ && { timezoneId: process.env.TZ }), ...options });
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
