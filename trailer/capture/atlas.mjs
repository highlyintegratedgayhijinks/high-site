// Atlas Mundi: one world, many maps. The cursor runs down the atlas's list of
// views and the whole map changes with each click (flags, time zones, unions,
// climate), then a click on a country zooms to it and opens its card.
//
// Nothing is written anywhere: the atlas is read-only for a visitor, and the
// only non-GET requests it makes are analytics beacons, which are refused.
import { film } from './harness.mjs';

const blocked = [];
const VIEWS = ['Physical Map', 'Climate Zones', 'Timezones', 'Blocs & Unions', 'Symbols'];

await film('atlas', {
  url: 'https://atlasmundi.net/explore/countries',
  viewport: { width: 1600, height: 900 }, dsf: 2.4,
  before: async (page) => {
    page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method())) blocked.push(r.method() + ' ' + r.url()); });
    await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  },
}, async (h, page) => {
  await h.idle(8000);
  // Visit every view once, unfilmed, so each one's data is already here when
  // the film clicks it, then come back to the plain political map.
  for (const v of [...VIEWS, 'Countries']) {
    await page.getByText(v, { exact: true }).first().click();
    await h.idle(6000);
    await h.skip(1.5);
    await h.idle(1500);
  }
  await h.skip(1);
  // Where Brazil is: the political map labels it, and the projection does not
  // move between views (only a country click zooms).
  const brazil = await page.evaluate(() => {
    const el = [...document.querySelectorAll('svg text, div, span')].find((e) => e.textContent.trim() === 'BRAZIL' && e.children.length === 0);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2 + 24];
  });
  // Playwright's installed clock still flows in real time between frames, so
  // a slow screenshot lets the map's rAF spring (the zoom to a country) run
  // ahead unfilmed. Pause it: from here time moves only when a frame is shot.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1));

  const target = async (name) => {
    const b = await page.getByText(name, { exact: true }).first().boundingBox();
    return [b.x + 30, b.y + b.height / 2];
  };
  await h.move(700, 520, 0.01);
  let first = true;
  for (const v of VIEWS) {
    const [x, y] = await target(v);
    await h.move(x, y, first ? 0.5 : 0.3);
    first = false;
    await page.mouse.down(); await h.frame();
    await page.mouse.up();
    await h.idle(2500);
    await h.wait(0.65);
  }
  // and a country: Brazil, its flag and its card
  const [bx, by] = brazil ?? [560, 500];
  await h.move(bx, by, 0.6);
  await h.click();
  await h.idle(4000);
  await h.wait(2);
});
console.log('non-GET requests blocked:', blocked.length ? blocked : 'none');
