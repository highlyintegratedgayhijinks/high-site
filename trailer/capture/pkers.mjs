// Pkers: the home page of the PK fan site. It scrolls from the hero to the
// shelf of covers, the shelf slides along the series, "Una storia a caso"
// deals another story, and "Tutti i personaggi" opens the characters' wall.
//
// Nothing is written anywhere: the site's only non-GET is the analytics
// beacon (stats.hijinks.uno/api/send), aborted here with every other non-GET;
// its service worker is never registered. Scrolls are played on our clock
// (the page's own smooth scrolling runs on real time and would tear).
import { film } from './harness.mjs';

const VW = 1600, VH = 900;

await film('pkers', {
  url: 'https://pkers.it/',
  viewport: { width: VW, height: VH }, dsf: 2.4, colorScheme: 'dark', locale: 'it-IT',
  async before(page, context) {
    await context.addInitScript(() => {
      if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});
    });
    await context.route('**/*', (r) => {
      const q = r.request();
      if (/stats\.hijinks\.uno/.test(q.url()) || !['GET', 'HEAD', 'OPTIONS'].includes(q.method())) {
        console.log('pkers blocked', q.method(), q.url().slice(0, 100));
        return r.abort();
      }
      return r.continue();
    });
  },
}, async (h, page) => {
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
  const idle = async () => { await h.idle(8000); await page.waitForTimeout(500); };

  // ---- unfilmed: load every lazy picture the film will show ----
  await page.evaluate(async () => {
    const s = document.getElementById('shelf');
    for (let x = 0; x <= s.scrollWidth; x += s.clientWidth / 2) { s.scrollLeft = x; await new Promise((r) => setTimeout(r, 0)); }
  });
  await page.clock.runFor(100);
  await idle();
  await page.evaluate(() => { document.getElementById('shelf').scrollLeft = 0; });
  await page.locator('.site-nav a', { hasText: 'Personaggi' }).click();
  await page.clock.runFor(300);
  await idle();
  for (let y = 0; y < 1600; y += 300) { await page.evaluate((y) => window.scrollTo(0, y), y); await page.clock.runFor(50); }
  await idle();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('.site-nav a', { hasText: 'Home' }).click();
  await page.clock.runFor(300);
  await idle();
  // the home's six characters (drawn at random on each visit) load too
  await page.evaluate(() => document.getElementById('chars').scrollIntoView());
  await page.clock.runFor(100);
  await idle();
  await page.evaluate(() => { window.scrollTo(0, 0); document.getElementById('shelf').scrollLeft = 0; });
  await h.skip(0.5);

  // ---- our own cursor, scroll and shelf, moved together frame by frame ----
  let mx = VW * 0.72, my = VH * 0.55, down = false;
  h.cursorShown = false; // we draw it ourselves (h.move can't scroll at once)
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const state = () => page.evaluate(() => ({ y: scrollY, s: document.getElementById('shelf')?.scrollLeft ?? 0 }));
  const shot = async () => {
    await page.evaluate(([x, y, d]) => window.__curAt && window.__curAt(x, y, d), [mx, my, down]);
    await h.frame();
  };
  // over s seconds: mouse to (x, y) (null: stay), page scroll to Y, shelf to S
  const go = async (s, { x = null, y = null, Y = null, S = null } = {}) => {
    const k1 = Math.max(1, Math.round(s * 30));
    const a = await state(), x0 = mx, y0 = my;
    for (let k = 1; k <= k1; k++) {
      const e = ease(k / k1);
      if (x !== null) { mx = x0 + (x - x0) * e; my = y0 + (y - y0) * e; }
      await page.evaluate(([Y, S]) => {
        if (Y !== null) window.scrollTo(0, Y);
        const sh = document.getElementById('shelf');
        if (S !== null && sh) sh.scrollLeft = S;
      }, [Y === null ? null : a.y + (Y - a.y) * e, S === null ? null : a.s + (S - a.s) * e]);
      await page.mouse.move(mx, my);
      await shot();
    }
  };
  const click = async () => {
    down = true; await page.mouse.down(); await shot(); await shot();
    down = false; await page.mouse.up(); await shot();
  };
  const box = async (loc) => {
    const b = await page.locator(loc).first().boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, b };
  };

  // 1. from the hero down to the shelf of covers
  const shelfTop = await page.evaluate(() => document.getElementById('shelf').getBoundingClientRect().top + scrollY);
  const Y1 = Math.round(shelfTop - 330);
  await go(1.3, { Y: Y1, x: VW * 0.42, y: shelfTop - Y1 + 70 });
  // 2. the shelf slides along the covers
  const S1 = await page.evaluate(() => { const s = document.getElementById('shelf'); return Math.min(s.scrollWidth - s.clientWidth, s.clientWidth * 1.6); });
  await go(1.3, { S: S1, x: VW * 0.55, y: shelfTop - Y1 + 75 });
  // 3. "Una storia a caso": another one
  const again = await box('#random .pick-again');
  await go(0.6, { x: again.x, y: again.y });
  await click();
  await go(0.4);
  // 4. down to the characters, and on to all of them
  const charsTop = await page.evaluate(() => document.getElementById('chars-title').getBoundingClientRect().top + scrollY);
  const maxY = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const Y2 = Math.min(maxY, Math.round(charsTop - 300));
  const all = await page.evaluate((Y2) => { const b = document.querySelector('a.button[href="/personaggi"]').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + scrollY - Y2 + b.height / 2 }; }, Y2);
  await go(1.2, { Y: Y2, x: all.x, y: all.y });
  // the click, but the next frame waits (in real time, filming nothing) for
  // the wall to be drawn whole: its pictures in, its tiles rastered
  down = true; await page.mouse.down(); await shot(); await shot();
  await page.mouse.up(); down = false;
  await page.clock.runFor(50);
  await h.idle(3000);
  const inView = () => page.waitForFunction(() => [...document.images].filter((i) => {
    const r = i.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight + 500;
  }).every((i) => i.complete && i.naturalWidth), null, { timeout: 15000 }).catch(() => console.log('pkers: some pictures still loading'));
  await page.evaluate(() => window.scrollTo(0, 0));
  await inView();
  for (const y of [200, 400, 0]) { await page.evaluate((y) => window.scrollTo(0, y), y); await page.waitForTimeout(500); }
  await inView();
  await page.waitForTimeout(500);
  await shot();
  await go(0.3);
  // 5. the characters' wall, down a row, past a face or two
  await go(1.7, { Y: 340, x: VW * 0.47, y: VH * 0.6 });
  await go(0.4);
});
