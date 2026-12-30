// Reflect the actual Reader command so that handles mount without changing the Mac seed.
module.exports=async p=>p.addInitScript(()=>{
 const api=window.__TAURI_INTERNALS__;
 const raw=api.invoke;
 api.invoke=async function(command,payload) {
   if(command!=='ore'||payload.args[0]!=='highlight')return raw(command,payload);
   const args=payload.args;
   const exact=args.find(x=>x.startsWith('--exact=')).slice(8);
   const start=Number(args[args.indexOf('--start')+1]);
   return {id:"temporary-proof",rev:1,ts:new Date().toISOString(),item:args[1],intent:'keep',status:'open',prefix:"",suffix:"",exact,start,end:start+exact.length};
 };
});
