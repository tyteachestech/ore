require('./walk.cjs')(1,'13:30',async({p,key,type,q,t,b,wait,now,jump,shot,text,dump,controls,save,idle,log,req,lib,out})=>{
await key('Enter');await q('.pick-row').first().waitFor();await key('Enter');await idle();await dump(); await controls();await shot('first')
},'light')
