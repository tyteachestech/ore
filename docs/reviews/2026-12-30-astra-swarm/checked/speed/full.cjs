const {run,phone,trial}=require('./lab.cjs'),batch=process.argv.includes('batch');
if(!phone)throw Error('use phone');
const route=async p=>{if(phone&&batch) await p.route('**/src/Palette.tsx*',async r=>{
 const res=await r.fetch(),body=await res.text();
 const next=body.replace('const inText =','const [full,setFull]=useState(null); useEffect(()=>{ if(!matches||matches.length<=16)return;const id=requestAnimationFrame(()=>requestAnimationFrame(()=>setFull(matches)));return ()=>cancelAnimationFrame(id)},[matches]); const inText =').replace('inText.flatMap(', '(matches===full?inText:inText.slice(0,16)).flatMap(');
 if(!next.includes("matches===full?inText")||!next.includes("setFull(matches)"))throw Error('no slice');
 await r.fulfill({response:res,body:next})
})};
run(async({fresh,record,wait,settle,dump})=>{
 const setup=async()=>{const {p}=await fresh();await settle(330);
 await p.evaluate(()=>{
  window.readPos=0;const get=Storage.prototype.getItem;
  Storage.prototype.getItem=function(k){if(k.startsWith('ore.pos.'))readPos++;return get.call(this,k)};
  window.btn=rx=>by(mobile?'nav button':'.sidebar .side-main',rx);
  window.insert=(el,str,kind='insertText')=>{el.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,str);el.dispatchEvent(new InputEvent('input',{inputType:kind,data:str,bubbles:true}))};
  window.hit='[cmdk-item][data-value^="text "]';
  const f=window.setTimeout;window.removed=[];
  window.setTimeout=(cb,ms,...a)=>{
   if(trial&&window.pasting&&ms===window.pasting&&String(cb).includes('search')){removed.push(String(cb).slice(0,120));ms=0}
   return f(cb,ms,...a)
  };
 });
 return p};let p;
 for(let i=0;i<(process.argv.includes("one")?1:5);i++){
  if(!phone||!p)p=await setup();
  const rec=row=>record(row,{i,batch});
  rec(await p.evaluate(()=>measure('sources',()=>btn(mobile?/^Sources/:/^All sources/).click(),()=>vis(mobile?'.phone-sources li button':'main .row'))));
  await settle(165);
  rec(await p.evaluate(async()=>{
   readPos=0;window.freeze=false;
   const b=btn(/^Search/)||by('.sidebar button',/^Search/);
   if(!b)throw Error('no search button');
   const r=await measure('palette',()=>b.click(),()=>vis('[cmdk-input]')&&document.activeElement===$('[cmdk-input]'));freeze=false;
   return {...r,readPos}
  }));await settle(125);
  rec(await p.evaluate(()=>measure('searchKey',()=>insert($('[cmdk-input]'),'a'),()=>vis(by('[cmdk-item]',/^AI/),false)||vis('[cmdk-item] mark',false))));
  await wait(100);
  const [partial,complete]=await p.evaluate(async()=>{
   removed=[];pasting=150;
   const total=measure('allMatches',()=>{},()=>all(hit).length===189&&vis(hit,false)&&$(hit).textContent.toLowerCase().includes('durability'));
   const r=await measure('paste',()=>insert($('[cmdk-input]'),'durability','insertFromPaste'),()=>vis(hit,false)&&$(hit).textContent.toLowerCase().includes('durability'));
   pasting=0;const first={...r,name:'firstMatches',removed,n:all(hit).length,visible:all(hit).filter(el=>vis(el,false)).length,top:all(hit).slice(0,16).map(x=>x.dataset.value)};
   const whole=await total;
   return [first,{...whole,n:all(hit).length,order:all(hit).map(x=>x.dataset.value)}]
  });rec(partial);rec(complete);
  await settle(125);
  if(batch)console.log("complete",await p.evaluate(()=>all(hit).length));
  if(!phone)continue;
  await p.evaluate(()=>$('.palette-close').click());
  await settle(155);
  await p.evaluate(()=>btn(mobile?/^Today/:/^Home/).click());
  await settle(150);
 }
},{route})
