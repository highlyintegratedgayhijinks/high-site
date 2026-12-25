// Burglarize: one break-in, played. The game runs locally (its own dev server,
// default http://localhost:5298/, since its usual 5199 may be in use), with a
// fixed career so every run plays the same night. The heist is driven the way
// the repo's own playthrough test drives it (scripts/playthrough.mjs): each
// frame a bot reads the mission and holds W A S D, presses E to open, search,
// take and pick, all on the harness's paused clock.
//
// Every request to a host other than localhost is aborted (the game makes
// none; nothing can reach production or analytics).
//
//   SURVEY=1  plays without filming, a still a second to /tmp/high-trailer/burglarize/survey
//   FROM=s    starts filming s seconds into the heist (found with SURVEY)
import { film } from './harness.mjs';
import { mkdirSync } from 'node:fs';

const URL = process.env.URL || 'http://localhost:5298/';
const SEED = Number(process.env.SEED || 7);
const PICK = Number(process.env.PICK || 0);
const SURVEY = process.env.SURVEY;
const FROM = Number(process.env.FROM || 0);
const LEN = Number(process.env.LEN || 7.5);
const blocked = [];

// One step of the playthrough's bot, in the page: what to hold or press now.
const STEP = (late) => {
  const m = window.burglarize.heist?.m;
  if (!m || m.status !== 'active') return { over: true };
  if (m.tumbler) { const g = m.tumbler; return { lock: true, hit: g.cooldown <= 0 && Math.abs(g.pos + g.dir * g.speed * 0.03 - g.zone) < g.width * 0.4 }; }
  if (m.action) return { wait: true };
  const p = m.player, f = m.focus, t = [Math.floor(p.x), Math.floor(p.y)];
  const prop = f?.prop && m.states[f.prop.id], leaving = late || m.bag.length >= 4 || m.spotted || m.police;
  if (!leaving && prop?.searched && prop.items.length && !f.primary?.blocked) return { press: 'e', taking: true };
  const search = new Set(['nightstand', 'dresser', 'wardrobe', 'desk', 'bookshelf', 'sideboard', 'counter', 'washbasin', 'coatRack', 'tvStand', 'coffeeTable']);
  const left = leaving ? [] : m.target.props.filter((q) => search.has(q.kind) && !m.states[q.id].searched);
  const goals = left.length ? left : m.target.props.filter((q) => q.kind === 'stairs');
  const paths = goals.flatMap((q) => m.grid.accessTiles(q).map((a) => ({ q, path: m.grid.path(t, a, 'all') }))).filter((o) => o.path).sort((a, b) => a.path.length - b.path.length);
  if (!paths.length) return { none: true };
  const { q, path } = paths[0];
  const go = (dx, dy) => { const [sx, sy] = window.burglarize.heist.unsteer(dx, dy); return { dx: sx, dy: sy }; };
  if (path.length === 1) return f?.prop === q ? { press: 'e' } : go(q.x + q.w / 2 - p.x, q.y + q.d / 2 - p.y);
  const n = path[1], e = m.grid.edge(t[0], t[1], n[0] - t[0], n[1] - t[1]);
  if (e >= 2 && !m.doors[e - 2].open && f?.door?.id === e - 2) return { press: 'e' };
  return go(n[0] + 0.5 - p.x, n[1] + 0.5 - p.y);
};

const STATE = () => {
  const m = window.burglarize.heist?.m;
  if (!m) return null;
  return { t: +m.elapsed.toFixed(1), st: m.status, bag: m.bag.length, spotted: m.spotted, police: !!m.police, lock: !!m.tumbler, act: m.action?.label || '',
    res: m.residents.map((r) => r.state + (r.dog ? '(dog)' : '') + ':' + r.detect.toFixed(2)).join(' ') };
};

