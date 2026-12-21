// The itch lab: banner, cover and page tile, composed from the game's
// pictures and the sprites tools/itch-sprites.mjs draws, 1-bit and in colour.
// A picture is pixels 0 white, 1 black, 2 clear (as pdc makes them) and, in
// rocks, 3 for the stone inside the outline that the game dithers to clear.

const ROOT = '../../';
const BLACK = [0, 0, 0], WHITE = [255, 255, 255];
const B8 = [[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]];
const GROUND = [0x00, 0x22, 0x00, 0x00, 0x00, 0x88, 0x00, 0x00];  // render.lua's
const GAME_GROUND = 226;

// --- the colours ----------------------------------------------------------

const ROLES = [
  ['skyTop', 'sky, top'], ['skyMid', 'sky, middle'], ['skyLow', 'sky, horizon'], ['stars', 'stars'],
  ['cloudPaper', 'clouds'], ['cloudInk', 'cloud shade'], ['farTree', 'far trees'], ['nearTree', 'near trees'],
  ['ground', 'ground'], ['groundDots', 'ground dots'], ['rockInk', 'rock outline'], ['rockBody', 'rock'],
  ['rockLit', 'rock, lit'], ['bowInk', 'bows, arrows'], ['birdInk', 'birds'], ['halo', 'halos'],
  ['logoInk', 'logo'], ['logoRim', 'logo rim'],
];
const PALETTES = {
  day: {
    label: 'Day', light: 'day',
    skyTop: '#4f8fc9', skyMid: '#8fc2e6', skyLow: '#e6f2ef', stars: '#ffffff',
    cloudPaper: '#ffffff', cloudInk: '#7aa3c4', farTree: '#93b8ac', nearTree: '#1f3b34',
    ground: '#20332a', groundDots: '#4f6b55', rockInk: '#26333a', rockBody: '#66777a', rockLit: '#b5c2bd',
    bowInk: '#43271a', birdInk: '#26333a', halo: '#fffbea', logoInk: '#1b2a33', logoRim: '#ffffff',
  },
  dusk: {
    label: 'Dusk', light: 'dusk',
    skyTop: '#3b2f5c', skyMid: '#c4587a', skyLow: '#f4ac5c', stars: '#ffe9c4',
    cloudPaper: '#f7caa0', cloudInk: '#86506f', farTree: '#94607c', nearTree: '#2a1d33',
    ground: '#1f1626', groundDots: '#5b3d5e', rockInk: '#2a1d33', rockBody: '#5e4560', rockLit: '#a37b8c',
    bowInk: '#2e1a14', birdInk: '#2a1d33', halo: '#ffe6bd', logoInk: '#2a1d33', logoRim: '#fff1dc',
  },
  night: {
    label: 'Night', light: 'night',
    skyTop: '#0b1026', skyMid: '#1d2652', skyLow: '#3e4f80', stars: '#fff3d1',
    cloudPaper: '#5e6b98', cloudInk: '#1a2147', farTree: '#2b3768', nearTree: '#070a18',
    ground: '#05070f', groundDots: '#2a3566', rockInk: '#070a18', rockBody: '#262e52', rockLit: '#5a649a',
    bowInk: '#120e1a', birdInk: '#070a18', halo: '#e9dcb8', logoInk: '#0b1026', logoRim: '#f3ead2',
  },
  dawn: {
    label: 'Dawn', light: 'dawn',
    skyTop: '#5a6fa8', skyMid: '#e5a2a7', skyLow: '#ffe0b0', stars: '#fff6ea',
    cloudPaper: '#fff1e2', cloudInk: '#b07c8c', farTree: '#9d92b3', nearTree: '#2b2340',
    ground: '#221c33', groundDots: '#574a70', rockInk: '#2b2340', rockBody: '#6d5f86', rockLit: '#c3b2c8',
    bowInk: '#3a2317', birdInk: '#2b2340', halo: '#fff4e2', logoInk: '#2b2340', logoRim: '#fff8ee',
  },
};

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

