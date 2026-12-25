// Films a product in headless Chromium, frame by frame, on our clock:
// out/captures/<id>/0000.jpg … (3840 x 2160 at the default 1920 x 1080 CSS
// and dsf 2), then out/captures/<id>.mp4 (the same, H.264, near lossless) to
// cut from, and out/captures/<id>-preview.mp4 (1080p) to look at.
//
// A product's script is a file next to this one, <id>.mjs:
//
//   import { film } from './harness.mjs';
//   await film('keydraw', { url: 'https://keydraw.hijinks.uno/' }, async (h, page) => {
//     await h.wait(0.5);
//     await h.moveTo('#start', 0.6);   // the cursor glides there, 0.6 s
//     await h.click();
//     await h.type('hello', 0.12);     // a key every 0.12 s
//     await h.wait(1);
//   });
//
// Time only moves when a frame is filmed: h.wait/move/type/scroll each film
// the frames they take. Playwright's clock drives the page's timers, rAF and
// performance.now; every CSS animation and transition is set to our time;
// videos in the page are seeked to it. So the film is smooth at 30 fps
// however slow the capture, and the same every run. The network still runs on
// real time: h.idle() waits (in real time, filming nothing) for it.
//
// A cursor is drawn on the page (headless has none) wherever h moves the
// mouse; { cursor: false } hides it.
import { chromium } from 'playwright';
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const FPS = 30;

const CURSOR = `
(() => {
  const mk = () => {
    if (document.getElementById('__cur') || !document.body) return;
    const c = document.createElement('div');
    c.id = '__cur';
    c.innerHTML = '<svg width="26" height="34" viewBox="0 0 26 34"><path d="M2 2 L2 27 L8.5 21 L13 31 L17.5 29 L13 19.5 L22 19.5 Z" fill="#111" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>';
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform-origin:2px 2px;display:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))';
    document.body.append(c);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mk); else mk();
  window.__curAt = (x, y, down) => {
    mk();
    const c = document.getElementById('__cur');
    if (!c) return;
    c.style.display = 'block';
    c.style.transform = 'translate(' + (x - 2) + 'px,' + (y - 2) + 'px) scale(' + (down ? 0.85 : 1) + ')';
  };
})();`;

