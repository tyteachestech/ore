await page.unroute('https://example.com/offline-pocket5');
const paragraphs=[
'Retrieval practice starts with a small attempt to remember. Close the source and write an explanation before checking it. The point is to discover which connections you can produce without seeing them on the page. A familiar sentence is not evidence that you can recall its meaning tomorrow.',
'After the attempt, open the source and compare your explanation carefully. Keep the parts that match the evidence. Correct a missing step in your own words. If you were confident about an error, explain why the correction changes your answer. This makes the feedback useful rather than merely reassuring.',
'Use a concrete example to apply the idea. Describe the situation, the choice you would make, and the result you would expect. If the example does not fit, return to the source and identify the condition you overlooked. Come back the following day and try a short explanation again, without copying the wording.'
];
await page.route('https://example.com/offline-pocket5',r=>r.fulfill({status:200,contentType:'text/html',body:'<html><head><title>Return online practice</title></head><body><article><h1>Return online practice</h1>'+paragraphs.map((p,i)=>'<h2>Step '+(i+1)+'</h2><p>'+p+'</p>').join('')+'</article></body></html>'}));
await act('Reconnect reload to imported row',async()=>{await page.reload();await page.getByRole('button',{name:'Return online practice',exact:true}).waitFor();});
await page.getByRole('button',{name:'Return online practice',exact:true}).tap();await page.waitForTimeout(350);await controls('Reconnected reader');await shot('d5-reconnected-reader');
log('6 Capture · Offline URL queued with a module-load reason in 421 ms (browser assets need network); reconnect retry consumed controlled original HTML. First fixture was too short and correctly refused; expanded fixture imported on reload. Native network not certified.');
await tap('Back');await page.waitForTimeout(400);await tap('Open menu');await tap('Sources');await page.waitForTimeout(350);
