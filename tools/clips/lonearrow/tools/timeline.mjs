// The loop's story (v2), frame by frame, as the game would play it on the
// card's scene. The big bow in front (H, the launcher card's bow, 2.2 times
// a bow's size) takes part: the arrow comes in from the left to the bow on
// the tree (A), which sends it down to the big bow; the big bow turns, draws
// and looses it over the pillar to the middle bow (B), which sends it up to
// the right one (C), which looses it out of the picture. Frame 0 is the shot
// over the pillar, just after the big bow loosed.
// Bows hold, turn (the game's spring), draw (its smoothstep pull) and twang
// as main.lua has them; a bow that has loosed eases back to its rest (not
// the game's: there it keeps its last aim), so the scene ends as it began. An
// arrow leaving the big bow shrinks to a bow's size as it flies into the
// course (Render draws at any size, z), and one coming to it grows.
// Arcs are parabolas at the game's normal bow speed across, flatter than its
// gravity (the scene's bows are further apart than a course has them).
export const FPS = 30, N = 252;                 // 8.4 s
export const VX = 360;                          // px/s across (Physics.SPEED.normal is 340)
export const A_CURVE = 0.00045;                 // y'' per px², the arcs' curvature
export const TIP_OUT = 14, CATCH_R = 12, ARROW_LEN = 24;
export const ORIENT_F = 9, DRAW_F = 36, PULL = 0.6;   // frames: Level.ORIENT_TICKS / 4, a 1.2 s draw
export const RELAX_F = 3, RELAX_LEN = 10;       // a bow that has loosed eases back to rest: from 3 frames after, over 10
export const ZOOM_S = 0.3;                      // s an arrow takes to shrink from, or grow to, the big bow's size
export const BOWS = {
  A: { x: 148, y: 102, kind: 'light', rest: -50, z: 1 },
  H: { x: 268, y: 168, kind: 'normal', rest: -32, z: 2.2, thin: true },
  B: { x: 530, y: 128, kind: 'normal', rest: -50, z: 1 },
  C: { x: 596, y: 96, kind: 'normal', rest: -30, z: 1 },
};
export const STILL_TIP_X = 458;                 // frame 0: the arrow where the still has it

const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const smooth = p => { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); };
const tipOut = b => TIP_OUT * b.z;

// The launch angle from bow b whose arc passes through (tx, ty): the flatter one.
function aimAt(b, tx, ty) {
  let best = null;
  for (let d = -85; d <= 60; d += 0.01) {
    const x0 = b.x + Math.cos(rad(d)) * tipOut(b), y0 = b.y + Math.sin(rad(d)) * tipOut(b), dx = tx - x0;
    if (dx <= 0) continue;
    const err = Math.abs(y0 + Math.tan(rad(d)) * dx + A_CURVE * dx * dx - ty);
    if (!best || err < best.err - 1e-9 || (Math.abs(err - best.err) < 1e-9 && d > best.d)) best = { d, err };
  }
  return Math.round(best.d * 100) / 100;
}

// An arc: from (x0, y0) with slope s; position and angle at time tau.
const arc = (x0, y0, s) => tau => {
  const dx = VX * tau;
  return { x: x0 + dx, y: y0 + s * dx + A_CURVE * dx * dx, deg: deg(Math.atan(s + 2 * A_CURVE * dx)), x0, y0, s };
};
const launchArc = (b, d) => arc(b.x + Math.cos(rad(d)) * tipOut(b), b.y + Math.sin(rad(d)) * tipOut(b), Math.tan(rad(d)));

// First substep (1/120 s) at which the tip is within reach of bow b.
function catchTau(path, b, from = 0) {
  const r = CATCH_R * b.z;
  for (let k = 1; k < 4000; k++) {
    const tau = from + k / 120, p = path(tau);
    if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 <= r * r) return tau;
  }
  throw new Error('never caught');
}

