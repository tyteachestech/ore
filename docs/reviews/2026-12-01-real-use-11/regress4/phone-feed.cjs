const fs=require('fs');
module.exports=async()=>{
 log('- Phone Day 2 / Adding: live Simon feed could not be reached in browser harness; clear error and retry field retained. Using a CORS-enabled two-post fixture for F1103, not treating browser network failure as native app bug.');
 const titles=['Recall after coffee','Space tomorrow'];const para='Recall the central idea before rereading it. Compare your explanation with the source, correct any missing step, and try again after a delay. A familiar paragraph is not evidence that you can explain its meaning without looking. ';
 const feed='<?xml version="1.0"?><rss version="2.0"><channel><title>regress4 learning notes</title><link>https://example.com/regress4/</link>'+titles.map((t,i)=>'<item><title>'+t+'</title><link>https://example.com/regress4/post'+i+'</link><pubDate>Tue, 01 Dec 2026 12:00:00 GMT</pubDate></item>').join('')+'</channel></rss>';
 const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
 fs.writeFileSync(out+'inputs/feed.xml',feed);
 await p.route('https://example.com/regress4/feed.xml',r=>r.fulfill({status:200,contentType:'application/rss+xml',headers:cors,body:feed}));
 for(let i=0;i<2;i++){let html='<html><head><title>'+titles[i]+'</title></head><body><article><h1>'+titles[i]+'</h1>'+('<p>'+para.repeat(3)+'</p>').repeat(3)+'</article></body></html>';fs.writeFileSync(out+'inputs/post'+i+'.html',html);await p.route('https://example.com/regress4/post'+i,r=>r.fulfill({status:200,contentType:'text/html',headers:cors,body:html}));}
 await p.locator('.add-link .field').fill('https://example.com/regress4/feed.xml');await tap(p.locator('.add-link').getByRole('button',{name:'Follow',exact:true}));await p.getByText(titles[0],{exact:true}).first().waitFor();await tap(p.getByText(titles[0],{exact:true}).first());await p.getByText('Not saved',{exact:true}).waitFor();return (await p.locator('body').innerText()).slice(-1200);
};
