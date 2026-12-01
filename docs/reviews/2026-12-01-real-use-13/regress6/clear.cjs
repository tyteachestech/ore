module.exports=async()=>{for(const k of Object.keys(require.cache))if(k.includes('/codex-out/regress6/')&&!k.endsWith('runner.cjs'))delete require.cache[k];console.log('cache cleared')};