// The colour of each value of a picture, by what the picture is: in 1-bit,
// what the game draws; in colour, the palette's.
function maps(settings, mono) {
  if (mono) {
    const bw = [WHITE, BLACK];
    return { sky: null, cloud: bw, farTree: [null, BLACK], nearTree: [null, BLACK], ground: bw,
      rock: [WHITE, BLACK, null, null], bow: bw, hero: bw, bird: bw, logo: bw };
  }
  const c = Object.fromEntries(ROLES.map(([k]) => [k, rgb(settings.colours[k])]));
  const halo = settings.halo ? c.halo : null;
  return {
    c,
    cloud: [c.cloudPaper, c.cloudInk], farTree: [null, c.farTree], nearTree: [null, c.nearTree],
    ground: [c.groundDots, c.ground], rock: [c.rockLit, c.rockInk, null, c.rockBody],
    bow: [halo, c.bowInk], hero: [halo, c.bowInk], bird: [halo, c.birdInk], logo: [c.logoRim, c.logoInk],
  };
}

// --- pictures ---------------------------------------------------------------

async function pixels(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const g = cv.getContext('2d');
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, cv.width, cv.height);
}

// As pdc makes a PNG 1-bit: clear under half alpha, else black or white.
function classify(data) {
  const { width: w, height: h, data: d } = data;
  const px = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const [r, g, b, a] = d.subarray(i * 4, i * 4 + 4);
    px[i] = a < 128 ? 2 : r * 0.299 + g * 0.587 + b * 0.114 < 128 ? 1 : 0;
  }
  return { w, h, px, ax: 0, ay: 0 };
}

// A cell of a sheet drawn on white (ink) and on black (halo): black on
// white is ink, white on black is white, the rest clear. Cropped to what
// is drawn; its anchor kept.
function cut(ink, halo, cell, insides) {
  const px = new Uint8Array(cell.w * cell.h);
  for (let y = 0; y < cell.h; y++) {
    for (let x = 0; x < cell.w; x++) {
      const i = ((cell.y + y) * ink.width + cell.x + x) * 4;
      px[y * cell.w + x] = ink.data[i] < 128 ? 1 : halo.data[i] >= 128 ? 0 : 2;
    }
  }
  const pic = { w: cell.w, h: cell.h, px };
  if (insides) fillInside(pic);
  let x0 = pic.w, y0 = pic.h, x1 = -1, y1 = -1;
  for (let y = 0; y < pic.h; y++) {
    for (let x = 0; x < pic.w; x++) {
      if (px[y * pic.w + x] === 2) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) out.set(px.subarray((y0 + y) * pic.w + x0, (y0 + y) * pic.w + x0 + w), y * w);
  return { w, h, px: out, ax: cell.ax - cell.x - x0, ay: cell.ay - cell.y - y0, gy: cell.ay };
}

// The big bows' own halo is the game's, scaled up with them, and round the
// arrowhead it reads as a moon: in colour they get a thin one instead, the
// clear pixels within r of their ink.
function thinHalo(pic, r) {
  const { w, h, px } = pic, out = new Uint8Array(w * h).fill(2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[y * w + x] === 1) { out[y * w + x] = 1; continue; }
      near: for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const u = x + dx, v = y + dy;
          if (dx * dx + dy * dy <= r * r && u >= 0 && v >= 0 && u < w && v < h && px[v * w + u] === 1) {
            out[y * w + x] = 0;
            break near;
          }
        }
      }
    }
  }
  return { ...pic, px: out };
}

// Clear pixels the outside cannot reach become 3: a rock's dithered stone.
function fillInside(pic) {
  const { w, h, px } = pic;
  const seen = new Uint8Array(w * h), stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (seen[i] || px[i] !== 2) continue;
    seen[i] = 1;
    const x = i % w, y = (i - x) / w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w);
    if (y < h - 1) stack.push(i + w);
  }
  for (let i = 0; i < w * h; i++) if (px[i] === 2 && !seen[i]) px[i] = 3;
}

