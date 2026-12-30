// Run with bun at repo root. Count comparisons in the real phone scroll callback, not elapsed time.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { strict as assert } from 'node:assert';
import { noteParts } from '../../../packages/core/src/note-parts';
import { headingsOf } from '../../../apps/desktop/src/skill/Margin';
const file='apps/desktop/src/SkillPage.tsx';
const ts = new Bun.Transpiler({loader:'ts'});
const count = (code:string, n:number) => {
 const a=code.indexOf('const spy = ');
 const b=code.indexOf('  useEffect(',a);
 assert.ok(a>=0 && b>a);
 const spy=new Function('noteParts_', 'headingsOf','setPart',ts.transformSync('const pinned={current:0};\n'+code.slice(a,b)+'\nreturn spy;'));
 const parts = noteParts(Array.from({length:n},(_,i)=>'## Topic '+i+'\n\nLine '+i+'\n').join('\n'));
 let callbacks=0, boxes=0, active=-1;
 parts.findIndex=function(fn,thisArg) {
   return Array.prototype.findIndex.call(this,(p,i,ps)=>{callbacks++;return fn.call(thisArg,p,i,ps)});
 };
 const nodes = parts.map(({heading},i)=>({textContent:heading,tagName:'H2',closest:()=>null,getBoundingClientRect:()=>{boxes++;return {top:(i-n/2)*120+60}}}));
 spy(parts, headingsOf, (n:number)=>active=n)({querySelectorAll:()=>nodes,clientHeight:844,scrollTop:n/2*120,scrollHeight:n*120});
 assert.equal(active,n/2);
 assert.equal(boxes,n);
 return {n,boxes,callbacks};
};
const base=execFileSync('git',['show','4e4f32f9b:'+file],{encoding:'utf8'});
const rows=[250,500,1000].map(n=>({base:count(base,n),head:count(readFileSync(file,'utf8'),n)}));
console.log(JSON.stringify(rows));
assert.ok(rows.every(({head})=>head.callbacks<=2*head.n),'a scroll should visit each matched heading O(1) times, not scan every earlier part');
