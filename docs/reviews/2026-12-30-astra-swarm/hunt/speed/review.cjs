const {run}=require('./lab.cjs');
run(async({fresh,record,phone,trial,wait,settle,dump})=>{
 for(let i=0;i<(process.argv.includes('one')?1:5);i++){
  const {p,launch}=await fresh();const rec=row=>record(row,{i});
  rec(launch);await settle(440);
  await p.evaluate(()=>{
   window.press=el=>{if(!vis(el)||el.disabled)throw Error('cannot press '+el?.outerHTML.slice(0,100));const r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent('click',{detail:1,clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}))};
   if(mobile)return;
   const T=window.__TAURI_INTERNALS__,orig=T.invoke;
   const fetchOne=args=>orig('ore',{args,job:null,stdin:null});
   const ahead=new Map();
   window.early=args=>{const f=fetchOne(args);f.catch(()=>{});ahead.set(args.join(' '),f)};
   window.proof=[];
   T.invoke=async (cmd,o)=>{
    if(cmd!=='ore')return orig(cmd,o);
    const a=o.args,k=a.join(' ');
    if(trial&&ahead.has(k)){const r=ahead.get(k);ahead.delete(k);proof.push(['used',k]);return r}
    if(trial&&window.previewUndo&&a[0]==="card"&&a[1]==="show"&&a[2]===first.id){window.previewUndo=false;proof.push(["preview",first.id]);return first}
    const res=orig(cmd,o);
    if(trial&&k.startsWith('session end ')){early(['dig','--ready']);early(['tries','--now'])}
    const d=await res;
    if(a[0]==='due'&&d?.first)window.first=d.first;
    if(a[0]==='card'&&a[1]==='show'){(window.cards??={})[a[2]]=d;if(d.id===first?.id)proof.push(['same',Object.keys({...first,...d}).filter(k=>JSON.stringify(d[k])!==JSON.stringify(first[k]))])}
    if(a[0]==='show')proof.push(['show',d?.body?.length]);
    return d
   }
  });
  rec(await p.evaluate(()=>measure('picker',()=>press($('.home .home-go')),()=>vis('.review-pick .pick-row'))));
  if(trial&&!phone)await p.evaluate(()=>early(['settings']));
  await settle(650);
  rec(await p.evaluate(()=>measure('confirm',()=>press($('.review-pick .home-go')),()=>id())));
  await settle(400);
  if(!phone)console.log('exercise',await p.evaluate(()=>[window.first?.kind,window.first?.id,id(),window.first?.item,Object.keys(window.cards||{}),commands.slice(-7)]));
  if(trial&&!phone)await p.evaluate(()=>early(['show',window.first?.item||cards[id()].item]));
  await settle(160);
  for(const row of await p.evaluate(()=>{
   window.firstId=id();
   return Promise.all([measure('reveal',()=>{},()=>vis('.review .rate-2')),measure('passage',()=>press(by('.review button',/^No idea/)),()=>vis('.review-passage figcaption',false))])
  }))rec(row);
  await settle(400);
  rec(await p.evaluate(()=>{
    window.seen=[];new MutationObserver(rs=>rs.forEach(r=>[...r.addedNodes].forEach(n=>{if(n.matches?.(".review-card"))seen.push([n.dataset.id,n.querySelectorAll("*").length])}))).observe($(".review-body"),{childList:true});window.changed=0;const fn=window.setTimeout;
    const el=$('.review button.rate-2');
    return measure('next',()=>{
      if(trial)window.setTimeout=(f,t,...a)=>fn(f,t===140?(changed++,100):t,...a);
      press(el);window.setTimeout=fn;
    },()=>id()&&id()!==firstId).then(r=>({...r,changed,seen:[...seen]}))
  }));
  await settle(400);
  if(!phone&&trial)await p.evaluate(()=>window.previewUndo=true);
  rec(await p.evaluate(()=>measure('undo',()=>press($('[aria-label="Undo last rating"]')),()=>id()===firstId)));
  if(!phone&&trial)await p.evaluate(()=>window.__TAURI_INTERNALS__.invoke("ore",{args:["card","show",first.id,"--review"]}));
  await settle(410);
  if(await p.evaluate(()=>!$('.review .rate-2'))){
    await p.evaluate(()=>press(by('.review button',/^No idea/)));await settle(415);
  }
  rec(await p.evaluate(()=>measure('keyNext',()=>$('.review .rate-2').click(),()=>id()&&id()!==firstId)));
  await settle(410);
  rec({...await p.evaluate(()=>measure('end',()=>press($('[aria-label="Leave review"]')),()=>vis('.review-end .quiz-go')||vis('.review-end .end-recall',false))),proof:await p.evaluate(()=>window.proof)});
  await settle(420);
  if(!phone){
   console.log(await p.evaluate(()=>[proof,all('.review button').map(b=>[b.getAttribute('aria-label'),b.textContent.slice(0,24)])]));
   await p.keyboard.press('Meta+z');await settle(400);
   console.log('after undo',await p.evaluate(()=>[id(),firstId,commands.slice(-4)]));
   if(await p.evaluate(()=>id()===firstId)) {await p.evaluate(()=>press($('[aria-label="Leave review"]')));await settle(210)}
  }
 }
})
