// Run after all fresh pairs, with no browser. Validate the comparison, including rows that missed a timing target.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const lines = [
  '# Recheck samples at 9898cc360',
  '',
  'Durations are in milliseconds. Each line gives the five samples in run order, their median and their range. The file holds the per-event command log and rendering counters. The 0 ms book values are rounded. Slide removal is timed by a DOM observer. It precedes the first frame with the next question.',
  '',
  '| File | Step | Samples | Median | Range |',
  '|---|---|---|---:|---:|'
];
const log = (k) => fs.readFileSync(__dirname+'/'+k+'.jsonl','utf8').trim().split('\n').map(v=>JSON.parse(v));
const all = {};
function group(k, name, key='ms') {
  const rows=log(k).filter(r=>r.name===name);
  assert.equal(rows.length,5,k+' '+name);
  assert.deepEqual(rows.map(x=>x.i),[0,1,2,3,4]);
  const values=rows.map(r=>r[key]);
  assert(values.every(Number.isFinite),k);
  const sorted=[...values].sort((a,b)=>a-b);
  const median=sorted[2];
  lines.push('| ['+k+']('+k+'.jsonl) | '+(key==='ms'? name : name+' '+key)+' | '+values.join(', ')+' | '+median+' | '+sorted[0]+'–'+sorted[4]+' |');
  (all[name+' '+key]??={})[k]=median;
  return rows;
}
let firstPhone,firstMac,whole,caption,exercise;
function query(r,k){
  assert.equal(r.removed.length,+k.endsWith('t'),k);
  const starts=r.log.filter(l=>/^search( |$)/.test(l[0]));
  assert.equal(starts.length,1,k);
  assert.ok(!starts[0][3]);
  if(r.name==='filterPaste'){assert.equal(r.n,92);return;}
  if(r.phone)assert.deepEqual(r.top,firstPhone??=r.top,k);
  else assert.deepEqual(r.top,firstMac??=r.top,k);
}
for (const kind of ['pm','pi','sd','re','se','mk','cj','sm','si','fu','bm','bi','nm','ni','dg']) {
 const flags=kind==='si'?['b','t','a']:kind==='fu'?['b','a','t']:['b','t'];
 for(const i of [1,2]){
  const before=kind+i+'b';
  for(const flag of flags){
   const k=kind+i+flag;
   if (kind==='pm'||kind==='pi'){
    for(const r of group(k,'pointer')){
     assert(r.trusted && r.detail===1 && r.changed===1 && r.radii.includes(3),k);
     assert(r.log.some(x=>/^review( |$)/.test(x[0])),k);
    }
   }else if(kind==='sd'){
    group(k,'slide');
    for(const r of group(k,'slide','detached'))assert.equal(r.changed,1,k);
   }else if(kind==='re'){
    for(const r of group(k,'confirm')){
     const settings=r.log.find(l=>l[0]==='settings'),start=r.log.find(l=>l[0]==='session start');
     assert(start&&start[2]!==null,k);
     if(flag==='b')assert(settings&&settings[2]!=null&&settings[2]<=start[1],k);
     else assert(!settings,k);
    }
    group(k,'reveal');
    for(const r of group(k,'passage'))assert.equal(r.log.filter(x=>x[0].startsWith('show ')).length,+(flag==='b'));
    for(const r of log(k).filter(v=>v.name==='verified')){
      assert(r.caption.includes('Open in source'));
      assert.equal(r.caption,caption??=r.caption);
      assert.equal(r.exercise,exercise??=r.exercise);
      assert.equal(r.before.length,2);
      assert(r.before.every(x=>x.e!=null&&!x.err));
      if(flag==='t')assert.deepEqual(r.proof.map(x=>x[0]),['used','used']);
    }
   }else if(kind==='se'||kind==='mk'||kind==='cj'){
    const name=({se:'highlight',mk:'newSelection',cj:'reducedJump'})[kind];
    for(const r of group(k,name)){
     assert.equal(r.timers,1);
     if(kind==='cj')assert.equal(r.transition,'0s');
     if(kind==='mk')assert.equal(r.words,['simplest','often','enough','complexity','earned'][r.i]);
    }
    if(kind==='mk')for(const r of group(k,'keepTap'))assert.equal(r.log.filter(l=>l[0]==='highlight').length,1);
   }else if(kind==='bm'||kind==='bi'){
    group(k,'scroll');
    const offsets=group(k,'savePosition').map(r=>r.stopped);
    assert.deepEqual(offsets,log(before).filter(r=>r.name==='savePosition').map(r=>r.stopped));
   }else if(kind==='nm'||kind==='ni'){
    for(const r of group(k,'noteLeave')){
     assert(r.N===800&&r.pulls>0,k);
     assert.equal(r.serial,r.mats);assert.equal(r.serial,flag==='b'?r.pulls:0);
     if(!r.phone)assert(r.writes===1&&r.len===48690,k);
    }
   }else if(kind==='dg'){
    for(const r of group(k,'diagramOpen'))assert(r.matched===1&&r.bytes>0&&r.textCalls===(flag==='b'?66616:16817));
   }else if(kind==='sm'||kind==='si'){
    if(kind==='sm')for(const r of group(k,'filterPaste'))query(r,k);
    for(const r of group(k,'paste'))query(r,k);
   }else if(kind==='fu'){
    for(const r of group(k,'firstMatches'))query(r,k);
    for(const r of group(k,'allMatches')){
     assert.equal(r.n,189);
     assert.deepEqual(r.order,whole??=r.order,k);
    }
   }
  }
 }
}
lines.push('','## Additional controls','','These observations are separate from the five-sample timings. Short-note rows are ordered as current → trial by round.','','| Control | Observations |','|---|---|');
const show=(k,fn)=>{const rows=log(k).filter(r=>r.name!=='longKey'&&r.name!=='sources'&&r.name!=='palette'&&r.name!=='searchKey');lines.push('| ['+k+']('+k+'.jsonl) | '+rows.map(fn).join(', ')+' |')};
for(const k of ['key1','click1','key2','click2'])show(k,r=>r.ms+' ms (detail '+r.detail+')');
for(const k of ['end1','end2'])show(k,r=>'End at '+r.n+' rows selected '+r.early+' of '+r.total+', next End '+r.final);
for(const k of ['mv1','mv2'])show(k,r=>r.sel+' in '+r.ms+' ms');
for(const k of ['j1','j2'])show(k,r=>'jump '+r.ms+' ms');
for(const kind of ['tm','ti'])for(const i of [1,2])for(const flag of ['b','t'])show(kind+i+flag,r=>r.ms+' ms ('+r.serial+' conversions, '+r.pulls+' pulls)');
fs.writeFileSync(__dirname+'/measurements.md',lines.join('\n')+'\n');
console.log(all);