async function load() {
  const pics = {};
  const names = ['sky-day', 'sky-dusk', 'sky-night', 'sky-dawn',
    ...[1, 2, 3, 4].flatMap(i => [`cloud-far-${i}`, `cloud-near-${i}`]),
    ...[1, 2, 3, 4, 5, 6].flatMap(i => [`tree-far-${i}`, `tree-near-${i}`])];
  await Promise.all(names.map(async n => { pics[n] = classify(await pixels(`${ROOT}source/images/${n}.png`)); }));
  const sheets = await (await fetch(`${ROOT}lab/itch/sprites.json`)).json();
  for (const [sheet, cells] of Object.entries(sheets)) {
    const [ink, halo] = await Promise.all(['ink', 'halo'].map(p => pixels(`${ROOT}lab/itch/${sheet}-${p}.png`)));
    for (const cell of cells) pics[cell.name] = cut(ink, halo, cell, sheet === 'rocks');
  }
  for (const n of ['hero-normal', 'hero-strong']) pics[`${n}-thin`] = thinHalo(pics[n], 2);
  pics.badge = new Image();
  pics.badge.src = `${ROOT}itch/Playdate-badge-play-on.png`;
  await pics.badge.decode();
  return pics;
}

// --- drawing ----------------------------------------------------------------

function canvasOf(w, h) {
  return { w, h, d: new Uint8ClampedArray(w * h * 4) };
}

function put(buf, x, y, c) {
  if (!c || x < 0 || y < 0 || x >= buf.w || y >= buf.h) return;
  const i = (y * buf.w + x) * 4;
  buf.d[i] = c[0]; buf.d[i + 1] = c[1]; buf.d[i + 2] = c[2]; buf.d[i + 3] = 255;
}

// A picture with its top-left at (x, y); `only(x, y)` a stencil.
function blit(buf, pic, x, y, map, only) {
  x = Math.round(x); y = Math.round(y);
  for (let j = 0; j < pic.h; j++) {
    for (let i = 0; i < pic.w; i++) {
      const v = pic.px[j * pic.w + i];
      if (v === 2) continue;
      if (only && !only(x + i, y + j)) continue;
      put(buf, x + i, y + j, map[v]);
    }
  }
}

// A sprite by its anchor: a bow's pivot, an arrow's tip, the logo's top middle.
const at = (buf, pic, x, y, map) => blit(buf, pic, x - pic.ax, y - pic.ay, map);

// The sky above the ground at g: the game's picture, bottom on the ground,
// tiled across; or in colour the palette's three stops, smooth or in
// dithered bands, and the night picture's stars.
function sky(buf, g, pics, s, mono) {
  const top = g - GAME_GROUND;
  const picture = pics[`sky-${PALETTES[s.palette].light}`];
  if (mono || s.sky === 'picture') {
    const ink = mono ? BLACK : rgb(s.colours.skyTop), paper = mono ? WHITE : rgb(s.colours.skyLow);
    for (let y = 0; y < g; y++) {
      const py = Math.max(0, y - top);
      for (let x = 0; x < buf.w; x++) put(buf, x, y, picture.px[py * picture.w + (x % picture.w)] === 1 ? ink : paper);
    }
    return;
  }
  const [a, b, c] = ['skyTop', 'skyMid', 'skyLow'].map(k => rgb(s.colours[k]));
  const MID = 0.55;
  for (let y = 0; y < g; y++) {
    const t = Math.max(0, Math.min(1, (y - top) / GAME_GROUND));
    const [from, to, u] = t < MID ? [a, b, t / MID] : [b, c, (t - MID) / (1 - MID)];
    for (let x = 0; x < buf.w; x++) {
      if (s.sky === 'smooth') {
        put(buf, x, y, from.map((v, k) => Math.round(v + (to[k] - v) * u)));
      } else {
        put(buf, x, y, u > (B8[y & 7][x & 7] + 0.5) / 64 ? to : from);
      }
    }
  }
  if (PALETTES[s.palette].light !== 'night') return;
  // a white pixel with black all round it, in the night picture, is a star
  const star = rgb(s.colours.stars), n = pics['sky-night'];
  for (let y = 1; y < g - 1; y++) {
    const py = y - top;
    if (py < 1 || py >= n.h - 1) continue;
    for (let x = 0; x < buf.w; x++) {
      const px = x % n.w;
      if (px < 1 || px >= n.w - 1 || n.px[py * n.w + px] !== 0) continue;
      let alone = true;
      for (let dy = -1; dy <= 1 && alone; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((dx || dy) && n.px[(py + dy) * n.w + px + dx] !== 1) { alone = false; break; }
        }
      }
      if (alone) put(buf, x, y, star);
    }
  }
}

