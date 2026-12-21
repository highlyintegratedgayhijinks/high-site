// The loop's story, frame by frame, as the game would play it on the card's
// scene: the left bow (A) catches the arrow, turns, draws and looses it over
// the pillar to the middle bow (B), which sends it up to the right one (C),
// which looses it out of the picture; it comes back in from the left to A.
// Bows hold, turn (the game's spring), draw (its smoothstep pull) and twang
// as main.lua has them; a bow that has loosed swings back to its rest.
// Arcs are parabolas at the game's normal bow speed across, flatter than its
// gravity (the scene's bows are further apart than a course has them).
export const FPS = 30, N = 240;                 // 8 s
export const VX = 360;                          // px/s across (Physics.SPEED.normal is 340)
export const A_CURVE = 0.00045;                 // y'' per px², the arcs' curvature
export const TIP_OUT = 14, CATCH_R = 12, ARROW_LEN = 24;
export const ORIENT_F = 9, DRAW_F = 48, PULL = 0.6;   // frames: Level.ORIENT_TICKS / 4, a 1.6 s draw
export const RELAX_F = 8;                       // frames after loosing that a bow swings back
export const BOWS = {
  A: { x: 148, y: 102, kind: 'light', rest: -50 },
  B: { x: 530, y: 128, kind: 'normal', rest: -50 },
  C: { x: 596, y: 96, kind: 'normal', rest: -30 },
};
export const STILL_TIP_X = 458;                 // frame 0: the arrow where the still has it

const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const smooth = p => { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); };