// The game's spring (main.lua aim(): K 600, D 18, four steps a frame).
function spring(from, to, frames) {
  let ang = from, v = 0;
  const out = [ang];
  for (let f = 1; f <= frames; f++) {
    for (let i = 0; i < 4; i++) { const h = 1 / FPS / 4; v += ((to - ang) * 600 - v * 18) * h; ang += v * h; }
    out.push(ang);
  }
  return out;
}

export function build(gapFrames) {
  const { A, H, B, C } = BOWS;
  const aims = { AH: aimAt(A, H.x, H.y), HB: aimAt(H, B.x, B.y), BC: aimAt(B, C.x, C.y), CX: -40 };
  const events = [], flights = [];
  let f = 0;
  const hold = (b, aim) => { const c = f; f += ORIENT_F + DRAW_F; events.push({ b, catchF: c, looseF: f, aim }); };
  const fly = (from, to, aim, extra = {}) => {
    const p = launchArc(from, aim), tau = catchTau(p, to, 0.05), n = Math.ceil(tau * FPS - 1e-9);
    flights.push({ startF: f, path: p, endF: f + n, catchTau: tau, from, to, ...extra }); f += n;
  };
  hold(A, aims.AH); fly(A, H, aims.AH);
  hold(H, aims.HB); fly(H, B, aims.HB);
  hold(B, aims.BC); fly(B, C, aims.BC);
  hold(C, aims.CX);
  const p = launchArc(C, aims.CX);
  // out of the picture, trail and all: till the last dot is gone
  let n = 1; while (true) { const q = p(n / FPS); if (q.y < -60 || q.x - 140 > 780) break; n++; }
  flights.push({ startF: f, path: p, endF: f + n, out: true, from: C, to: null }); f += n;
  f += gapFrames;
  // back in from the left: an arc arriving at A's pivot, falling at 14°
  const s1 = Math.tan(rad(14)), xin = -160;
  const yin = A.y - s1 * (A.x - xin) + A_CURVE * (A.x - xin) ** 2;
  const pin = arc(xin, yin, s1 - 2 * A_CURVE * (A.x - xin));
  const tau0 = (-6 - xin) / VX;                   // its tip just out of sight at x -6
  const tau = catchTau(pin, A, tau0); n = Math.ceil((tau - tau0) * FPS - 1e-9);
  flights.push({ startF: f, path: t => pin(t + tau0), endF: f + n, catchTau: tau - tau0, from: null, to: A, enter: true }); f += n;
  return { total: f, events, flights, aims };
}

// An arrow's size along a flight: the big bow's as it leaves it, shrinking
// to 1 over ZOOM_S; growing to it over the last ZOOM_S before it is caught.
function zoomAt(fl, tau) {
  let z = 1;
  if (fl.from && fl.from.z > 1) z = Math.max(z, 1 + (fl.from.z - 1) * smooth(1 - tau / ZOOM_S));
  if (fl.to && fl.to.z > 1) z = Math.max(z, 1 + (fl.to.z - 1) * smooth(1 - (fl.catchTau - tau) / ZOOM_S));
  return z;
}