// The ground from g down: render.lua's line and dotted pattern.
function ground(buf, g, m) {
  for (let y = g - 1; y < buf.h; y++) {
    for (let x = 0; x < buf.w; x++) {
      const dots = y > g && (GROUND[(y - g) & 7] >> (7 - (x & 7))) & 1;
      put(buf, x, y, m.ground[dots ? 0 : 1]);
    }
  }
}

// Far trees: in 1-bit through the game's half stencil, fixed to the screen.
function farTrees(buf, g, pics, m, mono, s, row) {
  const only = mono || s.checker ? (x, y) => (x + y) % 2 === 0 : null;
  for (const [k, x] of row) {
    const pic = pics[`tree-far-${k}`];
    blit(buf, pic, x, g - pic.h + 1, m.farTree, only);
  }
}

function nearTree(buf, g, pics, m, k, x) {
  const pic = pics[`tree-near-${k}`];
  blit(buf, pic, x, g - pic.h + 1, m.nearTree);
}

// An arrow's trail: dots along a parabola from x0 to x1, as the game leaves them.
function trail(buf, pics, m, f, x0, x1, step) {
  for (let x = x0; x <= x1; x += step) at(buf, pics['dot-10'], x, Math.round(f(x)), m.bow);
}

function flock(buf, pics, m, x, y) {
  [[0, 0, 0], [14, 7, 1], [28, -1, 2], [42, 6, 3]].forEach(([dx, dy, k]) => at(buf, pics[`bird-${k}`], x + dx, y + dy, m.bird));
}

// --- the pieces ---------------------------------------------------------------

// The banner: the logo over the course, an arrow in flight from bow to
// bow, a big bow drawn on the right. 500 x 176, doubled.
function banner(pics, s, mono) {
  const buf = canvasOf(500, 176), m = maps(s, mono), g = 162, dy = g - GAME_GROUND;
  sky(buf, g, pics, s, mono);
  blit(buf, pics['cloud-far-2'], 300, 54, m.cloud);
  blit(buf, pics['cloud-far-4'], 6, 78, m.cloud);
  blit(buf, pics['cloud-near-1'], -46, -8, m.cloud);
  blit(buf, pics['cloud-near-3'], 318, -22, m.cloud);
  farTrees(buf, g, pics, m, mono, s, [[1, -6], [4, 28], [2, 92], [5, 140], [3, 196], [6, 238], [1, 302], [4, 340], [2, 398], [5, 452]]);
  nearTree(buf, g, pics, m, 2, 4);
  nearTree(buf, g, pics, m, 1, 470);
  // a short pillar the shot flies over
  const rock = pics['rock-wall-3'];
  at(buf, rock, 206, rock.gy + dy, m.rock);
  ground(buf, g, m);
  // a shot in flight: the parabola's top at (200, 98), the arrow at x 262
  const a = Math.tan(15 * Math.PI / 180) / (2 * 62), f = x => 98 + a * (x - 200) ** 2;
  at(buf, pics['bow-normal-30'], 104, 120, m.bow);
  at(buf, pics['bow-light-50'], 54, 84, m.bow);
  at(buf, pics['bow-normal-50'], 336, 128, m.bow);
  at(buf, pics['bow-strong-70'], 300, 92, m.bow);
  trail(buf, pics, m, f, 122, 246, 9);
  at(buf, pics['arrow-15'], 262, Math.round(f(262)), m.bow);
  flock(buf, pics, m, 410, 34);
  at(buf, pics[mono ? 'hero-normal' : 'hero-normal-thin'], 424, 130, m.hero);
  at(buf, pics.logo, 250, 6, m.logo);
  return buf;
}

