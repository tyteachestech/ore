import { youtubeId } from "./youtube.ts";

/** Open edX ships each tab as escaped HTML. Read the same tabs in order without running the course scripts. */
export function courseSequence(document: Document, url: string): { video?: string } | undefined {
  const tabs = document.querySelectorAll('[data-block-type="sequential"] .seq_contents');
  if (!tabs.length) return;
  const ids = new Set<string>();
  const article = document.createElement("article");
  for (const tab of tabs) {
    const section = document.createElement("section");
    section.innerHTML = tab.querySelector('[data-block-type="vertical"]') ? tab.innerHTML : tab.textContent ?? "";
    if (!section.querySelector('[data-block-type="vertical"]')) throw new Error("This course tab couldn’t be read. Open the lesson and add it from your browser.");
    section.querySelectorAll("script, style, noscript").forEach((n) => n.remove());
    for (const block of section.querySelectorAll('[data-block-type="video"]')) {
      const raw = block.querySelector("[data-metadata]")?.getAttribute("data-metadata");
      let streams: unknown;
      try { streams = JSON.parse(raw ?? "{}")?.streams; } catch { /* try the visible player */ }
      const stream = typeof streams === "string" && streams.match(/(?:^|,)\s*1(?:\.0+)?:([\w-]{11})(?:,|$)/)?.[1];
      const id = stream || youtubeId(block.querySelector("iframe")?.getAttribute("src") ?? "");
      if (!id) throw new Error("This lesson video couldn’t be identified. Open the lesson and add the video from its own link.");
      ids.add(id);
      const frame = document.createElement("iframe");
      frame.setAttribute("title", block.querySelector("h3")?.textContent?.trim() || "Video");
      frame.setAttribute("src", `https://www.youtube.com/embed/${id}`);
      block.replaceWith(frame);
    }
    // A quiz or other exercise can only run on the site. Keep its place without copying learner parameters.
    for (const frame of section.querySelectorAll("iframe")) {
      const src = URL.parse(frame.getAttribute("src") ?? "", url);
      if (src && youtubeId(src)) continue;
      const link = document.createElement("a");
      link.setAttribute("href", src?.protocol === "https:" && !src.search && !src.hash && !src.username && !src.password ? src.href : url);
      link.textContent = frame.getAttribute("title") || "Course activity";
      const p = document.createElement("p");
      p.append(link);
      frame.replaceWith(p);
    }
    article.append(section);
  }
  const title = document.querySelector(".breadcrumbs .nav-item-section")?.textContent?.trim() || document.title;
  document.title = title;
  document.head.querySelectorAll("script, meta[property='og:title']").forEach((n) => n.remove());
  document.body.replaceChildren(article);
  return ids.size === 1 ? { video: `https://www.youtube.com/watch?v=${[...ids][0]}` } : {};
}
