import { expect, test } from "bun:test";
import type { Browser, BrowserContextOptions } from "playwright";
import { newMutedPage } from "../e2e/test-page";
import { middayZone } from "../e2e/midday";

// F1030: a CI part that began before 00:00 UTC and ended after it failed the journeys that lean on the seed's
// "today". Left as a known limit until it failed merges more than once (22 of 133 journey failures of 29 Nov to
// 13 Dec fell in that hour).
test("a run of journeys starts at midday in its own time zone, whatever the UTC hour, on the same date (F1030)", () => {
  for (let h = 0; h < 24; h++) {
    const at = new Date(Date.UTC(2026, 11, 14, h, 59, 59));
    const local = at.toLocaleString("sv", { timeZone: middayZone(h) });
    expect({ h, local }).toEqual({ h, local: "2026-12-14 12:59:59" });
  }
});

// WebKit on the Mac reads the system zone unless a Playwright page explicitly names its own.
test("each journey page takes the library's clock unless the page asks for another one", async () => {
  const previous = process.env.TZ;
  const pages: BrowserContextOptions[] = [];
  const browser = {
    async newPage(options: BrowserContextOptions) {
      pages.push(options);
      return { async addInitScript() {} };
    },
  } as unknown as Browser;
  try {
    for (const hour of [0, 12, 21]) {
      process.env.TZ = middayZone(hour);
      await newMutedPage(browser, { hasTouch: true });
      expect(pages.at(-1)).toEqual({ hasTouch: true, timezoneId: middayZone(hour) });
    }
    await newMutedPage(browser, { timezoneId: "UTC" });
    expect(pages.at(-1)?.timezoneId).toBe("UTC");
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
