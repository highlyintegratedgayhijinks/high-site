// The flying-pigs crowd (flying-pigs.js, the game's own renderer) set flying:
// each pig a still sprite drawn once (as drawCrowd draws it), moved along its
// heading (bottom right, 2:1) by whole device pixels so nothing re-rasterises,
// wrapping round when it has left the picture so the loop is seamless.
// Frame 0 is drawCrowd's picture, pixel for pixel (same order: all trails, then
// the pigs smallest first).
import * as THREE from 'three';
import { PixelView } from '../../js/view.js';
import { buildPig, P } from '../../js/pig.js';
import { light } from '../../js/look.js';
import { ITEM } from '../../js/shapes.js';

const TRAILS = ['#ffffff', '#ff5f98', '#ffffff'];
const FADE = [1, 0.7, 0.45, 0.22];
const LINE_REF = 22 * ITEM, REST = -0.6;
const C45 = Math.SQRT1_2, S30 = 0.5, C30 = Math.sqrt(3) / 2;
const proj = ([x, y, z]) => [(x - z) * C45, (x + z) * C45 * S30 - y * C30];

// flying-pigs.js's trail, with an opacity for the whole pig and a fade at the picture's left edge.
function trail(img, Wd, [sx, sy], [ex, ey], width, hex, alpha = 1, band = 0) {
  const col = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const dx = ex - sx, dy = ey - sy, L2 = dx * dx + dy * dy, hw = width / 2;
  const x0 = Math.floor(Math.min(sx, ex) - hw), x1 = Math.ceil(Math.max(sx, ex) + hw);
  const y0 = Math.floor(Math.min(sy, ey) - hw), y1 = Math.ceil(Math.max(sy, ey) + hw);
  const d = img.data, Hd = img.height;
  for (let y = Math.max(0, y0); y <= Math.min(Hd - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(Wd - 1, x1); x++) {
      const px = x + 0.5, py = y + 0.5;
      const t = Math.max(0, Math.min(1, ((px - sx) * dx + (py - sy) * dy) / L2));
      if (Math.hypot(px - (sx + dx * t), py - (sy + dy * t)) > hw) continue;
      // band: trails fade out over the picture's leftmost band px (as they come in from beyond it).
      const m = px < band ? (px / band) * (px / band) * (3 - 2 * px / band) : 1;
      const a = FADE[Math.min(FADE.length - 1, Math.floor(t * FADE.length))] * alpha * m;
      if (a <= 0) continue;
      const i = (y * Wd + x) * 4, ia = d[i + 3] / 255;
      const oa = a + ia * (1 - a);
      for (let j = 0; j < 3; j++) d[i + j] = (col[j] * a + d[i + j] * ia * (1 - a)) / oa;
      d[i + 3] = oa * 255;
    }
  }
}

// Each pig's trails (device px, relative to nothing: absolute at its still place) and sprite.
export function prepare(pigs, host) {
  const dpr = window.devicePixelRatio;
  const dir = proj([-1, 0, 0]); const dl = Math.hypot(...dir); const ux = dir[0] / dl, uy = dir[1] / dl;
  const mid = proj([P.noseL / 2, 0.45, 0]);
  const v = new PixelView(host, { fit: [1, 1], lineRef: LINE_REF });
  const uStep = { value: 0.0007 };
  for (const m of [v.postMat, v.maskMat]) {
    m.uniforms.uStep = uStep;
    m.fragmentShader = m.fragmentShader.replace('uniform sampler2D tNormal;', 'uniform sampler2D tNormal;\n  uniform float uStep;').replace('n - d > 0.0007', 'n - d > uStep');
    m.needsUpdate = true;
  }
  const sun = light.value.clone();
  light.value.copy(sun).applyAxisAngle(new THREE.Vector3(0, 1, 0), -REST);
  const px = 4 / dpr;
  const out = pigs.map((g) => {
    const starts = [[-P.len / 2, 0.85, 0.05], [-P.len / 2, 0.35, 0.75], [-P.len / 2, 0.4, -0.55]];
    const trails = starts.map((s, i) => {
      const p = proj(s);
      const sx = (g.x + (p[0] - mid[0]) * g.k) * dpr, sy = (g.y + (p[1] - mid[1]) * g.k) * dpr;
      const len = g.k * [5.5, 4.2, 3.4][i] * dpr;
      return { s: [sx, sy], e: [sx + ux * len, sy + uy * len], w: g.k * 0.22 * dpr, hex: TRAILS[i] };
    });
    const pig = buildPig(g.o);
    v.scene.add(pig);
    pig.updateMatrixWorld(true);
    v.target.set(P.noseL / 2, 0.45, 0);
    v.setIso();
    v.fixedZoom = g.k / px;
    v.updateZoom();
    uStep.value = 0.0007 * Math.max(1, LINE_REF / v.fixedZoom);
    v.render();
    const sprite = document.createElement('canvas');
    sprite.width = v.canvas.width; sprite.height = v.canvas.height;
    sprite.getContext('2d').drawImage(v.canvas, 0, 0);
    v.scene.remove(pig);
    // The sprite's painted box, for knowing when the pig is out of sight.
    const sd = sprite.getContext('2d').getImageData(0, 0, sprite.width, sprite.height).data;
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (let y = 0; y < sprite.height; y++) for (let x = 0; x < sprite.width; x++) if (sd[(y * sprite.width + x) * 4 + 3]) {
      bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x + 1); by0 = Math.min(by0, y); by1 = Math.max(by1, y + 1);
    }
    const cx = Math.round(g.x * dpr - sprite.width / 2), cy = Math.round(g.y * dpr - sprite.height / 2);
    const box = [cx + bx0, cy + by0, cx + bx1, cy + by1];
    // Pig and trails together.
    const all = [...box];
    for (const t of trails) for (const [x, y] of [t.s, t.e]) {
      all[0] = Math.min(all[0], x - t.w); all[1] = Math.min(all[1], y - t.w); all[2] = Math.max(all[2], x + t.w); all[3] = Math.max(all[3], y + t.w);
    }
    return { ...g, trails, sprite, cx, cy, box, all };
  });
  light.value.copy(sun);
  return out;
}

// One frame: draws [{ i, u, alpha }], pig i moved by (2u, u) device px (a pig may be drawn more than
// once: copies of it further along its path). band: the trails' fade at the left edge, device px.
export function drawFrame(Wd, Hd, prepared, draws, band = 0) {
  const out = document.createElement('canvas');
  out.width = Wd; out.height = Hd;
  const c = out.getContext('2d');
  c.imageSmoothingEnabled = false;
  const img = c.createImageData(Wd, Hd);
  for (const { i, u, alpha } of draws) {
    if (alpha <= 0) continue;
    for (const t of prepared[i].trails) trail(img, Wd, [t.s[0] + 2 * u, t.s[1] + u], [t.e[0] + 2 * u, t.e[1] + u], t.w, t.hex, alpha, band);
  }
  c.putImageData(img, 0, 0);
  // Pigs smallest first (drawCrowd's order); a pig's copies in the order given.
  const order = draws.map((d, n) => n).sort((x, y) => prepared[draws[x].i].k - prepared[draws[y].i].k || x - y);
  for (const n of order) {
    const { i, u, alpha } = draws[n], g = prepared[i];
    if (alpha <= 0) continue;
    c.globalAlpha = alpha;
    c.drawImage(g.sprite, g.cx + 2 * u, g.cy + u);
  }
  c.globalAlpha = 1;
  return out;
}
