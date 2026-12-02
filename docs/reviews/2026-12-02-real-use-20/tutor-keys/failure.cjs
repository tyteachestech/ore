(async()=>{
 await reach('Chats',true);await key('Enter');await type('Delayed recall');await p.waitForTimeout(250);await key('Enter');
 await p.getByRole('button',{name:'Chats: Delayed recall and rereading'}).waitFor();await p.waitForTimeout(250);
 await p.evaluate(()=>window.__ORE_FAIL={chat:'Disk temporarily unavailable'});
 await key('Meta+a');await type('Day five: summarise the distinction between recognition and recall in one sentence.');
 global.failedAt=await p.evaluate(()=>performance.now());await key('Enter');
 await p.getByText(/Chat not saved/).first().waitFor({timeout:45000});
 await p.getByRole('button',{name:'Edit your message',exact:true}).waitFor({timeout:45000});
 await shot('d5-chat-save-failed');
 log('6 Read/tutor · Injected a failed chat write. Chat not saved stayed visible while the real answer arrived; checking reload recovery next.');
 console.log({focus:await focus(),text:(await p.locator('body').innerText()).slice(-1800)});
})()
