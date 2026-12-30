const { run, phone, centre, sleep } = require('./web.cjs');

// Extra observation only. Use the page-local phone seed with no held or simulated success.
run(async open => {
  if (!phone) throw Error('Use phone light or phone dark');
  const page = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Choose skills', exact: true }).tap();
  await page.locator('.review-pick .home-go').tap();
  await page.locator('.review .quiz-ghost:has-text("No idea")').tap();
  const line = page.locator('.review-rate');
  await line.waitFor();
  await sleep(170);
  await page.evaluate(fail => {
    if (fail) window.__ORE_FAIL = { review: 'Check motion · simulated error' };
    const rate = document.querySelector('.review-rate');
    const dot = rate.querySelector('.day-dot');
    const sample = event => ({
      event, t: performance.now(), busy: rate.hasAttribute('aria-busy'),
      x: Number(dot.getAttribute('cx')), y: Number(dot.getAttribute('cy')), r: Number(dot.getAttribute('r'))
    });
    window.observations = [sample('idle')];
    const frames = () => {
      if (!rate.isConnected || !rate.hasAttribute('aria-busy')) return;
      observations.push(sample('frame'));
      requestAnimationFrame(frames);
    };
    const onRemoved = new MutationObserver(() => {
      if (!rate.isConnected) {
        observations.push(sample('removed'));
        onRemoved.disconnect();
      }
    });
    onRemoved.observe(document.body, { childList: true, subtree: true });
    new MutationObserver(() => {
      observations.push(sample('busy changed'));
      if (rate.hasAttribute('aria-busy')) requestAnimationFrame(frames);
    }).observe(rate, { attributes: true, attributeFilter: ['aria-busy'] });
  }, process.argv.includes('fail'));
  await page.touchscreen.tap(...await centre(line.locator('.rate-1')));
  await sleep(550);
  console.log(await page.evaluate(() => ({ observations, question: document.querySelector('.review-q')?.innerText })));
});
