// Plays the clip in the card's CSS, headless at 2x, and screenshots it at a few times.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const dir = process.argv[2];
const types = { '.html': 'text/html', '.webm': 'video/webm', '.mp4': 'video/mp4', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const f = path.join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!fs.existsSync(f)) { res.writeHead(404).end(); return; }
  const data = fs.readFileSync(f), range = req.headers.range;
  if (range) {
    const [a, b] = range.replace('bytes=', '').split('-'), s = +a, e = b ? +b : data.length - 1;
    res.writeHead(206, { 'content-type': types[path.extname(f)], 'content-range': `bytes ${s}-${e}/${data.length}`, 'accept-ranges': 'bytes', 'content-length': e - s + 1 }).end(data.subarray(s, e + 1));
  } else res.writeHead(200, { 'content-type': types[path.extname(f)], 'content-length': data.length }).end(data);
}).listen(0, '127.0.0.1');
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1060, height: 760 }, deviceScaleFactor: 2 });
    const errs = [];
    page.on('console', m => m.type() === 'error' && errs.push(m.text()));
    page.on('pageerror', e => errs.push(String(e)));
    page.on('requestfailed', r => errs.push('failed ' + r.url()));
    await page.goto(`http://127.0.0.1:${server.address().port}/${process.argv[3] || ''}`);
    const info = await page.evaluate(async () => {
      const vs = [...document.querySelectorAll('video')];
      await Promise.all(vs.map(v => new Promise(r => { if (v.readyState >= 2) r(); else v.addEventListener('loadeddata', r, { once: true }); })));
      return vs.map(v => ({ src: v.currentSrc.split('/').pop(), w: v.videoWidth, h: v.videoHeight, d: v.duration }));
    });
    for (const t of [0, 2.9, 5.3]) {
      await page.evaluate(t => Promise.all([...document.querySelectorAll('video')].map(v => new Promise(r => { v.pause(); v.currentTime = t; v.addEventListener('seeked', r, { once: true }); }))), t);
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(dir, `..`, `web-${process.argv[4] || ''}${t}.png`) });
    }
    console.log(JSON.stringify(info), 'errors:', errs);
  } finally { await browser.close(); server.close(); }
})();
