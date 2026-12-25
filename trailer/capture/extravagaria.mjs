// Extravagaria: the dashboard of daily word puzzles, then today's Wordoku
// (a sudoku whose nine symbols are the letters of a word), played by hand:
// the cursor picks a cell, then a letter from the bar under the grid, and
// fills a whole row with the right letters (solved here, from today's grid).
//
// Nothing reaches the server: a guest's Wordoku lives in localStorage, and
// every non-GET request (Sentry, RUM, game attempts) is aborted anyway. The
// row is never the last one, so the puzzle is never completed or submitted.
import { film } from './harness.mjs';

const WRITE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Plain backtracking sudoku over 0..8; grid is 81 numbers, -1 for empty.
function solve(g) {
  const ok = (i, v) => {
    const r = Math.floor(i / 9), c = i % 9, br = r - (r % 3), bc = c - (c % 3);
    for (let k = 0; k < 9; k++) {
      if (g[r * 9 + k] === v || g[k * 9 + c] === v) return false;
      if (g[(br + Math.floor(k / 3)) * 9 + bc + (k % 3)] === v) return false;
    }
    return true;
  };
  const go = () => {
    const i = g.indexOf(-1);
    if (i < 0) return true;
    for (let v = 0; v < 9; v++) if (ok(i, v)) { g[i] = v; if (go()) return true; g[i] = -1; }
    return false;
  };
  return go() ? g : null;
}

await film('extravagaria', {
  url: 'https://www.extravagaria.net/dashboard',
  viewport: { width: 1280, height: 720 }, dsf: 3,
  before: async (page, context) => {
    await context.route('**/*', (r) => (WRITE.has(r.request().method()) ? r.abort() : r.continue()));
    page.on('request', (r) => { if (WRITE.has(r.method())) console.log('blocked', r.method(), r.url().slice(0, 100)); });
  },
}, async (h, page) => {
  // The harness's clock.install lets page time flow in real time between
  // frames too (a 4K screenshot takes ~0.2 s), so timers ran ~10x fast on
  // film. Pausing it leaves the frames (runFor) as the only thing moving it.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1));
  // the dashboard: seven puzzles; glide to Wordoku and open it
  const card = page.locator('a[href$="/paroloku/en"]').filter({ hasText: 'Wordoku' }).last();
  const b = await card.boundingBox();
  await h.move(1180, 600, 0.01);
  await h.wait(0.2);
  await h.move(b.x + b.width * 0.5, b.y + b.height * 0.55, 0.75);
  // click by hand: film the press, not the empty page the navigation passes through
  await page.mouse.down(); await h.frame(); await h.frame(); await page.mouse.up();
  await page.waitForURL('**/paroloku/en');
  await page.locator('main .grid.grid-cols-9 > button span').first().waitFor();
  await h.idle(4000);
  await h.skip(1.2); // past the grid's pop-in, so no frame shows it empty
  await h.wait(0.2);

  // read today's grid and the word's letters, and solve it
  const { cells, letters } = await page.evaluate(() => {
    const box = (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const grid = document.querySelector('main .grid.grid-cols-9');
    const cells = [...grid.children].map((e) => ({ t: e.innerText.trim(), at: box(e) }));
    const letters = [...document.querySelectorAll('main button')]
      .filter((e) => !grid.contains(e) && /^[A-Z]$/.test(e.innerText.trim()))
      .map((e) => ({ t: e.innerText.trim(), at: box(e) }));
    return { cells, letters };
  });
  const word = letters.map((l) => l.t);
  const sol = solve(cells.map((c) => (c.t ? word.indexOf(c.t) : -1)));
  if (!sol) throw new Error('no solution for ' + cells.map((c) => c.t || '.').join(''));

  // the lower row (of rows 5..8) with the most blanks, filled left to right
  let row = 8, most = -1;
  for (let r = 5; r < 9; r++) {
    const n = cells.slice(r * 9, r * 9 + 9).filter((c) => !c.t).length;
    if (n > most) { most = n; row = r; }
  }
  for (let c = 0; c < 9; c++) {
    const i = row * 9 + c;
    if (cells[i].t) continue;
    await h.move(...cells[i].at, 0.22);
    await h.click();
    const l = letters[sol[i]];
    await h.move(l.at[0], l.at[1] + 4, 0.25);
    await h.click();
  }
  await h.move(cells[row * 9 + 8].at[0] + 150, cells[row * 9 + 8].at[1] - 120, 0.7);
  await h.wait(0.6);
});
