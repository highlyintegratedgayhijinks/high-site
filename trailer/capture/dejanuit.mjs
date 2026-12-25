// Déjà Nuit: a whole night in the city, minute by minute. Half past midnight
// in Casino Royale on the Strip, the floor at its fullest: the man in the
// coat and hat walks in among the roulette tables and the row of lit slot
// machines, people crossing his way, and the camera swings round behind him
// at every turn. (The street outside reads too dark at trailer size, and the
// tables' and machines' own panels cover the floor, so he only walks.)
//
// Played from the repo (static modules: the toolbox's serve, on a free port,
// DEJANUIT_PORT, 8742 by default, since the project's own 8740 may be in use).
// The game's own test switches put him there: ?venue=Casino Royale&t=00:30
// (straight into the venue at that hour), &skip (no intro), &nosave&fresh
// (a lab's night: the browser's save is neither read nor written). He is
// walked with the keys (W, A/D to turn, Shift to run). The phone is put away
// with its own chevron, as a player would. Nothing is written anywhere:
// every non-GET request is refused, and there are no remote hosts.
//
// The harness launches Chromium without a GPU, and the city's shaders at 4K
// in SwiftShader take seconds a frame; Chromium's launch is wrapped (this
// script only) to add the Metal flags the game's own headless tools use.
import { chromium } from 'playwright';
import { film } from './harness.mjs';

const launch = chromium.launch.bind(chromium);
chromium.launch = (o = {}) => launch({ ...o, args: [...(o.args || []), '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });

const PORT = process.env.DEJANUIT_PORT || 8742;
const T = process.env.T || '00:30';
const blocked = [];

// [keys held, seconds]
const PLAN = JSON.parse(process.env.PLAN || JSON.stringify([
  [['KeyW'], 1.3],
  [['KeyW', 'KeyD'], 0.6],        // round to the row of slot machines
  [['KeyW'], 0.9],
  [['KeyW', 'KeyD'], 0.45],
  [['KeyW'], 1.2],
  [['KeyW', 'KeyA'], 0.5],
  [['KeyW'], 1.6],
]));

await film('dejanuit', {
  url: `http://127.0.0.1:${PORT}/?skip&nosave&fresh&venue=${encodeURIComponent('Casino Royale')}&t=${T}`,
  viewport: { width: 1280, height: 720 }, dsf: 3, cursor: false, settle: 3000,
  before: async (page) => {
    page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method())) blocked.push(r.method() + ' ' + r.url()); });
    await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  },
}, async (h, page) => {
  await h.idle(8000);
  await h.skip(7);                 // the title card fades, the room is built
  await h.idle(3000);
  // The phone away (its chevron), and full resolution: the game draws fewer
  // pixels when frames are slow, and the load before the clock was paused was.
  await page.evaluate(() => {
    document.querySelector('.ph-hide')?.click();
    const v = game.view; v.ad = null; v.scale = 1; v.resize(true);
  });
  await h.skip(1.5);
  const held = new Set();
  const hold = async (want) => {
    for (const k of [...held]) if (!want.includes(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
  };
  // already walking on the first frame
  await hold(PLAN[0][0]);
  await h.skip(0.4);
  for (const [keys, s] of PLAN) {
    await hold(keys);
    await h.wait(s);
    if (process.env.PROBE) await page.screenshot({ path: `/tmp/high-trailer/probe/dn-plan-${h.frames}.jpg`, quality: 50, scale: 'css' });
  }
  await hold([]);
});
console.log('non-GET requests blocked:', blocked.length ? blocked : 'none');