// The cover, 315 x 250 (itch's 630 x 500 doubled), as Quattro's: art to
// the edges, the logo on two lines, a big bow drawn below it aimed at the
// next; Panic's badge goes over it after (badged()).
function cover(pics, s, mono) {
  const buf = canvasOf(315, 250), m = maps(s, mono), g = 236, dy = g - GAME_GROUND;
  sky(buf, g, pics, s, mono);
  blit(buf, pics['cloud-far-2'], 196, 118, m.cloud);
  blit(buf, pics['cloud-far-4'], -30, 150, m.cloud);
  blit(buf, pics['cloud-near-1'], -56, -6, m.cloud);
  blit(buf, pics['cloud-near-3'], 160, -30, m.cloud);
  farTrees(buf, g, pics, m, mono, s, [[2, -4], [5, 26], [3, 96], [6, 140], [1, 214], [4, 244]]);
  nearTree(buf, g, pics, m, 1, -10);
  nearTree(buf, g, pics, m, 3, 262);
  const rock = pics['rock-wall-3'];
  at(buf, rock, 200, rock.gy + dy, m.rock);
  ground(buf, g, m);
  at(buf, pics['bow-normal-50'], 258, 150, m.bow);
  flock(buf, pics, m, 22, 136);
  at(buf, pics[mono ? 'hero-normal' : 'hero-normal-thin'], 112, 190, m.hero);
  at(buf, pics['logo-lone'], 150, 10, m.logo);
  at(buf, pics['logo-arrow'], 157, 68, m.logo);
  return buf;
}

// The trailer's YouTube thumbnail, 427 x 240 (the game's screen, a little
// wider) tripled and cut to 1280 x 720: the cover's art at 16:9, as
// Quattro's is, the logo on one line as on the title, no badge.
function thumbnail(pics, s, mono) {
  const buf = canvasOf(427, 240), m = maps(s, mono), g = GAME_GROUND, dy = g - GAME_GROUND;
  sky(buf, g, pics, s, mono);
  blit(buf, pics['cloud-far-2'], 262, 104, m.cloud);
  blit(buf, pics['cloud-far-4'], -24, 128, m.cloud);
  blit(buf, pics['cloud-near-1'], -50, -4, m.cloud);
  blit(buf, pics['cloud-near-3'], 250, -26, m.cloud);
  farTrees(buf, g, pics, m, mono, s, [[2, -4], [5, 30], [3, 104], [6, 150], [1, 232], [4, 268], [2, 330], [5, 380]]);
  nearTree(buf, g, pics, m, 1, -12);
  nearTree(buf, g, pics, m, 3, 372);
  const rock = pics['rock-wall-3'];
  at(buf, rock, 240, rock.gy + dy, m.rock);
  ground(buf, g, m);
  // the one arrow, drawn, and its guide over the rock to the next bow, as
  // the game shows it while a bow is held
  const x0 = 147, y0 = 168, slope = Math.tan(32 * Math.PI / 180), a = (slope * 205 - 22) / 205 ** 2;
  trail(buf, pics, m, x => y0 - slope * (x - x0) + a * (x - x0) ** 2, x0 + 8, x0 + 192, 11);
  at(buf, pics['bow-normal-50'], 358, 150, m.bow);
  flock(buf, pics, m, 300, 96);
  at(buf, pics[mono ? 'hero-normal' : 'hero-normal-thin'], 118, 186, m.hero);
  at(buf, pics.logo, 213, 6, m.logo);
  return buf;
}

