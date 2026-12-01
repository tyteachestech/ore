for(let n=1;n<=2;n++){
 await mac.getByRole('button',{name:/^Feedback identifies/}).click();await mac.getByRole('textbox',{name:'Note',exact:true}).fill('Local thought '+n+': retrieve before checking.');
 await peer.getByRole('button',{name:/^Feedback identifies/}).click();await peer.getByRole('textbox',{name:'Note',exact:true}).fill('Other window '+n+': conditions matter.');await peer.keyboard.press('Escape');
 await peer.waitForFunction(()=>!(window.__ORE_INFLIGHT||[]).some(x=>x.startsWith('annotate')));
 await mac.keyboard.press('Escape');await mac.waitForFunction(()=>!(window.__ORE_INFLIGHT||[]).some(x=>x.startsWith('annotate')));
 await mac.getByRole('button',{name:/^Feedback identifies/}).click();console.log('retained',n,await mac.getByRole('textbox',{name:'Note',exact:true}).inputValue());await shot('d1-conflict-'+n);await mac.keyboard.press('Escape');
}
await peer.close();global.peer=null;log('6 Read / highlight note','F1090 holds twice: both recent second-window correction and local unfinished thought retained.');
await p.getByRole('textbox',{name:'Source note',exact:true}).fill('Apply this in ');await p.getByRole('textbox',{name:'Source note',exact:true}).pressSequentially('[[Learning');await snap();
