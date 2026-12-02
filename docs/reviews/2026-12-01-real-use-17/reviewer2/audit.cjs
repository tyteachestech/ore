const fs=require('fs'),path=require('path'),crypto=require('crypto');
const yaml=require('../../packages/core/node_modules/yaml');const {fsrs,generatorParameters,createEmptyCard}=require('../../packages/core/node_modules/ts-fsrs');
const ROOT=process.cwd(),OUT=ROOT+'/codex-out/reviewer2';
function audit(phone=false){
const lib=ROOT+'/codex-out/libs/reviewer2'+(phone?'-phone':'');
const skills=yaml.parse(fs.readFileSync(lib+'/skills.yaml','utf8')).skills;
const cards=new Map(fs.readdirSync(lib+'/cards').filter(x=>x.endsWith('.md')).map(x=>{const c=yaml.parse(fs.readFileSync(lib+'/cards/'+x,'utf8').split(/^---\s*$/m)[1]);return [c.id,c];}));
const files=new Map(fs.readdirSync(lib+'/reviews').filter(x=>x.endsWith('.jsonl')).map(x=>['reviews/'+x,fs.readFileSync(lib+'/reviews/'+x,'utf8')]));
if(phone){for(const x of JSON.parse(fs.readFileSync(OUT+'/phone-overlay.json','utf8'))){if(x.key.includes('/reviews/'))files.set(x.key.slice(x.key.indexOf('reviews/')),typeof x.value==='string'?x.value:x.value.text);}}
const all=[...new Set([...files.values()].flatMap(s=>s.trim().split('\n').filter(Boolean)))].map(JSON.parse).sort((a,b)=>a.ts.localeCompare(b.ts));
const engines=new Map(),states=new Map(),active=new Map(),errs=[],rows=[];let checks=0;
function retention(c){return {P1:.92,P2:.88,P3:.8}[c.skills.map(id=>skills.find(s=>s.id===id)?.priority).filter(Boolean).sort()[0]||'P2'];}
function calc(c,at,before,r){const ret=retention(c);if(!engines.has(ret))engines.set(ret,fsrs(generatorParameters({request_retention:ret,enable_fuzz:false,learning_steps:[],relearning_steps:[]})));const state=before?{...before,due:new Date(before.due),last_review:before.last_review?new Date(before.last_review):undefined}:createEmptyCard(at);return engines.get(ret).next(state,at,r).card;}
for(const r of all){const c=cards.get(r.card);if(!c)continue;if(r.undo){for(const [key,v]of active){if(v.card===r.card&&v.ts===r.undo)active.delete(key);}continue;}if(!r.rating)continue;
if(r.ts>='2026-12-01T16:00:00.000Z'){checks++;const s=calc(c,new Date(r.ts),r.state_before,r.rating);for(const k of ['due','stability','difficulty','elapsed_days','scheduled_days','reps','lapses','state','learning_steps']){const v=s[k] instanceof Date?s[k].toISOString():s[k];if(v!==r.state_after[k])errs.push({card:r.card,ts:r.ts,k,expected:v,actual:r.state_after[k]});}}
active.set(r.card+'|'+r.ts,r);
}
const daily={};for(const r of active.values()){if(r.ts<'2026-12-01T16:00:00.000Z')continue;const d=new Date(r.ts).toLocaleDateString('en-CA',{timeZone:'America/Los_Angeles'});const v=daily[d]??={ratings:0,ms:0,new:0,skills:{}};v.ratings++;v.ms+=Math.min(r.elapsed_ms||0,180000);v.new+=+!!r.finishing;for(const skill of cards.get(r.card).skills)v.skills[skill]=(v.skills[skill]||0)+1;rows.push({card:r.card,ts:r.ts,rating:r.rating,elapsed:r.elapsed_ms,due:r.state_after.due,session:r.session,retried:r.retried,ai:r.ai});}
// Independent full-history replay for every exercised card, with undone lines excluded.
let fullChecks=0;for(const id of new Set(rows.map(r=>r.card))){let s;const c=cards.get(id);for(const r of active.values()){if(r.card!==id)continue;s=calc(c,new Date(r.ts),s,r.rating);}const last=[...active.values()].filter(r=>r.card===id).at(-1);fullChecks++;if(s.due.toISOString()!==last.state_after.due)errs.push({card:id,fullReplayDue:s.due.toISOString(),saved:last.state_after.due});}
const result={checks,fullChecks,errors:errs,daily,ratings:rows};fs.writeFileSync(OUT+'/'+(phone?'phone-':'')+'audit.json',JSON.stringify(result,null,2));console.log(JSON.stringify({checks,fullChecks,errors:errs,daily}));return result;
}
audit(process.argv.includes('--phone'));