// Panic's Play on Playdate badge over a cover drawn k times over, smoothly
// shrunk at its own proportions to 77 x 23 a pixel (Quattro's place and size).
function badged(canvas, badge, k) {
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(badge, (315 - 83) * k, 6 * k, 77 * k, 23 * k);
  return canvas;
}

// The page's background: the sky's horizon colour (white in 1-bit) with far
// clouds, birds and a lone arrow, every edge meeting the opposite one.
function tile(pics, s, mono) {
  const W = 320, buf = canvasOf(W, W), m = maps(s, mono);
  const field = mono ? WHITE : rgb(s.colours.skyMid);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) put(buf, x, y, field);
  const a = Math.tan(15 * Math.PI / 180) / (2 * 40), f = x => 196 + a * (x - 210) ** 2;
  for (const dx of [-W, 0, W]) {
    for (const dy of [-W, 0, W]) {
      blit(buf, pics['cloud-far-1'], 12 + dx, 26 + dy, m.cloud);
      blit(buf, pics['cloud-far-3'], 196 + dx, 112 + dy, m.cloud);
      blit(buf, pics['cloud-far-4'], 70 + dx, 236 + dy, m.cloud);
      flock(buf, pics, m, 236 + dx, 30 + dy);
      flock(buf, pics, m, 20 + dx, 158 + dy);
      trail(buf, pics, m, x => f(x - dx) + dy, 150 + dx, 240 + dx, 9);
      at(buf, pics['arrow-15'], 250 + dx, Math.round(f(250)) + dy, m.bow);
    }
  }
  return buf;
}

// --- output -----------------------------------------------------------------

// A canvas of the picture, every pixel `k` times over, cut to h rows (and
// w columns).
function scaled(buf, k, h = buf.h * k, w = buf.w * k) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const img = new ImageData(cv.width, cv.height);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < cv.width; x++) {
      const i = (((y / k) | 0) * buf.w + ((x / k) | 0)) * 4;
      img.data.set(buf.d.subarray(i, i + 4), (y * cv.width + x) * 4);
    }
  }
  cv.getContext('2d').putImageData(img, 0, 0);
  return cv;
}

// Every file, by name: the banner doubled (1000 x 351) and at 2x that, the
// cover and the tile at 1x and 2x; in colour and in 1-bit; and the YouTube
// thumbnail, in colour.
function assets(pics, s) {
  const out = [];
  for (const mono of [false, true]) {
    const tag = mono ? '-1bit' : '';
    const b = banner(pics, s, mono), c = cover(pics, s, mono), t = tile(pics, s, mono);
    out.push({ group: 'banner', name: `banner${tag}.png`, canvas: scaled(b, 2, 351), mono });
    out.push({ group: 'banner', name: `banner${tag}@2x.png`, canvas: scaled(b, 4, 702), mono, extra: true });
    out.push({ group: 'cover', name: `cover${tag}.png`, canvas: badged(scaled(c, 1), pics.badge, 1), mono });
    out.push({ group: 'cover', name: `cover${tag}@2x.png`, canvas: badged(scaled(c, 2), pics.badge, 2), mono, extra: true });
    out.push({ group: 'tile', name: `tile${tag}.png`, canvas: scaled(t, 1), mono });
    out.push({ group: 'tile', name: `tile${tag}@2x.png`, canvas: scaled(t, 2), mono, extra: true });
  }
  out.push({ group: 'thumbnail', name: 'youtube-thumbnail.png', canvas: scaled(thumbnail(pics, s, false), 3, 720, 1280), mono: false });
  return out;
}

// --- the page ---------------------------------------------------------------

