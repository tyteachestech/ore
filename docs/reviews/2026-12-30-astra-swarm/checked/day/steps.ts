import { stepsOf, heightsOf, heightOf } from '../../apps/desktop/src/memory';
const trial = process.argv.includes('trial');
const throughToday = [[130,3],[40,3],[4,1],[3,3],[0,2]] as const;
const history=stepsOf(throughToday.map(([age,rating])=>({ts:new Date(Date.now()-age*86400000).toISOString(),rating})));
let good=true;
for (const size of [8,4,2]) {
 const steps=history.slice(-size);
 const drawn=heightsOf(steps).map((h,i)=>{
  const s=steps[i]!;
  if(!trial||s.rating===1||s.held===s.best)return h;
  return Math.max(h, 0.45*heightOf(s.best,steps)+0.08);
 });
 const [prev,last]=drawn.slice(-2);
 console.log({size,prev,last,held:steps.slice(-2).map(s=>s.held)});
 if (last! < prev!)good=false;
}
if (!good)throw Error('A longer recall was drawn lower');
