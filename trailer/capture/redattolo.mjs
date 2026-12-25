// Redattolo: a Wikipedia article with its words blacked out. Words typed into
// the box light up wherever they appear (napoli, mozzarella), and the title
// typed last ("pizza") wins: "Complimenti!" and the whole article shows.
//
// Nothing reaches the server as a write:
// - the day's article comes from a Supabase RPC (a POST that may assign the
//   day its article): answered here, never sent, with the title we play;
// - the win's "play-results" insert, Vercel's vitals and any other non-GET
//   are aborted.
// The tutorial is skipped by its own cookie (hasSolvedTutorial).
import { film } from './harness.mjs';

const TITLE = 'Pizza';

// The app scrolls smoothly to each word found (and to the top on a win). The
// browser's own smooth scroll runs on real time and tears in a frame-by-frame
// capture, so it is caught here and played on our clock instead (step()).
const SMOOTH = `
(() => {
  const goal = (y) => { window.__goal = Math.max(0, Math.min(y, document.documentElement.scrollHeight - innerHeight)); };
  const siv = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (o) {
    if (o && typeof o === 'object' && o.behavior === 'smooth') {
      const r = this.getBoundingClientRect();
      return goal(scrollY + r.top + r.height / 2 - innerHeight / 2);
    }
    return siv.apply(this, arguments);
  };
  for (const [obj, name] of [[window, 'scrollTo'], [Element.prototype, 'scrollTo']]) {
    const f = obj[name];
    obj[name] = function (o) {
      if (o && typeof o === 'object' && o.behavior === 'smooth' && (this === window || this === document.documentElement)) return goal(o.top ?? scrollY);
      return f.apply(this, arguments);
    };
  }
  window.__step = () => {
    if (window.__goal == null) return;
    const d = window.__goal - scrollY;
    if (Math.abs(d) < 1.5) { window.scrollTo(0, window.__goal); window.__goal = null; return; }
    window.scrollTo(0, scrollY + d * 0.22 + Math.sign(d) * 1);
  };
})();`;
const WORDS = ['napoli', 'mozzarella', 'pomodoro'];

await film('redattolo', {
  url: 'https://redattolo.vercel.app/',
  viewport: { width: 1024, height: 576 }, dsf: 3.75, locale: 'it-IT',
  async before(page, context) {
    await context.addInitScript(SMOOTH);
    await context.addCookies([{ name: 'hasSolvedTutorial', value: 'true', domain: 'redattolo.vercel.app', path: '/' }]);
    await context.route('**/*', (r) => {
      const q = r.request();
      if (q.url().includes('/rest/v1/rpc/get_usable_article')) {
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ selected_title: TITLE }) });
      }
      if (/vercel-insights|_vercel\/insights/.test(q.url()) || !['GET', 'HEAD', 'OPTIONS'].includes(q.method())) {
        console.log('redattolo blocked', q.method(), q.url().slice(0, 100));
        return r.abort();
      }
      return r.continue();
    });
  },
}, async (h, page) => {
  // wait (unfilmed) for the article to come from Wikipedia
  await page.getByPlaceholder('Parola').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => document.body.innerText.includes('█'), null, { timeout: 30000 });
  await h.idle(6000);
  await h.skip(0.5);
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });

  const hold = async (s) => {
    for (let k = Math.round(s * 30); k > 0; k--) { await page.evaluate(() => window.__step && window.__step()); await h.frame(); }
  };
  const type = async (w, every) => { for (const ch of w) { await page.keyboard.type(ch); await hold(every); } };

  const input = page.getByPlaceholder('Parola');
  const b = await input.boundingBox();
  await h.move(b.x + b.width - 50, b.y + b.height / 2, 0.45);
  await h.click();
  // the typing is the point from here: the cursor goes
  h.cursorShown = false;
  await page.evaluate(() => { const c = document.getElementById('__cur'); if (c) c.style.display = 'none'; });
  for (const w of WORDS) {
    await type(w, 0.06);
    await page.keyboard.press('Enter');
    await hold(0.95);
  }
  await type(TITLE.toLowerCase(), 0.07);
  await page.keyboard.press('Enter');
  await h.idle(2000);
  await hold(1.3);
  // down to the article, its title and words all shown now
  await page.evaluate(() => { const t = document.querySelector('.wiki-container'); window.__goal = t ? scrollY + t.getBoundingClientRect().top - 70 : 300; });
  await hold(1.4);
});
