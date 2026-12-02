(async()=>{
 await palette('Go to Home',true);
 await p.getByRole('button',{name:'Start review',exact:true}).waitFor();
 await key('Enter');await p.getByText('What to review',{exact:true}).waitFor();
 console.log(await measure('D4 review ready',()=>key('Enter'),()=>p.getByRole('button',{name:'No idea',exact:true}).waitFor()));
 await key('Meta+Backspace');await p.waitForTimeout(330);await key('3');await p.waitForTimeout(400);await key('Escape');
 await p.getByRole('button',{name:'Done',exact:true}).waitFor();await p.waitForTimeout(600);await shot('d4-review-ending');await key('Enter');
 await key('Meta+j');await p.getByRole('textbox',{name:'Message the tutor'}).waitFor();
 await reach('Chats',true);await key('Enter');await type('Delayed recall');await p.waitForTimeout(300);await key('Enter');
 await p.getByRole('button',{name:'Chats: Delayed recall and rereading'}).waitFor();
 await key('Meta+a');await type('How should I change my practice when I recall a definition but cannot use it in a new situation?');await key('Enter');
 await p.waitForTimeout(150);await type('Please make that a short plan for tomorrow.');
 await measure('D4 follow-up queued',()=>key('Enter'),()=>p.getByText('Sends when this reply is done',{exact:true}).waitFor());
 await shot('d4-before-chat-switch');
 await reach(await p.locator('.tutor-title').getAttribute('aria-label'),true);await key('Enter');await type('Checking understanding');await p.waitForTimeout(200);await key('Enter');
 await p.getByRole('button',{name:'Chats: Checking understanding after a delay'}).waitFor();
 await shot('d4-queue-in-other-chat');
 console.log({focus:await focus(),value:await p.getByRole('textbox',{name:'Message the tutor'}).inputValue(),text:await tutorText()});
 log('6 Read/tutor · Repeat: switched from Delayed recall to Checking understanding while the reply ran and the follow-up said Sends when this reply is done. The follow-up became an unsent draft in the other conversation, with no explanation. 2/2.');
})()
