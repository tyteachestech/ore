const {webkit}=require('playwright')
module.exports = async function run(test){
  const browser=await webkit.connect("ws://[::1]:2360/");
  let ctx
  try {
    ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:process.env.THEME||"light"})
    const page=await ctx.newPage()
    page.setDefaultTimeout(4500)
    await page.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }')
    await page.goto("http://localhost:2363/")
    await page.locator(".phone-tabs").waitFor()
    const place=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("ore-phone-place")||"{}"))
    const tap = async (l) => { await l.tap(); await page.waitForTimeout(425) }
    await test(page,tap,place)
  } finally {
    if (ctx) await ctx.close()
    await browser.close()
  }
}
