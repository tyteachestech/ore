setTimeout(()=>{console.error('deadline');process.exit(3)},56000).unref();
// Run on the supplied WebKit connection, from the project root.
// Read both examples from the phone test library. No files are written to it.
const { webkit } = require("playwright");
const fs = require("node:fs");
const proofs = [];
const dir = (__dirname + (process.env.RUN==="2"?"/2":"/1")) + "/long-";
const twoQuotes = [
  ["一周后，测验组比重读组多记住多少？", ["五分钟后重读组略好；一周后测验组多记住约50%。", "这种优势只在延迟之后才出现，所以学生很少自己注意到。"]],
  ["忘却曲線を提唱したのは誰ですか？", ["エビングハウスの忘却曲線は、学習した内容が時間とともにどのように失われるかを示します。", "復習するたびに曲線はゆるやかになり、次の復習までの間隔を長くできます。"]],
];
function addQuotes(lib) {
  for (const [question, passages] of twoQuotes) {
    const card = Object.keys(lib).find(k => k.startsWith("cards/") && lib[k]?.includes(question));
    const doc = Object.keys(lib).find(k => k.endsWith("/doc.md") && lib[k]?.includes(passages[0]));
    if (!doc || !card) throw Error("Expected the intl library for " + question);
    const body = lib[doc].replace(/^---\n[\s\S]*?\n---\n+/, "");
    const quote = passages.map(exact => {
      const start = body.indexOf(exact), end = start + exact.length;
      if (start < 0) throw Error("Missing exact quote " + exact);
      return { exact, start, end, prefix: body.slice(Math.max(0, start - 15), start), suffix: body.slice(end, end + 15) };
    });
    lib[card] = lib[card].replace(/^---\n/, "---\nevidence: " + JSON.stringify(quote) + "\n");
  }
  return lib;
}
const quotesCSS = ".phone .review-quotes button{width:44px;height:44px} .phone .review-quotes+figcaption{margin-top:14px}";
const momentCSS = ".phone .review-head:has(.moment-more[aria-expanded=true]){height:auto;min-height:52px} .phone .review-moment:has(.moment-more[aria-expanded=true]){height:auto;min-height:44px;padding-block:5px;border-radius:18px}";
async function record(page, theme, kind, trial, clip, measure) {
  for (const phase of ["before", "after"]) {
    if (phase === "after") await page.addStyleTag({content:trial});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    const reading = await page.evaluate(measure);
    const name = [theme,kind,phase].join("-");
    proofs.push({name,reading});
    console.log(name,reading);
    await page.screenshot({path:dir+name+".png",clip});
  }
}
async function check(page,theme) {
  page.setDefaultTimeout(4500);await page.setViewportSize({width:375,height:667});
  await page.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
  await page.route("**/library.json", async route => {
    const response = await route.fetch({timeout:5000});
    await route.fulfill({json: addQuotes(await response.json())});
  });
  await page.goto("http://localhost:2366/", {waitUntil:"domcontentloaded",timeout:7000});
  const button = (name) => page.getByRole("button",{name,exact:true}).first();
  await button("Choose skills").waitFor({timeout:8000});
  await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
  await page.waitForTimeout(550);await button("Choose skills").tap();
  await page.locator(".pick-all").filter({hasText:"Deselect all"}).tap();
  await page.locator(".pick-row").filter({hasText:"日本語の学習と記憶術"}).tap();
  await page.locator(".review-pick .home-go").tap();
  await page.locator(".checkin, .review-q").first().waitFor();
  if (await page.locator(".checkin").count()) await button("Not yet").tap();
  await button("No idea").tap();
  const pane = page.locator(".review-passage");
  await pane.locator(".review-quotes").waitFor();
  await pane.evaluate(e => e.scrollIntoView({block:"center"}));
  await page.waitForTimeout(350);
  const rect = await pane.boundingBox();
  await record(page,theme,"quotes",quotesCSS,{x:0,y:Math.max(0,Math.floor(rect.y-16)),width:375,height:Math.ceil(rect.height+80)}, () => {
    const b = document.querySelector(".review-quotes button:enabled"), r = b.getBoundingClientRect();
    const hit = (dx,dy) => b.contains(document.elementFromPoint(r.x+r.width/2+dx,r.y+r.height/2+dy));
    return {question:document.querySelector(".review-q").innerText,w:r.width,h:r.height,theme:document.documentElement.dataset.theme,hits:[hit(0,0),hit(20,0),hit(-20,0),hit(0,20),hit(0,-20)]};
  });
  const arrow=page.locator(".review-quotes button:enabled").first();
  await arrow.tap();await page.waitForTimeout(280);
  console.log("Next",await pane.locator("blockquote").innerText());
  console.log('Previous hits',await arrow.evaluate(b=>{let r=b.getBoundingClientRect();return [[0,0],[20,0],[-20,0],[0,20],[0,-20]].map(([x,y])=>b.contains(document.elementFromPoint(r.x+r.width/2+x,r.y+r.height/2+y)))}));
  await arrow.tap();await page.waitForTimeout(280);
  console.log("Back",await pane.locator("blockquote").innerText());
  await page.evaluate(()=>document.documentElement.style.setProperty("--type",String(28/17)));
  await page.locator(".review-quotes button:enabled").first().tap(); await page.waitForTimeout(220);console.log(await page.locator(".review-quotes blockquote").innerText());await button("Good").tap();
  await page.locator(".moment-more").tap();
  await page.locator(".moment-more[aria-expanded=true]").waitFor();
  const pos=()=>[...document.querySelectorAll('.review-head button,.review-head,.review-moment,.moment-why,.review-q')].map(e=>{let r=e.getBoundingClientRect();return [e.ariaLabel||e.className,r.x,r.y,r.width,r.height,e.scrollWidth]});
  console.log('orig controls',await page.evaluate(pos));
  await page.evaluate(()=>document.querySelector('.moment-why').textContent='Strong for about 11 months');
  await page.addStyleTag({content:momentCSS});
  console.log('trial controls',await page.evaluate(pos));
  await record(page,theme,"moment",'.phone .review-head:has(.moment-more[aria-expanded=true]){align-items:flex-start}.phone .review-head .moment-why{overflow-wrap:anywhere}' ,{x:0,y:0,width:375,height:215}, () => {
    const text = document.querySelector(".moment-why"), pill = document.querySelector(".review-moment"), line = document.createRange();
    line.selectNodeContents(text);
    const a = line.getBoundingClientRect(), b = pill.getBoundingClientRect();
    return {words:text.textContent,w:text.clientWidth,scroll:text.scrollWidth,textY:[a.top,a.bottom],pillY:[b.top,b.bottom],controls:[...document.querySelectorAll(".review-head button")].map(e=>[e.ariaLabel,e.getBoundingClientRect().y]),font:getComputedStyle(text).fontSize,theme:document.documentElement.dataset.theme};
  });
}
async function main(){
  const browser=await webkit.connect("ws://[::1]:2360/",{timeout:4000});
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2,reducedMotion:"reduce"});
    try {
      for(const theme of [process.argv[2]||"light"]) {
        const page=await context.newPage();
        try{ await check(page,theme); }
        finally { await page.close(); }
      }
    } finally { await context.close(); }
  } finally { await browser.close(); fs.writeFileSync(dir+(process.argv[2]||"light")+"-metrics.json",JSON.stringify(proofs,null,2)+"\n"); }
}
module.exports={check,addQuotes,quotesCSS,momentCSS};
if (require.main===module) main().catch(e=>{ console.error(e); process.exitCode=1; });
