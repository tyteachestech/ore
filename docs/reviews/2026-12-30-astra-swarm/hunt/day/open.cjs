require('./walk.cjs')(1,'07:40',async({p,key,type,q,t,b,wait,now,jump,shot,text,dump,controls,save,idle,log,req,lib,out})=>{
await idle();await dump(); await controls();await shot('home'); await key('Enter');await dump();await controls();log(req.map(r=>r.args.join(' ')))
},'light')
