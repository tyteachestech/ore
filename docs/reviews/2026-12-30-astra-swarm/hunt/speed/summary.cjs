const fs=require('fs');
const all={};const which=(file,ok=()=>true)=>fs.readFileSync(__dirname+'/'+file+'.jsonl','utf8').trim().split('\n').map(s=>JSON.parse(s)).filter(ok);
function use(file,ok=()=>true,map=x=>x){
 for(const r of which(file,ok).map(map)){
  const k=[r.phone?'Phone':'Mac',r.name,r.batch?(r.trial?'both':'stage'):r.gate?'gate':r.trial?'trial':'stock'].join(' ');
  (all[k]??=[]).push(r)
 }
}
use('review',x=>!x.trial||(!x.phone&&['confirm','reveal','passage','next','undo','end'].includes(x.name)));
use('warm');use('pointer',x=>x.name!=='key');use('keyboard');use('done');use('nav');use('mac');use('search',x=>x.phone);use('batch',x=>x.name==='paste');
use('notes');use('draw');use('box2');use('read',x=>!(x.name==='highlight'&&!x.phone));use('newmark');use('mobile');
if(fs.existsSync(__dirname+'/outline.jsonl'))use('outline',x=>x.name==='deepScroll',x=>({...x,name:'outline'}));
use('mark');use('edge',x=>!x.phone);use('edgephone');use('typebox');use('typemark');use('typephone');
use('full',x=>x.name==='firstMatches'||x.name==='allMatches');
const med=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
const fmt=a=>med(a)+' ('+Math.min(...a)+'–'+Math.max(...a)+')';
const parts=['# Frame and work measurements','','All rows show five samples. Time is the median and full range in milliseconds. The work columns show medians through the frame. The JSONL files contain each observation, including the request logs. See [the report](report.md) for timing boundaries and the trial for each row.','','| WebKit view | Step | Version | ms (min–max) | ore | React commits | Geometry reads | Resize entries | All five times |','|---|---|---|---:|---:|---:|---:|---:|---|'];
for(const [k,a] of Object.entries(all).sort(([a],[b])=>a.localeCompare(b))){
 if(a.length!==5)throw Error(k+' '+a.length);
 const get=f=>a.map(r=>r[f]),ms=get('ms');
 const fields=['call','commit','reads','resize'].map(f=>med(get(f)));
 parts.push('| '+[...k.split(' '),fmt(ms),...fields,ms.join(', ')].join(' | ')+' |');
 const extra=[];
 for(const f of ['n','visible','readPos','serial','mats','pulls','timers','requests','skips','scans','widths','textCalls','blocks','stopped','heading'])if(a[0][f]!=null)extra.push(f+'='+[...new Set(get(f))].join(','));
 if(a[0].series)extra.push('series='+['reads','commit'].map(f=>med(a.map(x=>x.series[f]))).join('/'));
 if(a[0].radii)extra.push('minR='+a.map(x=>Math.min(...x.radii)).join(','));
 console.log(k,fmt(ms),fields.join('/'),extra.join(' '))
}
for(const side of ['Mac','Phone']){
 const group=k=>all[side+' '+k];
 const eq=(name,values)=>{console.log(side,name,values);if(values.some(v=>!v))process.exitCode=1};
 eq('saved offset',group('savePosition stock').map((x,i)=>x.stopped===group('savePosition trial')[i].stopped));
 eq('ordered paste',group('paste stock').map((x,i)=>JSON.stringify(x.top)===JSON.stringify(group('paste trial')[i].top)));
 if(side==='Phone')eq('stage',group('paste stock').map((x,i)=>JSON.stringify(x.top)===JSON.stringify(group('paste stage')[i].top)));
 for(const v of ['stock','trial']){
  let a=group('article '+v);console.log(side,v,'article tails',a.map(x=>x.tail.filter(c=>side==='Phone'?c==='run':/^(notes|show|opened|ls --ids|backlinks)/.test(c)).length));
 }
}
for (const version of ['stage','both']) {
 for(const [key,what] of [['allMatches','order'],['firstMatches','top']]){
  const a=all['Phone '+key+' stock'],b=all['Phone '+key+' '+version];
  const ok=a.map((row,i)=>JSON.stringify(row[what])===JSON.stringify(b[i][what]));
  console.log('Phone',version,what,ok);
  if(ok.some(v=>!v))process.exitCode=1;
 }
}
function check(k,predicate) {
 const group=all[k];if(!group?.length)throw Error('no samples '+k);
 for(const x of group)if(!predicate(x))throw Error(k+' observation '+x.i+' failed');
}
const commands=(r,name)=>r.log.filter(([n])=>n.split(' ')[0]===name).length;
for(const v of ['stock','trial']){
 const trial=v==='trial';
 for(const side of ['Mac','Phone']){
  const test=(name,fn)=>check(side+' '+name+' '+v,fn),ph=side==='Phone';
  test('pointer',r=>r.trusted&&r.detail===1&&r.changed===1&&Math.min(...r.radii)===3&&(trial?r.ms<150:r.ms>=150));
  test('savePosition',r=>r.blocks===(trial?171:9000));
  test('noteLeave',r=>r.pulls===(ph?10:8)&&r.serial===(trial?0:r.pulls)&&r.mats===r.serial&&(ph||(r.writes===r.i+1&&r.len===48690)));
  test('paste',r=>commands(r,'search')===1&&r.removed.length===+trial&&r.n===(ph?189:20));
 }
 check('Mac filterPaste '+v,r=>r.removed.length===+trial&&r.n===92&&commands(r,'search')===1);
 check('Mac diagramOpen '+v,r=>r.matched===1&&r.textCalls===(trial?16817:66616)&&r.bytes===108773);
 check('Mac confirm '+v,r=>commands(r,'settings')===+(!trial)&&commands(r,'session')===1);
 check('Mac passage '+v,r=>commands(r,'show')===+(!trial));
 check('Mac end '+v,r=>r.proof.some(x=>x[0]==='same'&&x[1].join()==='history')&&r.proof.some(x=>x[0]==='show'&&x[1]===1344)&&(!trial||r.proof.filter(x=>x[0]==='used').length===4));
 check('Phone newSelection '+v,r=>r.words&&r.timers===1);
 check('Phone highlight '+v,r=>r.timers===1);
 check('Phone reducedJump '+v,r=>r.timers===1&&r.transition==='0s');
}
for(const v of ['stage','stock','both']){
 check('Phone firstMatches '+v,r=>r.n===(v==='stock'?189:16)&&r.visible===7&&commands(r,'search')===1);
 check('Phone allMatches '+v,r=>r.n===189&&commands(r,'search')===1);
}
console.log('Checked '+Object.keys(all).length+' rows, '+Object.values(all).flat().length+' observations and ten finding-specific checks.');
parts.push('',...["## Reading the rows","","The page timer starts at activation, before the requested action, or at navigation for launch. The endpoint is the first animation frame matching the result plus the task immediately after it. Times are rounded to whole milliseconds. A zero can mean less than half a millisecond. The JSONL rows include frame counts, the animation-frame timestamp and the largest gap up to the result where available. All ranges include the slowest run.","","The work columns count command starts, React root commits, calls to instrumented DOM geometry APIs and ResizeObserver entries. A commit can contain many component renders. A geometry call can use a cached result. Neither column measures WebKit's internal layout passes. The probes exclude geometry reads inside the frame predicate. Page activity, including incidental polling, counts. An entry called `run` in a phone command log is a start. The name that appears separately is the command being serviced. Work moved ahead of a click falls outside its row.","","`stock` is the supplied app with counters. `trial` changes one or more operations in memory. Compare only the action the experiment targets. `gate` changes the old question's remount alone. `stage` paints 16 result groups first. `both` also skips the paste delay. A trial that lost time, shifted work or failed equivalence is evidence against shipping it as written.","","| Script | Rows and endpoints |","|---|---|","| `review.cjs`, `home.cjs` | `launch` clears local storage. `reopen` keeps saved Today after priming. Both end with a hit-testable Start review. `picker` ends at the first skill. `confirm` ends with an exercise ID and visible question. `reveal` ends on Hard and `passage` on the feedback caption from that same No idea press. `next` uses a click with detail 1. `keyNext` is a DOM click with detail 0. `undo` waits for the original question ID. `end` waits for the end screen after Leave review. |","| `pointer.cjs`, `done.cjs` | `pointer` and `key` start at capture of a trusted click, tap-generated click or keydown and end at a new visible question ID. `done` ends at Home after Done. |","| `nav.cjs` | `skills` is the phone tab. `skill` waits for the Learning editor plus a desk title on Mac. `noteKey` checks inserted text, `home` the Home action, `article` a visible paragraph. The separate `tail` includes commands through settling. |","| `search.cjs`, `full.cjs` | `sources` waits for a row. `filterKey` checks the list narrowed, `palette` checks input focus, `searchKey` the first local hit. `filterPaste` and `paste` check a matching snippet. The separate `firstMatches` and `allMatches` comparison checks the first matching snippet and all 189 mounted text hits on the same press. |","| `note.cjs`, `phone.cjs` | `longKey` checks a visible edit. `noteDrag` ends at the insertion line. `noteEdge10` measures ten edge-scroll steps together. `noteLeave` ends on Home or Skills. `moveUp` checks the new first paragraph. `reducedJump` ends at the usable note field. |","| `reader.cjs`, `mark.cjs`, `edge.cjs` | `highlight` is release to the Mac popup or phone bar. `newSelection` requires the Keep button. `keepTap` starts at pointerdown and ends at the popup field. `edge` requires both the moved handle and the target word in the accessible range. |","| `reader.cjs book` | `scroll` and `deepScroll` check the changed scroll offset at the first frame near the beginning and at 80%. Extra ten-frame series are in the raw logs. `savePosition` times only the synchronous block lookup through the stopped-offset write. Its work columns cover the interval after the first frame through the save. `outline` uses a second patch on top of the reading-place trial. |","| `typing.cjs` | `diagramKey` on Mac and `markKey` on both time the five letters in learn, one keydown through each visible field update. Use `diagram` for the Mac diagram label. |","| `diagrams.cjs`, `drag.cjs` | `diagramOpen` waits for the visible SVG and all 416 elements. `diagramPan` checks the changed viewBox. `dragBox` checks the moving layer's changed transform. |","","Rebuild from the recorded samples with `node codex-out/speed/summary.cjs`. That script specifies which JSONL rows count, rejects incomplete groups and checks both devices' reading offsets and search order. It uses the complete Mac paste series in `mac.jsonl`, the Mac new-highlight series in `newmark.jsonl`, the editor drag series in `box2.jsonl` and the early key listener in `keyboard.jsonl`. The isolated trial for rating motion is `pointer`. The simpler `next` trial changes only the timeout. The phone Review script's trial mode has no settings or passage prefetch, so those duplicate controls are excluded."]);
fs.writeFileSync(__dirname+'/measurements.md',parts.join('\n')+'\n')



