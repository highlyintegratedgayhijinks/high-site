// Worldr: the graph of a world. The cursor takes hold of a character, drags
// it, and the web of people, places and factions relaxes around it; then a
// click on another character opens their sheet, portrait and all.
//
// worldr.net keeps worlds in the browser (IndexedDB), and the two example
// worlds ship with the app, so nothing here touches a server. Even so, every
// request that is not a GET or HEAD is refused and logged (the only ones the
// site makes are analytics beacons).
import { film } from './harness.mjs';

const WORLD = 'examplos_drift';
const blocked = [];

// The graph is Cytoscape on a canvas, so its nodes have no boxes; the app
// leaves a hook (window.__WORLDR_GRAPH_HOOK__) that hands a test the instance.
// Math.random is seeded so the opening layout is the same every run.
const INIT = `
(() => {
  let s = 0x2f6b1d3 >>> 0;
  Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.__WORLDR_GRAPH_HOOK__ = (cy) => { window.__cy = cy; };
})();`;

// The relax layout (cose-bilkent) sometimes throws "Invalid array length"
// from inside a timer. In a browser that is a logged error and nothing more,
// but on a paused Playwright clock every timer fires inside clock.runFor,
// which rethrows it and ends the run. So timer and frame callbacks are run
// inside a try. This has to wrap the clock's fakes, so it is added after the
// clock is installed and the page is loaded again (see the script).
const GUARD = `
(() => {
  for (const name of ['setTimeout', 'setInterval', 'requestAnimationFrame']) {
    const orig = window[name];
    if (!orig || orig.__guarded) continue;
    const g = function (cb, ...rest) {
      if (typeof cb !== 'function') return orig.call(this, cb, ...rest);
      return orig.call(this, function (...a) { try { return cb.apply(this, a); } catch (e) { console.warn('[guard]', e && e.message); } }, ...rest);
    };
    g.__guarded = true;
    window[name] = g;
  }
})();`;

// The harness defines window.__sync (CSS animations and videos on our clock)
// once, after its own load; the reload loses it, so it is defined again.
const defineSync = (page) => page.evaluate(() => {
  const t0 = new Map();
  window.__sync = async (t) => {
    for (const a of document.getAnimations()) {
      if (!t0.has(a)) t0.set(a, t);
      try { a.pause(); a.currentTime = Math.max(0, (t - t0.get(a)) * 1000); } catch {}
    }
  };
});

const nodeAt = (page, label) => page.evaluate((label) => {
  const cy = window.__cy;
  const n = cy.nodes().filter((n) => (n.data('label') || n.data('name') || '') === label)[0];
  if (!n) return null;
  const r = cy.container().getBoundingClientRect();
  const p = n.renderedPosition();
  return [r.x + p.x, r.y + p.y];
}, label);

