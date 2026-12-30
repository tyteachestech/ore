const {webkit} = require('playwright'), fs = require('node:fs'), {PNG} = require('pngjs');
const file = name => __dirname+'/'+name;
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
const phone = process.argv[2]==='phone', theme=process.argv[3]||'light';
async function run(fn){
 const timer = setTimeout(()=>process.exit(124),57000);
 let browser, context;
 try{
 browser = await webkit.connect('ws://[::1]:1760/',{timeout:4500});
 context=await browser.newContext({...(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:800}}),deviceScaleFactor:2,colorScheme:theme});
 if(phone) await context.addInitScript(()=>{window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => '/library-file' + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error('no Tauri here')) }});
 else{
 await context.addInitScript(()=>{window.__ORE_BRIDGE=1768});
 await context.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
 }
 async function open(init) {
 const page=await context.newPage(); page.setDefaultTimeout(3400);
 page.on('pageerror',err=>console.log('pageerror',err.message.slice(0,150)));
 if(init)await page.addInitScript(init);
 await page.goto('http://localhost:'+(phone?1769:1767)+'/',{waitUntil:'domcontentloaded',timeout:12000});
 await page.locator(phone?'.phone-tabs':'.sidebar').first().waitFor({timeout:8500});
 await page.evaluate(()=>document.fonts.ready.then(()=>{})); await sleep(430); return page;
 }
 await fn(open,context);
 }catch(err){console.error(err);process.exitCode=1}finally{await context?.close();await browser?.close();clearTimeout(timer)}
}
const centre=async l=>{const {x,y,width,height}=await l.boundingBox();return [x+width/2,y+height/2]};
module.exports={phone,theme,file,run,fs,sleep,PNG,centre}
