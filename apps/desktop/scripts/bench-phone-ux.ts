// The production phone build in WebKit. File commands go to a real disposable folder through the
// same shell as the stress test. It is a screen timing, not a measurement of an iPhone's storage.
import { $ } from "bun";
import { join } from "node:path";
import { devices, webkit, type Locator } from "playwright";
import { newMutedPage } from "../e2e/test-page";
import { phoneShell, serveShell } from "./mock/phone-shell";
import type { Round } from "./bench-ux";

type Sample = { url: string; publication: string; post: string; title: string; visibility: string };

export async function timePhone(dir: string, root: string, sample: Sample, rounds: number) {
  const results: Round[] = [];
  const out = join(dir, "dist-phone");
  await $`bunx vite build --outDir ${out}`.cwd(join(import.meta.dir, ".."))
    .env({ ...process.env, ORE_PHONE: "1", ORE_PHONE_LIBRARY: "" }).quiet();
  const browser = await webkit.launch();
  const shell = serveShell(() => root);
  const site = Bun.serve({
    port: 0, hostname: "127.0.0.1",
    fetch(request) {
      const file = new URL(request.url).pathname;
      return new Response(Bun.file(out + (file === "/" ? "/index.html" : file)));
    },
  });
  try {
    const page = await newMutedPage(browser, { ...devices["iPhone 14"], viewport: { width: 390, height: 844 }, colorScheme: "dark" });
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    // Preserve the phone's IndexedDB between launches. Only the first visit can reach the fixture feed.
    // Measure from the captured click through a frame with a visible hit target, excluding driver latency.
    await page.addInitScript(`(() => {
      ${phoneShell(shell.port!)}
      ${sample.visibility}
      localStorage.removeItem("ore-phone-place");
      const invoke = window.__TAURI_INTERNALS__.invoke;
      window.__TAURI_INTERNALS__.invoke = async (cmd, args, options) => {
        if (cmd !== "http_fetch") return invoke(cmd, args, options);
        if (sessionStorage.offline || args.url !== ${JSON.stringify(sample.url)}) throw new Error("Offline");
        const encode = (s) => new TextEncoder().encode(s);
        const header = encode(JSON.stringify({ status: 200, url: args.url, headers: [["Content-Type","application/rss+xml"]] }));
        const body = encode(${JSON.stringify(sample.publication)});
        const reply = new Uint8Array(4 + header.length + body.length);
        new DataView(reply.buffer).setUint32(0, header.length);
        reply.set(header, 4);
        reply.set(body, 4 + header.length);
        return reply.buffer;
      };
      const question = () => shown(".review-q")?.closest(".review-card")?.dataset.id;
      function measure(start, ready) {
        return new Promise((resolve) => {
          const frame = () => {
            if (document.hidden || performance.now() - start > 15000) return resolve(0);
            if (!ready()) return requestAnimationFrame(frame);
            setTimeout(() => resolve(Math.round(performance.now() - start)), 0);
          };
          requestAnimationFrame(frame);
        });
      }
      window.launchTime = measure(0, () => shown(".home .home-go"));
      window.arm = (key) => {
        window.tapTime = null;
        const id = question();
        const checks = {
          skill: () => shown(".phone-skill .phone-sources li button") && seen(".phone-skill .question-quote"),
          feed: () => shown(".phone-feed li", /${sample.post}/),
          article: () => shown(".phone-reader .doc p")?.textContent.includes("In lesson 1,"),
          feedback: () => shown(".review-pick .pick-row"),
          start: question,
          next: () => question() && question() !== id,
        };
        document.addEventListener("click", () => {
          window.tapTime = measure(performance.now(), checks[key]);
        }, { once: true, capture: true });
      };
    })()`);
    const tab = (name: string) => page.getByRole("navigation", { name: "Library" }).getByRole("button", { name, exact: true });
    async function time(key: Exclude<keyof Round, "launch">, target: Locator) {
      await page.evaluate(`window.arm("${key}")`);
      await target.tap();
      const ms = await page.evaluate<number>("window.tapTime");
      if (!(ms > 0)) throw new Error(`No visible phone result for ${key}`);
      return ms;
    }
    await page.goto(site.url.href);
    const first = await page.evaluate<number>("window.launchTime");
    console.log("First phone launch, ms", first);
    await tab("Feed").tap();
    await page.locator(".phone-feed li").filter({ hasText: sample.post }).first().waitFor();
    await page.evaluate(() => { sessionStorage.offline = "yes"; });
    for (let i = 0; i < rounds; i++) {
      await page.reload();
      const launch = await page.evaluate<number>("window.launchTime");
      await tab("Skills").tap();
      const skill = await time("skill", page.locator(".phone-skills button").filter({ hasText: "Learning" }).first());
      await page.locator(".phone-full .phone-back").first().tap();
      await page.locator(".phone-skill").waitFor({ state: "detached" });
      const feed = await time("feed", tab("Feed"));
      await tab("Sources").tap();
      const source = page.locator(".phone-sources button").filter({ hasText: sample.title }).first();
      const article = await time("article", source);
      await page.locator(".phone-reader .phone-back").first().tap();
      await page.locator(".phone-reader").waitFor({ state: "detached" });
      await tab("Today").tap();
      const feedback = await time("feedback", page.locator(".home .home-go"));
      const start = await time("start", page.locator(".review-pick .home-go"));
      await page.getByRole("button", { name: /^No idea/ }).tap();
      const next = await time("next", page.locator(".review button.rate-2"));
      if (errors.length) throw errors[0];
      results.push({ launch, skill, feed, article, feedback, start, next });
      console.log(`Offline round ${i + 1}: ${JSON.stringify(results.at(-1))}`);
    }
    return { firstLaunch: first, results };
  } finally {
    await browser.close();
    site.stop(true);
    shell.stop(true);
  }
}
