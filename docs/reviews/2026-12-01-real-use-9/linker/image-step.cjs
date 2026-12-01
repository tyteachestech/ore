await timed('Paste note image',async()=>{
 await sp.evaluate(el=>{const c=document.createElement('canvas');c.width=240;c.height=100;let x=c.getContext('2d');x.fillStyle='#eee';x.fillRect(0,0,240,100);x.fillStyle='#111';x.font='20px sans-serif';x.fillText('Recall → feedback',15,55);let bytes=Uint8Array.from(atob(c.toDataURL().split(',')[1]),v=>v.charCodeAt(0));let dt=new DataTransfer();dt.items.add(new File([bytes],'recall.png',{type:'image/png'}));el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))});
 await sp.locator('img.note-image').waitFor();
});
await sp.locator('.toggle-caret').click();
console.log('fold before',await sp.locator('.toggle').getAttribute('class'));
await page.keyboard.press('Escape');await page.reload();await sp.waitFor();
console.log('fold after',await sp.locator('.toggle').getAttribute('class'));
console.log(await sp.innerHTML()); await shot('d1-note-reopened');
log('Read · Pasted [[Teaching]] remained literal text; picker insertion worked. Image pasted through ClipboardEvent (not native clipboard), saved and reopened.');
