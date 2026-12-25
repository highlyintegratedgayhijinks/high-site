// Keydraw: draws HIGH, letter by letter in the studio's colours, the way the
// app is played: the on-screen keyboard (a 7 x 3 block of keys over the
// grid) moves block by block with the arrows, letters light their cells,
// Space steps the colour. Nothing is saved or shared (no Enter, no \).
import { film } from './harness.mjs';

const ROWS = ['qwertyu', 'asdfghj', 'zxcvbnm'];
const COLORS = ['white', 'black', 'red', 'green', 'blue', 'yellow', 'cyan', 'fuchsia'];
// 6 rows tall, from grid row 6 (block rows 2 and 3); [col, bitmap, colour]
const LETTERS = [
  [2, ['X...X', 'X...X', 'XXXXX', 'XXXXX', 'X...X', 'X...X'], 'cyan'],
  [8, ['.X.', '...', 'XX.', '.X.', '.X.', 'XXX'], 'red'],
  [12, ['.XXXX', 'X....', 'X..XX', 'X...X', 'X...X', '.XXX.'], 'fuchsia'],
  [18, ['X...X', 'X...X', 'XXXXX', 'XXXXX', 'X...X', 'X...X'], 'cyan'],
];
const cells = []; // [col, row, colour]
for (const [c0, bm, col] of LETTERS) bm.forEach((line, r) => [...line].forEach((ch, c) => { if (ch === 'X') cells.push([c0 + c, 6 + r, col]); }));

await film('keydraw', { url: 'https://keydraw.hijinks.uno/', cursor: false, viewport: { width: 1280, height: 720 }, dsf: 3 }, async (h, page) => {
  await h.wait(0.4);
  let color = 0, bx = 0, by = 0;
  const go = async (x, y) => {
    while (by < y) { await h.key('ArrowDown', 0.1); by++; }
    while (bx < x) { await h.key('ArrowRight', 0.1); bx++; }
    while (bx > x) { await h.key('ArrowLeft', 0.1); bx--; }
  };
  const order = [[0, 2], [1, 2], [2, 2], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3]];
  for (const [x, y] of order) {
    await go(x, y);
    const here = cells.filter(([c, r]) => Math.floor(c / 7) === x && Math.floor(r / 3) === y);
    for (const want of [...new Set(here.map((c) => c[2]))]) {
      const k = COLORS.indexOf(want);
      while (color !== k) { await page.keyboard.press(' '); color = (color + 1) % COLORS.length; }
      await h.wait(0.05);
      for (const [c, r] of here.filter((c) => c[2] === want)) await h.type(ROWS[r % 3][c % 7], 0.04);
    }
  }
  // the keyboard steps away so the word shows whole
  await h.key('ArrowDown', 0.1);
  await h.key('ArrowDown', 0.1);
  await h.wait(1.5);
});
