// Headless: the clip in a 525 x 220 card (webm) next to the still, and a
// phone-size card (mp4), at DPR 2; seeks and screenshots; samples the violet.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 560, height: 720 }, deviceScaleFactor: 2 });
    const errors = [];
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('file://' + path.join(__dirname, 'card.html'));
    await page.waitForFunction(() => [...document.querySelectorAll('video')].every(v => v.readyState >= 2 || v.error), null, { timeout: 10000 }).catch(() => {});
    const state = await page.evaluate(() => [...document.querySelectorAll('video')].map(v => ({ src: v.currentSrc.split('/').pop(), ready: v.readyState, err: v.error && v.error.code, w: v.videoWidth, h: v.videoHeight, d: v.duration })));
    console.log(JSON.stringify(state));
    for (const t of [0, 1.1, 4.0]) {
      await page.evaluate(async t => { await Promise.all([...document.querySelectorAll('video')].filter(v => !v.error).map(v => new Promise(r => { v.addEventListener('seeked', r, { once: true }); v.currentTime = t; }))); }, t);
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(__dirname, `../check/chrome-${t}.png`) });
    }
    console.log('errors', JSON.stringify(errors));
  } finally { await browser.close(); }
})();
