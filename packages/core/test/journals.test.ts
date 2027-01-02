import { expect, test } from "bun:test";
import { plosParts } from "../src/ingest/mathml.ts";
import { sectionInstead } from "../src/ingest/check.ts";
import { htmlToDoc } from "../src/ingest/web.ts";

// A paper's page and its file as PLOS makes them (the forgetting curve, pone.0120644), the words written for Ore.
const url = "https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0000001";
const said = "The plants were watered once a week and weighed at the end of every month, and no plant was moved between the beds. ".repeat(6);
const html = `<html><head><title>Watering and growth | PLOS One</title><meta name="citation_title" content="Watering and growth"></head><body><h1 id="artTitle">Watering and growth</h1>
<div id="artText" class="article-text"><div class="section toc-section"><h2>Results</h2><p>${said}</p>
<p>Growth follows <span class="inline-formula"><img src="article/file?type=thumbnail&amp;id=10.1371/journal.pone.0000001.e001" class="inline-graphic"></span> in every bed (Table 1).</p>
<a class="link-target" id="pone-0000001-t001" name="pone-0000001-t001"></a><div class="figure" data-doi="10.1371/journal.pone.0000001.t001"><div class="img-box"><a title="Click for larger image" href="article/figure/image?size=medium&amp;id=10.1371/journal.pone.0000001.t001"><img src="article/figure/image?size=inline&amp;id=10.1371/journal.pone.0000001.t001" alt="thumbnail" class="thumbnail"></a><div class="expand"></div></div><div class="figcaption"><span>Table 1. </span> Height by bed.</div></div>
<p>${said}</p></div></div></body></html>`;
const xml = `<article><p>Growth follows <inline-formula id="pone.0000001.e001"><alternatives><graphic id="e1g"/><mml:math display="inline" id="M1"><mml:mrow><mml:mi>h</mml:mi><mml:mo>=</mml:mo><mml:msup><mml:mi>t</mml:mi><mml:mn>2</mml:mn></mml:msup></mml:mrow></mml:math></alternatives></inline-formula></p>
<table-wrap id="pone.0000001.t001" position="float"><label>Table 1</label><caption><title>Height by bed.</title></caption><alternatives><graphic id="t1g"/><table><thead><tr><th align="left"/><th align="left"><italic>Height (cm)</italic></th></tr></thead><tbody><tr><td>North</td><td>12.5<xref ref-type="table-fn" rid="f1"><sup>†</sup></xref></td></tr><tr><td>South</td><td>19.1</td></tr></tbody></table></alternatives><table-wrap-foot><fn id="f1"><p><sup>†</sup> In shade.</p></fn></table-wrap-foot></table-wrap></article>`;

test("a PLOS paper's tables and formulas, pictures on its page, come in as a table and as math", async () => {
  const { markdown } = await htmlToDoc(plosParts(html, xml), url);
  expect(markdown).toMatch(/Growth follows \$\$h = t\^\{2\}\$\$ in every bed/);
  expect(markdown).toContain("|  | *Height (cm)* |\n| --- | --- |\n| North | 12.5† |\n| South | 19.1 |");
  expect(markdown).toMatch(/† In shade\.[\s\S]*Table 1\. Height by bed\./);
  // A paper whose file has neither (the oldest have pictures alone) keeps what its page shows.
  expect(plosParts(html, "<article/>")).toBe(html);
});

test("an old article's address that answers with its section's list is refused, not saved as the article", () => {
  const url = "https://quarterly.example/roundtable/art-forgetting";
  expect(sectionInstead(url, "Roundtable", "## Hymns of the Republic\n\nWhitman and the war.")).toContain("quarterly.example’s list of Roundtable");
  // A section's own guide, or an article that only shares the section's name, is a page.
  expect(sectionInstead(url, "Roundtable", "The art of forgetting is an old one.")).toBeNull();
  expect(sectionInstead("https://docs.example/guides", "Guides", "Pick one.")).toBeNull();
});

test("Frontiers' references keep the spaces and the volume apart from the pages", async () => {
  const item = `<li class="References__item" id="B1"><div class="References__label"><p>1</p></div><div class="References__content"><p><span class="References__personGroup"><span class="References__name"><span class="References__surname">Yuan</span><span class="References__givenNames">Y.</span></span></span> (<!--[-->2009<!--]-->). <!--[-->Bayesian mediation analysis.<!--]--><i class="References__source"><i>Psychol. Methods</i></i><!--]--><!--[-->14<!--]--><!--[-->301<!--]-->–<!--[-->322<!--]-->.</p></div></li>`;
  const { markdown } = await htmlToDoc(`<html><head><title>Bayes</title></head><body><main class="ArticleDetailsV4__main"><h1>Bayes</h1><p>${said}</p><p>${said}</p><h2>References</h2><ul class="References">${item}</ul></main></body></html>`, "https://www.frontiersin.org/articles/10.3389/fpsyg.2014.1/full");
  expect(markdown).toContain("Yuan Y. (2009). Bayesian mediation analysis. *Psychol. Methods* 14, 301–322.");
});

test("a New Yorker story has the title over it, not the one written for search, and no empty player", async () => {
  const { markdown, title } = await htmlToDoc(`<html><head><title>The Coach in the Operating Room | The New Yorker</title><meta property="og:title" content="The Coach in the Operating Room"></head><body><article><h1 data-testid="ContentHeaderHed">Personal Best</h1><div><figure data-testid="cne-audio-embed-figure"><div><div id="67659f27"></div></div></figure><figure><img src="https://media.newyorker.com/a.jpg" alt="A coach"><figcaption><span class="caption__text">Few can do it alone.</span><span class="caption__credit">Illustration by Lee Marsh</span></figcaption></figure><p>${said}</p><p>${said}</p></div></article></body></html>`, "https://www.newyorker.com/magazine/2011/10/03/personal-best");
  expect(title).toBe("Personal Best");
  expect(markdown).toContain("Few can do it alone. Illustration by Lee Marsh");
  expect(markdown).not.toMatch(/interactive figure|Personal Best/);
});
