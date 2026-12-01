for(let i=1;i<=2;i++){
 if(i>1){await p.keyboard.press('Escape');await p.getByRole('button',{name:/^Chats/}).click();}
 await p.getByRole('option').first().hover();await p.evaluate(()=>window.__ORE_SLOW={chat:1300});
 await time('D1 chat delete and immediate Undo '+i,async()=>{await p.getByRole('button',{name:/^Delete “/}).click();await p.keyboard.press('Escape');await p.keyboard.press('Meta+z');await p.waitForFunction(()=>[...document.querySelectorAll('.toast')].some(e=>e.textContent.includes('Undone')),{},{timeout:8000})});
 await p.evaluate(()=>window.__ORE_SLOW={});await p.getByRole('button',{name:/^Chats/}).click();await p.getByRole('option').first().waitFor();console.log(await p.getByRole('option').allTextContents());await shot('d1-chat-undo-'+i);log('- Day 1 / Tutor: delete with 1.3 s delayed chat write then immediate Escape and Cmd-Z restored chat '+i+'/2.');
}
await p.keyboard.press('Escape');await p.getByRole('button',{name:'Close the tutor'}).click();