export async function film(id, opts, script) {
  const {
    url, viewport = { width: 1920, height: 1080 }, dsf = 2, cursor = true,
    start = new Date('2026-12-22T15:00:00Z'), before, settle = 1500, quality = 92,
  } = opts;
  const dir = join(here, '..', 'out', 'captures', id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  let n = 0;
  try {
    const context = await browser.newContext({ viewport, deviceScaleFactor: dsf, colorScheme: opts.colorScheme ?? 'light', locale: opts.locale ?? 'en-US' });
    if (cursor) await context.addInitScript(CURSOR);
    const page = await context.newPage();
    page.on('pageerror', (e) => console.error(id, 'pageerror', e.message));
    if (before) await before(page, context);
    await page.clock.install({ time: start });
    if (url) await page.goto(url, { waitUntil: 'load' });
    try { await page.waitForLoadState('networkidle', { timeout: 15000 }); } catch {}
    await page.clock.runFor(settle);
    // install() alone lets page time keep flowing with the wall clock between
    // frames, and a 4K screenshot takes ~0.2 s: timers and rAF would run ~10x
    // faster than the film. Paused, page time moves only by runFor, a frame
    // at a time.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1));
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => {
      const t0 = new Map();
      window.__sync = async (t) => {
        for (const a of document.getAnimations()) {
          if (!t0.has(a)) t0.set(a, t);
          try { a.pause(); a.currentTime = Math.max(0, (t - t0.get(a)) * 1000); } catch {}
        }
        const vs = [...document.querySelectorAll('video')].filter((v) => v.offsetWidth && v.readyState >= 1);
        await Promise.all(vs.map((v) => new Promise((ok) => {
          v.pause();
          const want = t % (v.duration || 1);
          if (Math.abs(v.currentTime - want) < 1e-3) return ok();
          const tm = setTimeout(ok, 3000);
          v.addEventListener('seeked', () => { clearTimeout(tm); ok(); }, { once: true });
          v.currentTime = want;
        })));
      };
    });

    let t = 0, mx = viewport.width * 0.62, my = viewport.height * 0.7, down = false;
    const shoot = async () => {
      for (let tries = 0; ; tries++) {
        try {
          await page.screenshot({ path: join(dir, String(n).padStart(4, '0') + '.jpg'), type: 'jpeg', quality });
          break;
        } catch (e) {
          if (tries > 10) throw e;
          await new Promise((r) => setTimeout(r, 400));
        }
      }
      n++;
    };
    const frame = async () => {
      await page.clock.runFor(1000 / FPS);
      t += 1 / FPS;
      try { await page.evaluate((t) => window.__sync && window.__sync(t), t); } catch {}
      if (cursor && h.cursorShown) { try { await page.evaluate(([x, y, d]) => window.__curAt && window.__curAt(x, y, d), [mx, my, down]); } catch {} }
      await shoot();
    };
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const center = async (sel) => {
      const b = await page.locator(sel).first().boundingBox();
      if (!b) throw new Error('no box for ' + sel);
      return [b.x + b.width / 2, b.y + b.height / 2];
    };
    const h = {
      cursorShown: false,
      get t() { return t; },
      get frames() { return n; },
      frame,
      /** film s seconds */
      async wait(s) { for (let k = Math.round(s * FPS); k > 0; k--) await frame(); },
      /** glide the mouse to (x, y) over s seconds */
      async move(x, y, s = 0.6) {
        h.cursorShown = true;
        const x0 = mx, y0 = my, k1 = Math.max(1, Math.round(s * FPS));
        for (let k = 1; k <= k1; k++) {
          const e = ease(k / k1);
          mx = x0 + (x - x0) * e; my = y0 + (y - y0) * e;
          await page.mouse.move(mx, my);
          await frame();
        }
      },
      /** glide to an element's middle (plus dx, dy) */
      async moveTo(sel, s = 0.6, dx = 0, dy = 0) { const [x, y] = await center(sel); await h.move(x + dx, y + dy, s); },
      /** click where the mouse is (the cursor dips for a few frames) */
      async click() {
        h.cursorShown = true;
        down = true; await page.mouse.down(); await frame(); await frame();
        down = false; await page.mouse.up(); await frame();
      },
      /** type, a key every `every` seconds */
      async type(text, every = 0.1) {
        for (const ch of text) { await page.keyboard.type(ch); await h.wait(every); }
      },
      /** press a key (e.g. 'Enter', 'ArrowLeft'), then film `after` seconds */
      async key(k, after = 0.1) { await page.keyboard.press(k); await h.wait(after); },
      /** scroll the page by dy over s seconds (smoothly, by wheel) */
      async scroll(dy, s = 1) {
        const k1 = Math.max(1, Math.round(s * FPS));
        let done = 0;
        for (let k = 1; k <= k1; k++) {
          const want = Math.round(dy * ease(k / k1));
          await page.mouse.wheel(0, want - done);
          done = want;
          await frame();
        }
      },
      /** wait in real time, filming nothing (for the network) */
      async idle(ms = 4000) { try { await page.waitForLoadState('networkidle', { timeout: ms }); } catch {} },
      /** advance the page's clock without filming (skip ahead) */
      async skip(s) { await page.clock.runFor(s * 1000); t += s; },
    };
    await script(h, page);
    console.log(id, n, 'frames', (n / FPS).toFixed(2) + 's');
  } finally {
    await browser.close();
  }
  const enc = (out, vf, crf) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', join(dir, '%04d.jpg'),
    '-vf', vf + ',format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf), '-movflags', '+faststart', out]);
  enc(join(dir, '..', id + '.mp4'), 'scale=trunc(iw/2)*2:trunc(ih/2)*2', 12);
  enc(join(dir, '..', id + '-preview.mp4'), 'scale=1920:-2', 20);
  return n;
}