// Each frame's state: bows {deg, draw, twang, nocked}, the arrow, its trail.
export function frames() {
  const probe = build(0), gap = N - probe.total;
  if (gap < 0) throw new Error(`loop too long: ${probe.total} frames`);
  const L = build(gap);
  const out = [];
  for (let F = 0; F < N; F++) out.push({ bows: {}, arrow: null, trail: [] });
  for (const [name, b] of Object.entries(BOWS)) {
    const st = new Array(N).fill(null).map(() => ({ deg: b.rest, draw: 0, twang: 0, nocked: false }));
    for (const e of L.events.filter(e => e.b === b)) {
      const sw = spring(b.rest, e.aim, e.looseF - e.catchF);
      for (let F = e.catchF; F < e.looseF; F++) {
        const k = F - e.catchF;
        st[F % N] = { deg: sw[k], draw: smooth((k - ORIENT_F) / (DRAW_F * PULL)), twang: 0, nocked: true };
      }
      const shot = sw[e.looseF - e.catchF];
      for (let k = 0; k < RELAX_F + RELAX_LEN + 12; k++) {
        const F = e.looseF + k;
        const tw = Math.max(0, 1 - k * 2.5 / FPS);
        const d = shot + (b.rest - shot) * smooth((k - RELAX_F) / RELAX_LEN);
        st[F % N] = { deg: d, draw: 0, twang: tw, nocked: false };
      }
      e.shot = shot;
    }
    for (let F = 0; F < N; F++) out[F].bows[name] = st[F];
  }
  // the arrow in flight, and its trail: lab-style dots every 9 px across from
  // where it set off, those 30 to 138 px behind the tip (further while the
  // arrow is bigger); once caught, the trail goes from its oldest dot, two a frame
  // v4: no trail on the flights to and from the big bow. Into it, the one dot
  // left in open sky shrank away beside the bow after the catch and read as a
  // stray, chomped arrowhead
  const bare = fl => (fl.from && fl.from.z > 1) || (fl.to && fl.to.z > 1);
  for (const fl of L.flights) {
    const o = fl.path(0), x0 = o.x0;
    const y = x => o.y0 + o.s * (x - x0) + A_CURVE * (x - x0) ** 2;
    const dotsAt = (tipX, z) => {
      const d = [];
      if (bare(fl)) return d;
      for (let x = x0 + 9; x <= tipX - 30 * z; x += 9) if (x >= tipX - 138) d.push(x);
      return d;
    };
    for (let F = fl.startF; F < fl.endF; F++) {
      const tau = (F - fl.startF) / FPS, q = fl.path(tau), z = zoomAt(fl, tau);
      out[F % N].arrow = { x: q.x, y: q.y, deg: q.deg, z };
      out[F % N].trail = dotsAt(q.x, z).map(x => [x, y(x)]);
    }
    if (!fl.out) {
      const q = fl.path(fl.catchTau);
      let dots = dotsAt(q.x, zoomAt(fl, fl.catchTau));
      for (let F = fl.endF; dots.length; F++) {
        dots = dots.slice(2);
        if (dots.length) out[F % N].trail = out[F % N].trail.concat(dots.map(x => [x, y(x)]));
      }
    }
  }
  // rotate: frame 0 is the big bow's shot over the pillar, its tip nearest the still's
  const hb = L.flights.find(fl => fl.from === BOWS.H);
  let zero = hb.startF, bestd = 1e9;
  for (let F = hb.startF; F < hb.endF; F++) {
    const d = Math.abs(out[F].arrow.x - STILL_TIP_X);
    if (d < bestd) { bestd = d; zero = F; }
  }
  const rot = out.slice(zero).concat(out.slice(0, zero));
  const name = b => b && Object.keys(BOWS).find(k => BOWS[k] === b);
  return { frames: rot, info: { gap, zero, aims: L.aims,
    flights: L.flights.map(fl => ({ from: name(fl.from), to: name(fl.to), startF: fl.startF, endF: fl.endF, x0: fl.path(0).x0, y0: fl.path(0).y0, s: fl.path(0).s })),
    events: L.events.map(e => ({ bow: name(e.b), catchF: e.catchF, looseF: e.looseF, aim: e.aim })) } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { frames: fr, info } = frames();
  console.log(JSON.stringify(info));
  for (const fl of info.flights) {
    const xa = fl.x0 - fl.s / (2 * A_CURVE);
    console.log(fl.from, '->', fl.to, 'apex', xa.toFixed(1), (fl.y0 - fl.s * fl.s / (4 * A_CURVE)).toFixed(1), 'frames', fl.endF - fl.startF);
  }
  console.log('frame 0', fr[0].arrow, fr[0].bows.H, 'dots', fr[0].trail.length);
}
