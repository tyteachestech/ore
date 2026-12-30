import assert from 'node:assert/strict'
const round = n => +n.toFixed(4)
const med = a => round([...a].sort((a,b)=>a-b)[Math.floor(a.length/2)])
export function paired(label,base,trial,reps=11,inner=1,prep=()=>{}) {
  const times=[[],[]], paired=[]
  for (let pair=-2;pair<reps;pair++) {
    const result=[]
    for(const side of (pair%2?[1,0]:[0,1])){
      prep(side)
      const fn=side?trial:base
      const start=performance.now()
      let value
      for(let i=0;i<inner;i++)value=fn()
      const ms=(performance.now()-start)/inner
      if(pair>=0)times[side].push(round(ms))
      result[side]=value
    }
    assert.deepEqual(result[0],result[1],label)
    if(pair>=0)paired.push(times[0][pair]-times[1][pair])
  }
  console.log(JSON.stringify({label,medians:times.map(med),pairedMedian:med(paired),reps,inner,times}))
}
