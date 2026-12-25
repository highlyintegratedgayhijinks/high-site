// A Pale Eidolon: an isometric crawler through a white structure that is
// trying to remember people. Level 4's recital, rows of chairs and a piano
// drawn as worn tape: the white figure walks in, the barriers rise behind
// it, and it fights the dark things tidying the room away, baton swings,
// combos, a slam from the air, chips and screen shake.
//
// Played from the repo with its own server (node server.mjs, port 8770: the
// working tree, which is ahead of eidolon.hijinks.uno). The figure is driven
// by keys (WASD, J to swing, Space to jump), chosen frame by frame by a small
// bot that reads where the enemies are from window.game. dev.toggleGod keeps
// the figure standing; the title is passed with Enter and the run begins on
// level 4 with a fixed seed (game.newRun). Nothing is written anywhere: every
// non-GET request is refused, and the only remote hosts are the CDN and fonts.
//
// The harness launches Chromium without a GPU, and SwiftShader takes ~2 s a
// frame at 4K here; Chromium's launch is wrapped (this script only) to add
// the Metal flags the game's own headless checks use.
import { chromium } from 'playwright';
import { film } from './harness.mjs';

const launch = chromium.launch.bind(chromium);
chromium.launch = (o = {}) => launch({ ...o, args: [...(o.args || []), '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });

const SEED = +(process.env.SEED || 12345);
const DEPTH = +(process.env.DEPTH || 4);
const ROOM = +(process.env.ROOM || 7);
const SIDE = process.env.SIDE || 'auto';
const ZOOM = +(process.env.ZOOM || 40);
const blocked = [];

// Math.random seeded: the enemies' wobble and choices are the same every run.
const INIT = `(() => {
  let s = ${SEED} >>> 0;
  Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
})();`;

await film('eidolon', {
  url: 'http://127.0.0.1:8770/',
  viewport: { width: 1280, height: 720 }, dsf: 3, cursor: false,
  before: async (page, context) => {
    await context.addInitScript(INIT);
    await context.addInitScript(`window.__ZOOM = ${ZOOM};`);
    page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method())) blocked.push(r.method() + ' ' + r.url()); });
    await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  },
}, async (h, page) => {
  await page.keyboard.press('Enter');          // Begin
  await h.skip(0.5);
  await page.evaluate(([seed, depth]) => { game.newRun(seed, depth); window.dev.toggleGod(); }, [SEED, DEPTH]);
  for (let i = 0; i < 80 && await page.evaluate(() => game.riding); i++) await h.skip(0.25);
  await h.skip(2.5);                           // the level's caption fades
  // A doorway of the room (its middle one); he starts 1.2 tiles outside it.
  const door = await page.evaluate(([room, side]) => {
    const c = game.course, R = c.rooms[room], H = c.H, open = (x, z) => H[x]?.[z] !== undefined && H[x][z] < 1 && c.roomOf[x][z] === -1;
    const doors = [];
    for (let x = R.x0; x < R.x1; x++) { if (open(x, R.z0 - 1)) doors.push({ x, z: R.z0 - 1, dx: 0, dz: 1, s: 'n' }); if (open(x, R.z1)) doors.push({ x, z: R.z1, dx: 0, dz: -1, s: 's' }); }
    for (let z = R.z0; z < R.z1; z++) { if (open(R.x0 - 1, z)) doors.push({ x: R.x0 - 1, z, dx: 1, dz: 0, s: 'w' }); if (open(R.x1, z)) doors.push({ x: R.x1, z, dx: -1, dz: 0, s: 'e' }); }
    const list = doors.filter((d) => side === 'auto' || d.s === side);
    const d = list[Math.floor(list.length / 2)] || doors[0];
    return { ...d, all: doors.map((d) => d.s + d.x + ',' + d.z).join(' ') };
  }, [ROOM, SIDE]);
  console.log('door', door);
  await page.evaluate((d) => {
    const p = game.player.pos;
    p.set(d.x + 0.5 + d.dx * d.in, 0, d.z + 0.5 + d.dz * d.in);
    // the room seen already (as if looked into), so it doesn't pop in on film
    const R = game.course.rooms[d.room]; game.level.reveal(R.cx + 0.5, R.cz + 0.5);
    game.cam.focus.copy(p);
    // a closer look, as the mouse wheel gives (2 art px per notch)
    game.view.zoomBoost = +(window.__ZOOM ?? 40); game.view.updateZoom();
  }, { ...door, in: +(process.env.IN ?? -1.2), room: ROOM });

  // ---------- the bot: keys from where things are ----------
  const held = new Set();
  const hold = async (want) => {
    for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
  };
  // world direction -> screen keys (the camera's turn; see input.js poll)
  const keysFor = (wx, wz, az) => {
    const c = Math.cos(az), s = Math.sin(az);
    const sx = wx * c - wz * s, sy = -wx * s - wz * c;
    const a = Math.atan2(sy, sx), k = new Set();
    const oct = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8; // 0 right, 2 up
    if ([7, 0, 1].includes(oct)) k.add('KeyD');
    if ([1, 2, 3].includes(oct)) k.add('KeyW');
    if ([3, 4, 5].includes(oct)) k.add('KeyA');
    if ([5, 6, 7].includes(oct)) k.add('KeyS');
    return k;
  };
  const state = () => page.evaluate((room) => {
    const p = game.player.pos;
    const es = game.enemies.filter((e) => !e.dead && !e.gone).map((e) => ({ x: e.pos.x, z: e.pos.z, d: Math.hypot(e.pos.x - p.x, e.pos.z - p.z), room: e.room, type: e.type }));
    es.sort((a, b) => a.d - b.d);
    return { p: [p.x, p.y, p.z], az: game.cam.az, es, locked: game.rooms.locked };
  }, ROOM);

  if (process.env.PROBE) {
    await h.wait(0.1);
    await page.screenshot({ path: '/tmp/high-trailer/probe/eidolon-start.jpg', quality: 60 });
    return;
  }

  // Walking in from the first frame: already on the move before filming.
  await hold(keysFor(door.dx, door.dz, (await state()).az));
  for (let i = 0; i < +(process.env.LEAD || 2); i++) await h.skip(1 / 30);
  let lastSwing = -1, jumped = false, sinceIn = 0, clearedAt = -1, lastAlive = -1, wasIn = false;
  const TOTAL = +(process.env.SECS || 8.5);
  const t0 = h.t;
  while (h.t - t0 < TOTAL) {
    const s = await state();
    const t = h.t - t0;
    const want = new Set();
    const inRoom = s.locked === ROOM;
    if (inRoom) sinceIn += 1 / 30;
    if (inRoom !== wasIn) { console.log('t', t.toFixed(2), inRoom ? 'the room locks' : 'the room opens'); wasIn = inRoom; }
    const alive = s.es.filter((e) => e.room === ROOM).length;
    if (alive !== lastAlive) { console.log('t', t.toFixed(2), 'enemies in the room', alive, inRoom ? 'locked' : ''); lastAlive = alive; }
    const target = s.es.find((e) => e.room === ROOM);
    if (!target && inRoom === false && clearedAt < 0 && sinceIn > 0) clearedAt = t;
    if (clearedAt >= 0 && t - clearedAt > 1.6) break;
    if (!inRoom && sinceIn === 0 && t < 2.5) {
      for (const k of keysFor(door.dx, door.dz, s.az)) want.add(k);
    } else if (target) {
      const dx = target.x - s.p[0], dz = target.z - s.p[2];
      for (const k of keysFor(dx, dz, s.az)) want.add(k);
      const near = s.es.filter((e) => e.d < 2.2).length;
      // a slam from the air once, when two or more are close
      if (!jumped && near >= 2 && target.d < 1.6) {
        jumped = true; want.add('Space'); lastSwing = t + 0.25;
      } else if (target.d < 1.35 && t - lastSwing > 0.24) {
        want.add('KeyJ'); lastSwing = t;
      }
      if (lastSwing > t && t > lastSwing - 0.05) want.add('KeyJ'); // the slam's swing, in the air
    }
    // J and Space are taps: let go on the next frame
    for (const k of ['KeyJ', 'Space']) if (held.has(k) && want.has(k)) want.delete(k);
    await hold(want);
    await h.frame();
  }
  await hold(new Set());
  console.log('left alive', (await state()).es.filter((e) => e.room === ROOM).length);
});
console.log('non-GET requests blocked:', blocked.length ? blocked : 'none');
