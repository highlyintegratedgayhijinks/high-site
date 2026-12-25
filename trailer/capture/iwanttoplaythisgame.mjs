// I want to play this game: the loop of its tagline, played by hand, twenty
// minutes into a first run. A fact is mentalized into an idea, an idea
// reified into a thing, a thing pulverized into dust, then PurifyMax turns
// every impure idea pure at once (the Ideas column empties, Recursion and
// the pure ideas jump, the Facts log floods). Then the new facts are
// mentalized and reified, and PulverizeMax grinds every impure thing to dust;
// the generators keep Mind, Matter, Strength and Will climbing every second.
//
// The run is the game's own bot (bot/clock.js + bot/brain.js, seed 3) played
// for 20 game minutes before filming, in a headless page of its own; its
// localStorage save ("gameState", "prestigeState", never "saveOwner") is then
// touched up (fuel in the generators, a mixed Facts log, Strength and dust to
// spend) and loaded by the filmed page.
//
// The game is the static repo, served from disk by page.route under a made-up
// host (no port, no server; the repo is a little ahead of the live site).
// Nothing is written anywhere: the game keeps everything in localStorage, any
// non-GET is aborted, and the Umami script (stats.hijinks.uno) is never
// fetched. The feedback widget only loads (GET); its form is never opened.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { homedir } from 'node:os';
import { film } from './harness.mjs';

const ROOT = join(homedir(), 'htdocs', 'iwanttoplaythisgame');
const HOST = 'https://iwtptg.test';
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.json': 'application/json' };

const serve = (id) => async (r) => {
  const q = r.request(), u = q.url();
  if (q.method() !== 'GET' || /stats\.hijinks\.uno/.test(u)) {
    if (!/stats\.hijinks\.uno/.test(u)) console.log(id, 'blocked', q.method(), u.slice(0, 100));
    return r.abort();
  }
  if (u.startsWith(HOST)) {
    let p = decodeURIComponent(new URL(u).pathname);
    if (p === '/') p = '/index.html';
    try { return await r.fulfill({ body: await readFile(join(ROOT, p)), contentType: TYPES[extname(p)] || 'application/octet-stream' }); }
    catch { return r.fulfill({ status: 404, body: '' }); }
  }
  return r.continue();
};

// The bot plays 20 game minutes (a few real seconds per game minute)
async function makeSave() {
  const b = await chromium.launch({ headless: true });
  try {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
    await ctx.route('**/*', serve('iwtptg-bot'));
    const page = await ctx.newPage();
    await page.addInitScript({ path: join(ROOT, 'bot/clock.js') });
    await page.addInitScript({ path: join(ROOT, 'bot/brain.js') });
    await page.goto(HOST + '/?seed=3');
    await page.evaluate(() => __clock.advance(1000));
    const r = await page.evaluate((ms) => __bot.play(ms), 20 * 60000);
    console.log('iwtptg bot:', (r.t / 60000).toFixed(1), 'min,', r.clicks, 'clicks, next:', r.goal);
    await page.evaluate(() => { updateLocalStorage(); });
    return await page.evaluate(() => ({ g: localStorage.getItem('gameState'), p: localStorage.getItem('prestigeState') }));
  } finally { await b.close(); }
}

const raw = await makeSave();
const g = JSON.parse(raw.g);
// The generators fuelled (fuel x 10 a second, a fuel a second burned)
Object.assign(g.fuelGauge, { mind: 180, matter: 240, strength: 150, will: 60 });
for (const k of ['mind', 'matter', 'strength', 'will']) g.power[k] = g.fuelGauge[k] * 10;
for (const k of Object.keys(g.clickerStatus)) g.clickerStatus[k] = 'off';
g.ideas.strength = 4210.7;
g.ideas.will = 1350;
g.dusts.mentalize = 140;
g.ideas.purify = 12; // purifying each pays 10,000 Recursion
// The Facts log: a mix of facts, newest on top (the log is rebuilt in order)
const kinds = ['reify', 'pulverize', 'mentalize', 'want', 'pulverize', 'reify', 'purify', 'mentalize', 'reify', 'pulverize'];
const n0 = g.logCount - 23;
g.logEntries = Array.from({ length: 24 }, (_, i) => ({ id: kinds[i % kinds.length], count: n0 + i, active: true })).reverse();
g.collapsed = [];
const save = { g: JSON.stringify(g), p: raw.p };

await film('iwanttoplaythisgame', {
  url: HOST + '/',
  // the three columns grow with the window's height: 1600 x 900 at 2.4 is 3840 x 2160
  viewport: { width: 1600, height: 900 }, dsf: 2.4,
  async before(page, context) {
    await context.route('**/*', serve('iwtptg'));
    await context.addInitScript((s) => {
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.clear();
      localStorage.setItem('gameState', s.g);
      localStorage.setItem('prestigeState', s.p);
    }, save);
  },
}, async (h, page) => {
  await h.idle(3000);
  await h.skip(1.2);
  const fact = (k, kind = '') => `#log .content .logMessage.active${kind} >> nth=${k} >> .button.mentalize`;
  const step = async (sel, s, after = 0.06) => { await h.moveTo(sel, s); await h.click(); await h.wait(after); };

  await h.move(330, 300, 0.01);
  // Mentalize. Reify. Pulverize. Purify: a fact becomes an idea, the idea a
  // thing, the thing dust; then every impure idea is purified at once
  await step(fact(5), 0.3);
  await step('#ideas #impure .item.mentalize .button.reify', 0.36);
  await step('#things #impure .item.mentalize .button.pulverize', 0.36);
  await step('#ideas .header .button.purifyMax', 0.36, 0.7);
  // again, on a fact the purifying logged: the idea of purifying, reified;
  // then every impure thing pulverized at once into dust
  await step(fact(0, '.purify'), 0.45, 0.1);
  await step('#ideas #impure .item.purify .button.reify', 0.45, 0.1);
  await step('#things .header .button.pulverizeMax', 0.5, 0.6);
  await h.move(1250, 330, 0.5);
  await h.wait(0.4);
});
