// Draws the loop's frames in the lab page: the scene of scene.js, with the
// clouds drifting, the bows, the arrow, its trail and the birds posed per
// frame from sprites the game's Render drew (sheets/).
const { canvasOf, sky, ground, farTrees, nearTree, blit, at, maps, GAME_GROUND, cut, pixels, scaled, thinHalo } = window.LAB;
import { W, H, G, FAR } from '/clip/scene.js';

const B8 = [[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]];

// A rim on the outside only: the clear pixels within r of the game's ink
// that the outside reaches without crossing ink. The game's white halo (3 px
// wider lines, and a disc round an arrowhead) vanishes into a 1-bit sky; in
// the lab's cream it fills a bow's belly and rings an arrowhead like a moon.
// This keeps the outline round a bow or an arrow, nothing inside it.
function outsideHalo(pic, r) {
  const { w, h, px } = pic, ink = i => px[i] === 1;
  const outside = new Uint8Array(w * h), stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (outside[i] || ink(i)) continue;
    outside[i] = 1;
    const x = i % w, y = (i - x) / w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w);
    if (y < h - 1) stack.push(i + w);
  }
  const out = new Uint8Array(w * h).fill(2), R = Math.ceil(r);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (ink(i)) { out[i] = 1; continue; }
    if (!outside[i]) continue;
    near: for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const u = x + dx, v = y + dy;
      if (dx * dx + dy * dy <= r * r && u >= 0 && v >= 0 && u < w && v < h && ink(v * w + u)) { out[i] = 0; break near; }
    }
  }
  return { ...pic, px: out };
}

// cells: [{prefix, cell (size), sheet, index, ax, ay, rim}], the anchor
// relative to the cell's corner; rim: an outside rim of that radius instead
// of the game's halo (bows and arrows), or 0 to keep the game's (birds)
export async function loadSheets(cells) {
  const sheets = {};
  for (const c of cells) {
    const key = `${c.prefix}-${c.sheet}`;
    if (!sheets[key]) {
      const [ink, halo] = await Promise.all(['ink', 'halo'].map(p => pixels(`/clip/sheets/${key}-${p}.png`)));
      sheets[key] = { ink, halo };
    }
  }
  return cells.map(c => {
    const cols = Math.floor(400 / c.cell), x = (c.index % cols) * c.cell, y = Math.floor(c.index / cols) * c.cell;
    const s = sheets[`${c.prefix}-${c.sheet}`];
    const pic = cut(s.ink, s.halo, { x, y, w: c.cell, h: c.cell, ax: x + c.ax, ay: y + c.ay }, false);
    return c.rim ? outsideHalo(pic, c.rim) : pic;
  });
}

// the far clouds, behind the bows and the pillar, keep still; the two big
// near ones at the top, away from every bow, drift
function background(pics, m, s, near) {
  const buf = canvasOf(W, H);
  sky(buf, G, pics, s, false);
  blit(buf, pics['cloud-far-2'], 470, 70, m.cloud);
  blit(buf, pics['cloud-far-4'], 80, 96, m.cloud);
  blit(buf, pics['cloud-far-1'], 340, 120, m.cloud);
  blit(buf, pics['cloud-near-1'], -40 + near, -10, m.cloud);
  blit(buf, pics['cloud-near-3'], 500 + near, -26, m.cloud);
  return buf;
}

// f: {near, dissolve: 0..64 (of the start layer showing through), bows:
// [[spriteIndex, x, y]], dots: [[x, y]], arrow: [spriteIndex, x, y] | null,
// birds: [[spriteIndex, x, y]]}
export function frame(pics, sprites, s, f) {
  const m = maps(s, false), dy = G - GAME_GROUND;
  let buf = background(pics, m, s, f.near);
  if (f.dissolve > 0) {
    const start = background(pics, m, s, 0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (B8[y & 7][x & 7] < f.dissolve) { const i = (y * W + x) * 4; buf.d.set(start.d.subarray(i, i + 4), i); }
    }
  }
  farTrees(buf, G, pics, m, false, s, FAR);
  nearTree(buf, G, pics, m, 2, 118);
  nearTree(buf, G, pics, m, 1, 602);
  const rock = pics['rock-wall-3'];
  at(buf, rock, 374, rock.gy + dy, m.rock);
  ground(buf, G, m);
  // the bows (the big one last, in front, as the lab has it), then the trail
  // and the arrow over them, as the game draws them
  if (f.bare) return buf;   // checks: the scene with no sprites
  for (const [k, x, y, big] of f.bows) at(buf, sprites[k], x, y, big ? m.hero : m.bow);
  for (const [x, y] of f.dots) at(buf, pics['dot-10'], x, Math.round(y), m.bow);
  if (f.arrow) at(buf, sprites[f.arrow[0]], f.arrow[1], f.arrow[2], m.bow);
  for (const [k, x, y] of f.birds) at(buf, sprites[k], x, y, m.bird);
  return buf;
}

export const toPNG = (buf, k) => scaled(buf, k).toDataURL();
