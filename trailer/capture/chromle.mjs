// Chromle: a colour, and its hex to guess. Four guesses typed in, each row
// painted in its own colour with the hints under it (purple, orange, red,
// yellow), from a far blue to the hot pink of the day, then the win.
//
// The day is 18 Nov 2026, a past puzzle whose colour (#EB21A5) is the page's
// own: it is in localStorage ("chromle-persistance") once the page loads.
// Chromle sends nothing anywhere (localStorage only); any non-GET would be
// aborted all the same, and its service worker is never registered.
import { film } from './harness.mjs';

const GUESSES = ['2A9DE0', 'E4309B', 'EA1FA9'];

await film('chromle', {
  url: 'https://chromle.vercel.app/',
  viewport: { width: 1280, height: 720 }, dsf: 3, cursor: false,
  start: new Date('2026-11-18T15:00:00Z'),
  async before(page, context) {
    await context.addInitScript(() => {
      if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});
    });
    await context.route('**/*', (r) => {
      const q = r.request();
      if (!['GET', 'HEAD', 'OPTIONS'].includes(q.method())) {
        console.log('chromle blocked', q.method(), q.url().slice(0, 100));
        return r.abort();
      }
      return r.continue();
    });
  },
}, async (h, page) => {
  const solution = await page.evaluate(() => JSON.parse(localStorage['chromle-persistance']).solution);
  console.log('chromle solution', solution);
  // the welcome dialog goes before filming starts
  await page.getByText('Go play!').click();
  await h.skip(1);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());

  await h.wait(0.15);
  for (const g of [...GUESSES, solution.slice(1)]) {
    for (const ch of g) { await page.keyboard.press(ch); await h.wait(0.07); }
    await h.wait(0.12);
    await page.keyboard.press('Enter');
    await h.wait(0.75);
  }
  await h.wait(1.4);
});