const shoot = () => film('worldr', {
  url: `https://worldr.net/worlds/${WORLD}/world/graph`,
  viewport: { width: 1440, height: 810 }, dsf: 8 / 3, colorScheme: 'dark',
  before: async (page, context) => {
    await context.addInitScript(INIT);
    page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method())) blocked.push(r.method() + ' ' + r.url()); });
    await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  },
}, async (h, page) => {
  await page.context().addInitScript(GUARD);
  await page.reload({ waitUntil: 'load' });
  await h.idle(8000);          // portraits
  await h.skip(2);
  await h.idle(2000);
  if (!(await page.evaluate(() => window.setTimeout.__guarded && window.requestAnimationFrame.__guarded))) throw new Error('timer guard not in place');
  await defineSync(page);
  if (process.env.PROBE) {
    console.log(await page.evaluate(() => window.__cy.nodes().map((n) => { const r = window.__cy.container().getBoundingClientRect(); const p = n.renderedPosition(); return [n.data('label') || n.data('name'), Math.round(r.x + p.x), Math.round(r.y + p.y)]; }).filter((n) => n[0])));
    await page.screenshot({ path: '/tmp/high-trailer/p3/worldr-probe.png' });
    return;
  }
  const drag = async (x, y, s) => {
    // the harness's move() glides the real mouse too, so a held button drags
    await page.mouse.down();
    await h.wait(0.08);
    await h.move(x, y, s);
    await h.wait(0.08);
    await page.mouse.up();
  };
  // The app refits the graph on every elements pass unless the user has aimed
  // the view (by wheel or pan); our push-in is not a gesture it can see, so a
  // zero wheel tells it the framing is ours and opening a sheet keeps it.
  await page.evaluate(() => window.__cy.container().dispatchEvent(new WheelEvent('wheel', { deltaY: 0, bubbles: true })));
  // Open and close a sheet once, unfilmed, so the sheet's code and portraits
  // are loaded and the one we film opens whole on its first frame.
  await page.evaluate(() => window.__cy.nodes().filter((n) => n.data('label') === 'Placeholder Jones').emit('tap'));
  await h.idle(4000);
  await h.skip(1);
  await page.keyboard.press('Escape');
  await h.skip(1);
  await h.idle(2000);

  // Playwright's installed clock still flows in real time between frames, so
  // a slow screenshot would let the relax layout and the sheet's entrance run
  // ahead unfilmed. Pause it: from here time moves only when a frame is shot.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500));

  // The film opens on the whole world and pushes in, while the cursor heads
  // for an empty patch of canvas beside Placeholder Jones; it then grabs the
  // canvas and pans him toward the middle, and clicks him. Cytoscape's
  // viewport is set frame by frame (zoom and pan), so the push is smooth.
  // (Dragging a node instead makes the app re-run its relax layout on
  // release, which jumps the whole graph in one frame.)
  const plan = await page.evaluate(() => {
    const cy = window.__cy;
    const pj = cy.nodes().filter((n) => n.data('label') === 'Placeholder Jones')[0];
    // the push-in brings him to the lower right; the pan then carries him in
    const m = pj.position();
    const z0 = cy.zoom(), pan0 = cy.pan();
    const W = cy.width(), H = cy.height();
    const r0 = { x: pan0.x + z0 * m.x, y: pan0.y + z0 * m.y };
    const z1 = z0 * 1.9, r1 = { x: W * 0.68, y: H * 0.7 };
    window.__view = (e) => {
      const z = z0 + (z1 - z0) * e;
      const rx = r0.x + (r1.x - r0.x) * e, ry = r0.y + (r1.y - r0.y) * e;
      cy.viewport({ zoom: z, pan: { x: rx - z * m.x, y: ry - z * m.y } });
    };
    // where things are once pushed in, in rendered (container) coordinates
    const at = (p) => ({ x: r1.x + z1 * (p.x - m.x), y: r1.y + z1 * (p.y - m.y) });
    // every node's box, its label included: a press on a label grabs the node
    const boxes = cy.nodes().map((n) => { const b = n.boundingBox({ includeLabels: true }); const a = at({ x: b.x1, y: b.y1 }), c = at({ x: b.x2, y: b.y2 }); return [a.x - 16, a.y - 16, c.x + 16, c.y + 16]; });
    const edges = cy.edges().map((e) => [at(e.source().position()), at(e.target().position())]);
    const segDist = (p, [a, b]) => {
      const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
      return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
    };
    const P = at(pj.position());
    let best = null;
    for (let dy = -160; dy <= 160; dy += 8) for (let dx = -200; dx <= 200; dx += 8) {
      const q = { x: P.x + dx, y: P.y + dy };
      if (q.x < 40 || q.y < 120 || q.x > W - 40 || q.y > H - 40) continue;
      if (boxes.some(([x1, y1, x2, y2]) => q.x > x1 && q.x < x2 && q.y > y1 && q.y < y2)) continue;
      if (Math.min(...edges.map((e) => segDist(q, e))) < 16) continue;
      const score = Math.hypot(dx, dy);
      if (!best || score < best.score) best = { ...q, score };
    }
    const box = cy.container().getBoundingClientRect();
    const target = { x: W * 0.36, y: H * 0.52 };
    return { ox: box.x, oy: box.y, P, S: best, D: { x: target.x - P.x, y: target.y - P.y } };
  });
  if (!plan.S) throw new Error('no empty canvas near Placeholder Jones');
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const S = [plan.ox + plan.S.x, plan.oy + plan.S.y];
  let [cx, cy0] = [560, 720];
  await h.move(cx, cy0, 0.01);
  const N = Math.round(1.2 * 30);
  for (let k = 1; k <= N; k++) {
    await page.evaluate((e) => window.__view(e), ease(k / N));
    const c = ease(Math.min(1, (k / N) * 1.1));
    await h.move(cx + (S[0] - cx) * c, cy0 + (S[1] - cy0) * c, 1 / 30);
  }
  // grab the canvas and pan
  await page.mouse.down();
  await h.wait(0.07);
  await h.move(S[0] + plan.D.x, S[1] + plan.D.y, 0.9);
  await h.wait(0.07);
  await page.mouse.up();
  const [px, py] = await nodeAt(page, 'Placeholder Jones');
  await h.move(px, py, 0.45);
  await page.mouse.down();
  await h.frame();
  await page.mouse.up();
  await h.idle(3000);
  await h.wait(3.4);
});
// Cytoscape's relax layout now and then throws "Invalid array length" from a
// timer, which surfaces from the clock as a failed run; a fresh run is fine.
for (let tries = 1; ; tries++) {
  try { await shoot(); break; } catch (e) {
    if (tries >= 4) throw e;
    console.error('worldr: run', tries, 'failed (' + String(e.message).split('\n')[0] + '), again');
  }
}
console.log('non-GET requests blocked:', blocked.length ? blocked : 'none');
