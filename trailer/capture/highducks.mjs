// HIGHDUCKS: one comic's page. Don Rosa's first duck story, The Son of the
// Sun: who made it, then everywhere it was printed, 85 times in 17 countries,
// rolling past under its title in a dozen languages.
//
// Read-only: nothing is posted. The page asks the server which issues of
// "your collection" hold the story (a POST lookup, for a collection this
// browser does not have) and sends an analytics beacon; every non-GET request
// is refused and logged. The empty "Your collection" bar that lookup would
// have filled is hidden.
import { film } from './harness.mjs';

const blocked = [];
const STORY = 'AR+102'; // The Son of the Sun

await film('highducks', {
  url: `https://highducks.hijinks.uno/story/${STORY}`,
  viewport: { width: 1440, height: 810 }, dsf: 8 / 3,
  before: async (page) => {
    page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method())) blocked.push(r.method() + ' ' + r.url()); });
    await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  },
}, async (h, page) => {
  await page.addStyleTag({ content: '.mark-bar { display: none !important; }' });
  await h.idle(5000);
  // flags lower down are lazy: make them load now, so none pops in on film
  await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => { i.loading = 'eager'; }));
  await h.idle(4000);

  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const fact = await page.getByText(/times, in \d+ countries/).first().boundingBox();
  const table = await page.locator('table').first().boundingBox();
  const end = Math.round(table.y + 1650);              // well into the table

  // The cursor comes in to the count of printings, then the page rolls down
  // through the credits into the table of printings; the cursor drifts down
  // the Country column as it goes.
  await h.move(900, 640, 0.01);
  await h.move(fact.x + fact.width * 0.55, fact.y + fact.height * 0.6, 0.6);
  await h.wait(0.15);
  const N = Math.round(5.2 * 30);
  const [x0, y0] = [fact.x + fact.width * 0.55, fact.y + fact.height * 0.6];
  const [x1, y1] = [table.x + 330, 560];
  for (let k = 1; k <= N; k++) {
    const e = ease(k / N);
    await page.evaluate((y) => { document.scrollingElement.scrollTop = y; }, Math.round(end * e));
    const c = ease(Math.min(1, (k / N) * 1.6));
    await h.move(x0 + (x1 - x0) * c, y0 + (y1 - y0) * c, 1 / 30);
  }
  await h.wait(0.8);
});
console.log('non-GET requests blocked:', blocked.length ? blocked : 'none');
