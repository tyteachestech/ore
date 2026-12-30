const {run,phone}=require('./lab.cjs');
run(async({fresh,record,settle})=>{
 for(let i=-1;i<5;i++){
  const {p,launch}=await fresh();if(i>=0)record({...launch,name:'reopen'},{i});
  await settle(500);if(!await p.evaluate(()=>localStorage.getItem("ore.today")))throw Error('no saved Today');
 }
},{clear:false})
