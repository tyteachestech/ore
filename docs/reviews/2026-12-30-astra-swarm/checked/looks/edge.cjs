const {run,log,shot,trial,tab,pause,size,theme,rects}=require('./kit.cjs');
const mode=process.argv[2];
const wire=async p=>{
 if(mode==='empty')await p.route('**/library.json',async route=>{const j=await (await route.fetch()).json();await route.fulfill({json:{'skills.yaml':j['skills.yaml']}})});
};
run(true,async p=>{
 await pause(p,900);await size(p,375,667,true);
 if(mode==='empty'){
  const read=()=>{const e=document.querySelector('.empty-start .home-go'),b=e.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(e);const r=range.getBoundingClientRect();return [e.innerText,b.height,r.height,r.y-b.y,b.bottom-r.bottom,getComputedStyle(e).fontSize]};
  for(let name of ['Today','Sources']){
   if(name==='Sources')await tab(p,name);
   const b=await p.locator('.empty-start .home-go').boundingBox();await trial(p,'first'+name,'.phone .empty-start .pill-btn.home-go{min-height:52px;height:auto;line-height:1.25;padding-block:8px}',{x:0,y:Math.floor(b.y-100),width:375,height:223},read);
  }return
 }
},{wire})
