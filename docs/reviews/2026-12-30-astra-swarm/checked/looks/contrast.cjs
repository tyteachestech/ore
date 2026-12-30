const {run,log,rects,pause,trial,size,shot}=require('./kit.cjs');
function contrast(){
 const choice=document.querySelector('.pick-row[aria-checked=false] .pick-box');
 const a=choice;
 const ctx=document.createElement('canvas').getContext('2d');
 const pixel=v=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=v;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data)};
 const c=pixel(choice?getComputedStyle(a).borderTopColor:getComputedStyle(a).color);
 let bg=[0,0,0,0],e=a;
 while(e&&bg[3]===0){bg=pixel(getComputedStyle(e).backgroundColor);e=e.parentElement}
 function lum(col){return col.slice(0,3).map(x=>x/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((r,x,i)=>r+x*[.2126,.7152,.0722][i],0)}
 let l=lum(c),d=lum(bg);
 return [c,bg,(Math.max(l,d)+0.05)/(Math.min(l,d)+0.05),a.innerText]
}
const phone=process.argv[2]==='phone';
run(phone,async p=>{
 await p.locator('.home-go').waitFor();await pause(p);
 await p.locator('.home-acts .bare').click();await p.locator('.pick-all').click();await p.mouse.move(3,3);await pause(p);
 const b=await p.locator('.pick-row[aria-checked=false]').first().boundingBox();
 await trial(p,phone?'tickphone':'tickmac','.pick-row[aria-checked=false] .pick-box{border-color:var(--faint)}',{x:Math.max(0,Math.floor(b.x-5)),y:Math.floor(b.y-9),width:Math.min(300,b.width),height:139},contrast);
 if(phone)return;
 await p.keyboard.press('Escape'); await pause(p);await p.keyboard.press('Meta+Comma');const input=p.locator('.settings-search input');const query=async()=>{await input.fill('short');await input.fill('shortcut');await pause(p,240);await input.press('ArrowUp');await pause(p)};
 await query();log('wide',await p.evaluate(rects,'.settings-side,.settings-search,.settings-results,.settings-result[aria-selected=true]'));
 await size(p,720,480,null);const sheet=await p.locator('.settings-sheet').boundingBox();
 await trial(p,'focus','.settings-side.searching{overflow:hidden}.settings-side.searching .settings-results{overflow-y:auto;max-height:calc(100% - 78px)} @media(max-width:779px){.settings-side.searching .settings-results{max-height:calc(50vh - 56px)}}',{x:sheet.x,y:sheet.y,width:sheet.width,height:250},()=>[document.activeElement===document.querySelector('.settings-search input'),...[...document.querySelectorAll('.settings-side,.settings-search,.settings-results,.settings-result[aria-selected=true]')].map(e=>[e.className,e.getBoundingClientRect().top,e.scrollTop])],async()=>{await input.fill('');await pause(p,120);await query()})
})
