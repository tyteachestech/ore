const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const read=name=>fs.readFileSync(path.resolve(__dirname,name),'utf8')
const report=read('report.md'),entries=read("commands.log").trimEnd().split("\n")
const links=[...report.matchAll(/\]\(([^)]+)\)/g)].map(m=>m[1])
for(const dst of links){
 const [name,id]=decodeURIComponent(dst).split('#'),f=path.resolve(__dirname,name)
 assert(fs.statSync(f).size,dst)
 if(id&&/^L\d+$/.test(id))assert(read(name).split('\n').length>=Number(id.slice(1)),dst)
}
console.log(links.length,'links checked')
assert.deepEqual([...report.matchAll(/^\| (LAYOUTS-\d+) \|/gm)].map(m=>m[1]),['LAYOUTS-01','LAYOUTS-02','LAYOUTS-03','LAYOUTS-04'])
for(const i of [1,2]){
 const cmds=entries.filter(x=>x.startsWith('pass '+i+', '))
 assert.equal(cmds.length,17)
 for(const x of cmds){
  const expected=/--check |guard p /.test(x)?1:0
  assert(x.endsWith('('+expected+')'),x)
  assert(fs.existsSync(path.resolve(__dirname,i+'/'+x.split(' ')[2]+'.cjs')),x)
 }
 for(const f of ['p-blank','p-partial','p-sources-check','m-sources-check','m-tries-check','p-tries-check'])assert(read(i+'/'+f+'.log').includes('AssertionError'),f)
 for(const d of ['p','m']){
  const t=JSON.parse(read(i+'/'+d+'-tries.json'))
  assert.deepEqual(t.find(q=>q.mode==='current').lines,[2,5]);assert.deepEqual(t.find(q=>q.mode==='B').lines,[1,1])
  const {states,results}=JSON.parse(read(i+'/'+d+'-sources.json'))
  if(d==='p'){assert.equal(states.filter(s=>s==='Unpin').length,9);assert.deepEqual(results.before.height,results.B.height)}
  else {assert.deepEqual(states.map(s=>s[1]),['0.88','0.649','0.239']);assert(states.every(s=>s[2]==='none'));assert.deepEqual(results.before.height,results.A.height)}
 }
 for(const n of ['partial','blank','long']){
  const f=JSON.parse(read(i+'/p-fact-'+n+'.json'))
  assert.equal(f.before.yours,'No idea');assert.equal(f.A.ratingY,728)
  assert(read(i+'/p-fact-'+n+'.log').includes('Source opened'))
 }
 assert(read('extra/'+i+'/fresh.log').includes('AssertionError'))
 assert(read('extra/'+i+'/large.log').includes('722.109375'))
 assert(read('extra/'+i+'/keyboard.log').includes('436, 480, true'))
}
for(const name of ['pin-p','pin-space']){
 const m=read('extra/'+name+'.log')
 assert(m.includes('Unpin count 14')&&m.includes('Two Undos restored'))
}
for(const f of fs.readdirSync(path.resolve(__dirname,'1')).filter(f=>f.endsWith('.json')))assert.equal(read('1/'+f),read('2/'+f),f)
console.log('4 IDs, 34 invocations, all expected statuses and matching measures. Additional probes verified.')