// The launch angle from bow b whose arc passes through (tx, ty): the flatter one.
function aimAt(b, tx, ty) {
  let best = null;
  for (let d = -85; d <= 40; d += 0.01) {
    const x0 = b.x + Math.cos(rad(d)) * TIP_OUT, y0 = b.y + Math.sin(rad(d)) * TIP_OUT, dx = tx - x0;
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
const launchArc = (b, d) => arc(b.x + Math.cos(rad(d)) * TIP_OUT, b.y + Math.sin(rad(d)) * TIP_OUT, Math.tan(rad(d)));

// First substep (1/120 s) at which the tip is within CATCH_R of bow b.
function catchTau(path, b, from = 0) {
  for (let k = 1; k < 2000; k++) {
    const tau = from + k / 120, p = path(tau);
    if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 <= CATCH_R * CATCH_R) return tau;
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
  const { A, B, C } = BOWS;
  const aimAB = aimAt(A, B.x, B.y), aimBC = aimAt(B, C.x, C.y), aimCX = -40;
  const events = [];   // per bow: catch frame, loose frame, aim
  const flights = [];  // {start frame, path, end frame (exclusive), trailEnd}
  let f = 0;
  const hold = (b, aim) => { const c = f; f += ORIENT_F + DRAW_F; events.push({ b, catchF: c, looseF: f, aim }); return f; };
  // A catches at frame 0
  hold(A, aimAB);
  let p = launchArc(A, aimAB), tau = catchTau(p, B, 0.1);
  let n = Math.ceil(tau * FPS - 1e-9);
  flights.push({ startF: f, path: p, endF: f + n, catchTau: tau }); f += n;
  hold(B, aimBC);
  p = launchArc(B, aimBC); tau = catchTau(p, C, 0.05); n = Math.ceil(tau * FPS - 1e-9);
  flights.push({ startF: f, path: p, endF: f + n, catchTau: tau }); f += n;
  hold(C, aimCX);
  p = launchArc(C, aimCX);
  // out of the picture, trail and all: till the last dot is gone
  n = 1; while (true) { const q = p(n / FPS); if (q.y < -60 || q.x - 140 > 780) break; n++; }
  flights.push({ startF: f, path: p, endF: f + n, out: true }); f += n;
  f += gapFrames;
  // back in from the left: an arc arriving at A's pivot, falling at 14°
  const s1 = Math.tan(rad(14)), xin = -160;
  const yin = A.y - s1 * (A.x - xin) + A_CURVE * (A.x - xin) ** 2;
  const sin = s1 - 2 * A_CURVE * (A.x - xin);
  p = arc(xin, yin, sin);
  // it starts out of sight: from the tau its tip is at x -6
  const tau0 = (-6 - xin) / VX;
  tau = catchTau(p, A, tau0); n = Math.ceil((tau - tau0) * FPS - 1e-9);
  flights.push({ startF: f, path: t => p(t + tau0), endF: f + n, catchTau: tau - tau0, enter: true }); f += n;
  return { total: f, events, flights, aims: { aimAB, aimBC, aimCX } };
}

// Each frame's state: bows {deg, draw, twang, nocked}, the arrow, its trail.
export function frames() {
  // find the gap that makes the loop exactly N frames
  const probe = build(0), gap = N - probe.total;
  if (gap < 0) throw new Error(`loop too long: ${probe.total}`);
  const L = build(gap);
  const out = [];
  for (let F = 0; F < N; F++) out.push({ bows: {}, arrow: null, trail: [] });
  // bows: at rest unless holding or relaxing
  for (const [name, b] of Object.entries(BOWS)) {
    const st = new Array(N).fill(null).map(() => ({ deg: b.rest, draw: 0, twang: 0, nocked: false }));
    for (const e of L.events.filter(e => e.b === b)) {
      const sw = spring(b.rest, e.aim, e.looseF - e.catchF);
      for (let F = e.catchF; F < e.looseF; F++) {
        const k = F - e.catchF;
        st[F % N] = { deg: sw[k], draw: smooth((k - ORIENT_F) / (DRAW_F * PULL)), twang: 0, nocked: true };
      }
      const shot = sw[e.looseF - e.catchF];
      const back = spring(shot, b.rest, 70);
      for (let k = 0; k < 70; k++) {
        const F = e.looseF + k;
        const tw = Math.max(0, 1 - k * 2.5 / FPS);
        // settled: within a third of a degree, it is at rest (as the still has it)
        let d = k < RELAX_F ? shot : back[k - RELAX_F];
        if (k >= RELAX_F && Math.abs(d - b.rest) < 0.34 && back.slice(k - RELAX_F).every(v => Math.abs(v - b.rest) < 0.34)) d = b.rest;
        st[F % N] = { deg: d, draw: 0, twang: tw, nocked: false };
      }
      e.shot = shot;
    }
    for (let F = 0; F < N; F++) out[F].bows[name] = st[F];
  }
  // the arrow in flight, and its trail: lab-style dots every 9 px across from
  // where it set off, those 30 to 138 px behind the tip; once caught, the
  // trail goes from its oldest dot, two a frame
  for (const fl of L.flights) {
    const x0 = fl.path(0).x0;
    const dotsAt = tipX => {
      const d = [];
      for (let x = x0 + 9; x <= tipX - 30; x += 9) if (x >= tipX - 138) d.push(x);
      return d;
    };
    const y = x => fl.path(0).y0 + fl.path(0).s * (x - x0) + A_CURVE * (x - x0) ** 2;
    for (let F = fl.startF; F < fl.endF; F++) {
      const q = fl.path((F - fl.startF) / FPS);
      out[F % N].arrow = { x: q.x, y: q.y, deg: q.deg };
      out[F % N].trail = dotsAt(q.x).map(x => [x, y(x)]);
    }
    if (!fl.out) {
      const q = fl.path(fl.catchTau);
      let dots = dotsAt(q.x);
      for (let F = fl.endF; dots.length; F++) {
        dots = dots.slice(2);
        if (dots.length) out[F % N].trail = out[F % N].trail.concat(dots.map(x => [x, y(x)]));
      }
    }
  }
  // rotate: frame 0 is the shot over the pillar with its tip nearest the still's
  const ab = L.flights[0];
  let zero = ab.startF, bestd = 1e9;
  for (let F = ab.startF; F < ab.endF; F++) {
    const d = Math.abs(out[F].arrow.x - STILL_TIP_X);
    if (d < bestd) { bestd = d; zero = F; }
  }
  const rot = out.slice(zero).concat(out.slice(0, zero));
  return { frames: rot, info: { gap, zero, aims: L.aims, flights: L.flights.map(f => ({ startF: f.startF, endF: f.endF, x0: f.path(0).x0, y0: f.path(0).y0, s: f.path(0).s })), events: L.events.map(e => ({ catchF: e.catchF, looseF: e.looseF, aim: e.aim, shot: e.shot })) } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { frames: fr, info } = frames();
  console.log(JSON.stringify(info, null, 1));
  // the A-B arc's top
  const fl = info.flights[0], xa = fl.x0 - fl.s / (2 * A_CURVE);
  console.log('A-B apex', xa.toFixed(1), (fl.y0 - fl.s * fl.s / (4 * A_CURVE)).toFixed(1));
  console.log('frame 0 arrow', fr[0].arrow, 'dots', fr[0].trail.length, fr[0].trail[0]);
}
