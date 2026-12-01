module.exports=async()=>{
 let results=[];const player=p.locator('.player.audio');
 await player.getByRole('button',{name:'Play',exact:true}).click();await player.getByRole('button',{name:'Pause',exact:true}).waitFor();
 for(let i=1;i<=2;i++){
  await player.getByRole('button',{name:'Pause',exact:true}).waitFor({state:'detached',timeout:40000});let end=await player.locator('.time').innerText();await snap('d3-audio-end-'+i);let t=performance.now();await player.getByRole('button',{name:'Play',exact:true}).click();await player.getByRole('button',{name:'Pause',exact:true}).waitFor();let ms=Math.round(performance.now()-t);await p.waitForTimeout(500);let resumed=await player.locator('.time').innerText();let src=await p.locator('audio').evaluateAll(es=>es.map(e=>({src:e.currentSrc,current:e.currentTime,duration:e.duration})));log('- Day 3 / Read: F1110 multipart natural ending '+i+' '+end.replace(/\n/g,' ')+'; replay '+resumed.replace(/\n/g,' ')+'; '+ms+' ms to playing; '+JSON.stringify(src));results.push({end,resumed,ms,src});await snap('d3-audio-replay-'+i);
 }await player.getByRole('button',{name:'Pause',exact:true}).click();require('fs').writeFileSync(out+'audio-replays.json',JSON.stringify(results,null,2));return results;
};
