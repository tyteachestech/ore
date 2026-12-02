module.exports = async (context) => {
 const text = 'Before opening the source, recall its central idea in your own words. Then check the original and record the difference. Familiarity while reading can feel convincing, but it does not tell you whether you can retrieve the idea tomorrow. Use a concrete example from your work and ask where the example stops applying. After checking, make one small correction and keep it beside the passage. A useful practice plan leaves enough time to explain and to correct, rather than spending the whole session copying the text.';
 await context.route('https://pocket4.example/**', async route => {
  const url=route.request().url();
  const rss='<?xml version="1.0"?><rss version="2.0"><channel><title>Pocket practice notes</title><link>https://pocket4.example/</link><description>Original practice notes</description>'+[1,2,3].map(n=>`<item><title>Practice note ${n}</title><link>https://pocket4.example/post-${n}</link><guid>https://pocket4.example/post-${n}</guid><pubDate>Wed, 02 Dec 2026 10:00:00 GMT</pubDate><description><![CDATA[<p>${text}</p>]]></description></item>`).join('')+'</channel></rss>';
  const n=url.match(/post-(\d)/)?.[1];
  await route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},contentType:n?'text/html':'application/rss+xml',body:n?`<!doctype html><html><head><title>Practice note ${n}</title><meta name="author" content="Pocket learner"></head><body><article><h1>Practice note ${n}</h1><h2>Recall, check, correct</h2><p>${text}</p><h2>Tomorrow</h2><p>Tomorrow, repeat the explanation without looking at the correction first. Compare the result with the original and decide whether the correction helped.</p></article></body></html>`:rss});
 });
};