function settingsFromHash() {
  const q = new URLSearchParams(location.hash.slice(1));
  const palette = PALETTES[q.get('p')] ? q.get('p') : 'dusk';
  const colours = {};
  for (const [k] of ROLES) colours[k] = q.has(k) ? `#${q.get(k)}` : PALETTES[palette][k];
  return {
    palette, colours,
    sky: ['dither', 'smooth', 'picture'].includes(q.get('sky')) ? q.get('sky') : 'dither',
    checker: q.get('checker') === '1', halo: q.get('halo') !== '0',
  };
}

function hashOf(s) {
  const q = new URLSearchParams({ p: s.palette, sky: s.sky, checker: s.checker ? '1' : '0', halo: s.halo ? '1' : '0' });
  for (const [k] of ROLES) if (s.colours[k] !== PALETTES[s.palette][k]) q.set(k, s.colours[k].slice(1));
  return q.toString();
}

const pics = await load();
let s = settingsFromHash();
const $ = id => document.getElementById(id);

for (const [key, p] of Object.entries(PALETTES)) $('palette').add(new Option(p.label, key));
for (const [k, label] of ROLES) {
  const l = document.createElement('label');
  l.innerHTML = `<input type="color" data-role="${k}"> ${label}`;
  $('roles').append(l);
}

function draw() {
  history.replaceState(null, '', `#${hashOf(s)}`);
  $('palette').value = s.palette; $('sky').value = s.sky;
  $('checker').checked = s.checker; $('halo').checked = s.halo;
  for (const input of document.querySelectorAll('[data-role]')) input.value = s.colours[input.dataset.role];
  for (const group of ['banner', 'cover', 'tile', 'thumbnail']) $(group).replaceChildren();
  for (const a of assets(pics, s)) {
    if (a.extra) {
      const link = document.querySelector(`[data-for="${a.name.replace('@2x', '')}"]`);
      link.append(' · ', download(a, '2x'));
      continue;
    }
    const fig = document.createElement('figure'), cap = document.createElement('figcaption');
    if (a.group === 'tile') {
      const div = document.createElement('div');
      div.className = 'tiled';
      div.style.background = `url(${a.canvas.toDataURL()})`;
      div.style.width = '600px';
      fig.append(div);
    } else {
      fig.append(a.canvas);
    }
    cap.dataset.for = a.name;
    cap.append(a.mono ? '1-bit' : 'colour', ' · ', download(a, a.name));
    fig.append(cap);
    $(a.group).append(fig);
  }
}

function download(a, text) {
  const link = document.createElement('a');
  link.textContent = text;
  link.download = a.name;
  link.href = a.canvas.toDataURL();
  return link;
}

$('palette').onchange = e => { s.palette = e.target.value; s.colours = { ...PALETTES[s.palette] }; draw(); };
$('sky').onchange = e => { s.sky = e.target.value; draw(); };
$('checker').onchange = e => { s.checker = e.target.checked; draw(); };
$('halo').onchange = e => { s.halo = e.target.checked; draw(); };
$('reset').onclick = () => { s.colours = { ...PALETTES[s.palette] }; draw(); };
$('link').onclick = async () => {
  await navigator.clipboard.writeText(location.href);
  $('said').textContent = 'copied';
  setTimeout(() => { $('said').textContent = ''; }, 1500);
};
$('roles').addEventListener('change', e => {
  if (!e.target.dataset.role) return;
  s.colours[e.target.dataset.role] = e.target.value;
  draw();
});

for (const name of ['01-title', '02-day', '03-trees', '04-dusk', '05-night', '06-oak', '07-over']) {
  const fig = document.createElement('figure');
  fig.innerHTML = `<img class="shot" src="${ROOT}itch/screens/${name}@2x.png" width="800" height="480" alt="">` +
    `<figcaption>${name} · <a href="${ROOT}itch/screens/${name}.png" download>1x</a> · ` +
    `<a href="${ROOT}itch/screens/${name}@2x.png" download>2x</a></figcaption>`;
  $('screens').append(fig);
}

draw();
// for tools/itch-bake.mjs
window.itch = { files: () => assets(pics, s).map(a => ({ name: a.name, png: a.canvas.toDataURL() })) };
window.itchReady = true;
