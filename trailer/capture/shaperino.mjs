// Shaperino: a shape-based clicker, a bit into a run. The big shape is
// clicked and pulses, its cards' counters climb; the player recomposes it
// from the cards (a red lozenge crowned by a yellow circle becomes a square,
// then blue, its charge a rhombus), buys violet with the right-side tokens
// and wears it, then fires the hyper charge. The blazon under it rewrites
// itself in heraldry at every change.
//
// The run is a save made here, before filming: a fresh page of the live
// site, the game's own functions (addComplete, addUnlock) and globals
// (counter, power, currentStatus, current), dumped as the game's own
// localStorage "state06" and loaded by the filmed page. Shaperino sends
// nothing anywhere; every non-GET would be aborted all the same, and the
// Umami script (stats.hijinks.uno) is never fetched.
import { chromium } from 'playwright';
import { film } from './harness.mjs';

const URL = 'https://shaperino.hijinks.uno/';
const guard = (id) => (r) => {
  const q = r.request();
  if (q.method() !== 'GET' || /stats\.hijinks\.uno|google-analytics|googletagmanager/.test(q.url())) {
    if (!/stats\.hijinks\.uno/.test(q.url())) console.log(id, 'blocked', q.method(), q.url().slice(0, 100));
    return r.abort();
  }
  return r.continue();
};
// the same dice every run (hyper charge picks its shape and colour at random)
const SEED = () => {
  let s = 20261223;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
};

async function makeSave() {
  const b = await chromium.launch({ headless: true });
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 810 } });
    await ctx.route('**/*', guard('shaperino-prep'));
    const p = await ctx.newPage();
    await p.goto(URL, { waitUntil: 'load' });
    try { await p.waitForLoadState('networkidle', { timeout: 10000 }); } catch {}
    return await p.evaluate(() => {
      for (const i of ['square', 'rhombus', 'white', 'red', 'blue', 'yellow', 'green', 'orange', 'top', 'right', 'bottom', 'left', 'topleft', 'topright']) addComplete(i);
      for (const i of ['violet', 'grey', 'bottomleft', 'bottomright', 'cross', 'octagon']) addUnlock(i);
      Object.assign(counter, {
        circle: 48210, square: 21730, rhombus: 9876, black: 61240, white: 33115, red: 18902, blue: 12740, yellow: 7311,
        top: 4420, right: 3907, bottom: 2810, left: 3190,
      });
      Object.assign(power.idle, { shape: 210, color: 210, position: 40 });
      Object.assign(power.click, { shape: 55, color: 55, position: 12 });
      const bought = [['boostidleshape', 'l1'], ['boostidleshape', 'l2'], ['boostidlecolor', 'l1'], ['boostidlecolor', 'l2'],
        ['boostidlecharge', 'l1'], ['boostclickshape', 'l1'], ['boostclickcolor', 'l1'], ['boostclickcharge', 'l1'], ['blazon', 'l0'], ['hyper', 'l0']];
      for (const [u, l] of bought) currentStatus.upgrade[u][l] = 'bought';
      for (const [u, l] of [['boostidleshape', 'l3'], ['boostidlecharge', 'l2'], ['boostclickshape', 'l2'], ['playground', 'l0'], ['boostidlecolor', 'l3']]) currentStatus.upgrade[u][l] = 'unlocked';
      // already won, so their toasts stay away
      currentStatus.achievement.circleone = 'unlocked';
      currentStatus.achievement.diamonds = 'unlocked';
      currentStatus.toggle.hyper = 'unlocked';
      current.hypertoken = 'circle';
      Object.assign(current.main, { shape: 'rhombus', color: 'red' });
      Object.assign(current.charge, { status: 'enabled', position: 'top', shape: 'circle', color: 'yellow' });
      current.split.status = 'disabled';
      return JSON.stringify(state);
    });
  } finally { await b.close(); }
}

const save = await makeSave();

await film('shaperino', {
  url: URL,
  // the game is a fixed ~1420 px wide layout; 1440 x 810 at 8/3 is 3840 x 2160
  viewport: { width: 1440, height: 810 }, dsf: 8 / 3,
  async before(page, context) {
    await context.route('**/*', guard('shaperino'));
    await context.addInitScript(SEED);
    await context.addInitScript((s) => localStorage.setItem('state06', s), save);
  },
}, async (h, page) => {
  await h.idle(3000);
  await h.skip(2.5); // past the cards' 2 s fade-in
  const clickShape = async (n, gap = 0.1) => { for (let i = 0; i < n; i++) { await h.click(); await h.wait(gap); } };
  const pick = async (sel, s) => { await h.moveTo(sel, s); await h.click(); };

  // already over the shape, clicking
  await h.move(700, 430, 0.01);
  await clickShape(4);
  // a square, then blue
  await pick('#square', 0.4);
  await h.wait(0.08);
  await pick('#blue', 0.5);
  await h.wait(0.05);
  await h.move(730, 440, 0.35);
  await clickShape(3);
  // the charge becomes a rhombus
  await pick('.button.small.charge', 0.3);
  await pick('#rhombus', 0.4);
  await h.wait(0.05);
  // buy violet with the right-side tokens, and wear it
  await pick('#violet', 0.5);
  await h.wait(0.25);
  await h.click();
  await h.wait(0.05);
  await h.move(710, 450, 0.4);
  await clickShape(3);
  // fire the hyper charge
  await pick('#hyperActivate', 0.45);
  await h.wait(0.1);
  await h.move(720, 420, 0.4);
  await clickShape(4);
  await h.wait(0.2);
});
