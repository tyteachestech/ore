global.audit = async()=>{
 const lib=process.cwd()+'/codex-out/libs/tutor-keys';
 const lines=(f)=>fs.existsSync(f)?fs.readFileSync(f,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s)):[];
 const reviews=lines(lib+'/reviews/2026-12.tys-mac.jsonl').filter(r=>r.ts>='2026-12-03').map(r=>({ts:r.ts,card:r.card,session:r.session,rating:r.rating,elapsed_ms:r.elapsed_ms,due:r.state_after?.due}));
 const sessions=lines(lib+'/sessions/2026-12.tys-mac.jsonl').filter(r=>r.ts>='2026-12-03');
 const chats=fs.existsSync(lib+'/chats')?fs.readdirSync(lib+'/chats').filter(x=>x.endsWith('.json')).map(f=>{const c=JSON.parse(fs.readFileSync(lib+'/chats/'+f));return {file:f,id:c.id,title:c.title,turns:c.turns?.map(t=>({id:t.id,message:t.message,reply:t.reply?.slice(0,160),error:t.error,stopped:t.stopped,versions:t.versions?.length,stamp:t.stamp}))}}):[];
 const a={day,reviews,sessions,chats};fs.writeFileSync(out+`/day-${day}-audit.json`,JSON.stringify(a,null,2));return a;
};
global.captureMenu = async (name)=>{
const rows=await p.locator('[role="menu"]:visible [role^="menuitem"]').evaluateAll(es=>es.map(e=>({label:(()=>{const c=e.cloneNode(true);c.querySelectorAll('kbd').forEach(k=>k.remove());return (c.querySelector('.menu-label')?.textContent||c.textContent||'').trim()})(),submenu:e.getAttribute('aria-haspopup'),disabled:e.getAttribute('aria-disabled')})));
fs.appendFileSync(out+'/menus.jsonl',JSON.stringify({day,name,rows})+'\n');return rows;
};
global.searchLabels=async(group,labels)=>{
 const results=[];
 for(const label of labels){
  await key('Meta+k');await p.getByRole('dialog',{name:'Command palette'}).waitFor();await type(label);await p.waitForTimeout(350);await p.getByRole('dialog',{name:'Command palette'}).getByText('Searching…',{exact:true}).waitFor({state:'hidden',timeout:6000});
  const text=await p.getByRole('dialog',{name:'Command palette'}).innerText();
  const rows=await p.getByRole('dialog',{name:'Command palette'}).locator('[cmdk-item]').allTextContents();
  results.push({label,rows});
  await key('Escape');await key('Escape');
 }
 fs.appendFileSync(out+'/palette.jsonl',JSON.stringify({day,group,results})+'\n');return results;
};
global.nextDay=async(date)=>{await key('Meta+.');await audit();day++;await p.clock.setSystemTime(new Date(date+'T08:00:00-08:00'));await p.reload();await p.waitForTimeout(1000);return {day,focus:await focus(),text:(await p.locator('body').innerText()).slice(-450)}};
global.tutorText=async()=>p.locator('[aria-label="Tutor"]').innerText();