await film('burglarize', {
  url: URL, viewport: { width: 1280, height: 720 }, dsf: Number(process.env.DSF || 3), cursor: false, colorScheme: 'dark',
  before: async (page, context) => {
    await context.route('**/*', (r) => {
      const req = r.request(), host = new globalThis.URL(req.url()).hostname;
      if (host === 'localhost' || host === '127.0.0.1') return r.continue();
      blocked.push(req.method() + ' ' + req.url());
      return r.abort();
    });
  },
}, async (h, page) => {
  const tap = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) throw new Error('no ' + sel); e.click(); }, sel);
  const until = async (fn, s = 10) => { for (let i = 0; i < s * 10; i++) { if (await page.evaluate(fn)) return; await h.skip(0.1); } throw new Error('timed out: ' + fn); };
  // The Play gate, the ident (a key skips it), the title.
  await until(() => !!document.querySelector('.gate-play'));
  await tap('.gate-play');
  await h.skip(0.3);
  await page.keyboard.press('Space');
  await until(() => !!document.querySelector('.go'));
  await tap('.go');
  await h.skip(0.5);
  // A fixed career with picks packed and one job behind it (so no first-night help).
  await page.evaluate(async (seed) => {
    const m = await import('/src/meta/campaign.ts');
    const c = m.newCampaign(seed);
    c.money += 5000;
    m.buy(c, 'picks');
    c.stats.jobs = 1;
    window.burglarize.campaign = c;
    window.burglarize.show();
  }, SEED);
  await h.skip(1);
  if (process.env.INFO) {
    console.log(await page.evaluate(async () => {
      const m = await import('/src/meta/campaign.ts');
      const out = [];
      for (let tier = 0; tier <= 3; tier++) for (let seed = 1; seed <= 30; seed++) {
        const t = m.targetOf({ seed, tier });
        out.push([tier, seed, t.layout.rooms.length, t.residents.map((r) => r.kind[0] + ':' + r.schedule).join(','), t.props.length].join(' '));
      }
      return out.join('\n');
    }));
    await h.frame();
    return;
  }
  // The answering machine plays on coming home: stop the tape.
  if (await page.evaluate(() => !!document.querySelector('.am'))) { await page.keyboard.press('Escape'); await h.skip(0.5); }
  if (process.env.TIER) await page.evaluate(([seed, tier]) => { const o = window.burglarize.campaign.targets[0]; o.seed = seed; o.tier = tier; }, [Number(process.env.TSEED), Number(process.env.TIER)]);
  await page.evaluate((i) => { const a = window.burglarize; a.picked = i; a.breakIn(); }, PICK);
  await until(() => !!document.querySelector('.scene'));
  await page.keyboard.press('c');

  let held = new Set();
  const hold = async (keys) => {
    for (const k of held) if (!keys.has(k)) await page.keyboard.up(k);
    for (const k of keys) if (!held.has(k)) await page.keyboard.down(k);
    held = keys;
  };
  // One thirtieth of a second of play: the bot acts, then the clock moves
  // (filmed or not).
  const play = async (filmed) => {
    const step = await page.evaluate(STEP, false);
    if (step.over || step.none) return false;
    if (step.lock) { await hold(new Set()); if (step.hit) await page.keyboard.press('e'); }
    else if (step.wait) await hold(new Set());
    else if (step.press) { await hold(new Set()); await page.keyboard.press(step.press); }
    else {
      const keys = new Set(), big = Math.max(Math.abs(step.dx), Math.abs(step.dy));
      const x = Math.abs(step.dx) > Math.max(0.12, big * 0.4) ? Math.sign(step.dx) : 0, y = Math.abs(step.dy) > Math.max(0.12, big * 0.4) ? Math.sign(step.dy) : 0;
      if (x > 0) keys.add('d'); if (x < 0) keys.add('a'); if (y > 0) keys.add('s'); if (y < 0) keys.add('w');
      await hold(keys);
    }
    if (filmed) await h.frame(); else await h.skip(1 / 30);
    return true;
  };

  if (SURVEY) {
    const dir = '/tmp/high-trailer/burglarize/survey';
    mkdirSync(dir, { recursive: true });
    for (let k = 0; k < 30 * Number(SURVEY === '1' ? 150 : SURVEY); k++) {
      if (!(await play(false))) { console.log('over at', k / 30, JSON.stringify(await page.evaluate(STATE))); break; }
      if (k % 30 === 0) {
        console.log(k / 30, JSON.stringify(await page.evaluate(STATE)));
        await page.screenshot({ path: `${dir}/${String(k / 30).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
      }
    }
    await h.frame();
    return;
  }
  for (let k = 0; k < FROM * 30; k++) if (!(await play(false))) throw new Error('the night ended before ' + FROM);
  for (let k = 0; k < LEN * 30; k++) if (!(await play(true))) break;
  console.log('ends', JSON.stringify(await page.evaluate(STATE)));
});
console.log('remote requests blocked:', blocked.length ? blocked : 'none');
