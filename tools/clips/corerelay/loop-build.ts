// The cover scene (src/cover/main.ts) built before your eyes, for a seamless loop of ?T= seconds:
// t = 0 is the still (the card's bg@2x.png); the boxes and links fade away to the bare ground and the
// Core, then each box is placed (the game's own placing ghost first) and each link dragged from box to
// box (the game's own link drag, reach circle and all), its dashes running once goods go along it;
// the last seconds are the whole network running, and at T it is the still again, dash for dash.
// Everything is drawn by the game's drawWorld; the boxes and links are the still's own (the warmed-up
// state), shown or not, a box still idle (grey-blue, no turning) until it works.
import { advancePhases, advanceSpins, drawWorld } from './src/render/draw';
import { COLORS } from './src/render/colors';
import { LAYOUTS, coverState } from './src/cover/scene';

COLORS.ground = '#2b2b2b';

// The hijinks.uno card's arrangement (as its still, high/public/img/corerelay/bg@2x.png, was drawn on 2026-10-31):
// the repo's triangle network with side ground of its own, a little top-left, more to the right.
const tri = LAYOUTS.triangle;
LAYOUTS.card = {
  relays: tri.relays,
  producers: tri.producers,
  ground: [
    { resource: 'stone', at: { dx: -38, dy: -7 }, r: 2.6 },
    { resource: 'wood', at: { dx: -27, dy: -7.5 }, r: 2.2 },
    { resource: 'berries', at: { dx: 18, dy: -4.5 }, r: 3.3 },
    { resource: 'wood', at: { dx: 24.5, dy: 4.8 }, r: 3.1 },
    { resource: 'stone', at: { dx: 31, dy: -5.2 }, r: 2.7 },
    { resource: 'berries', at: { dx: 38, dy: 5 }, r: 2.8 },
  ],
};
const params = new URLSearchParams(location.search);
const card = document.querySelector<HTMLElement>('.cover')!;
if (params.get('w')) card.style.width = `${Number(params.get('w'))}px`;
if (params.get('h')) card.style.height = `${Number(params.get('h'))}px`;
const T = Number(params.get('T')) || 10;
// ?speed= a multiple of the game's own speeds (1: as the game runs).
const SPEED = Number(params.get('speed')) || 1;
// ?pace= stretches the building's timings (1: as below).
const PACE = Number(params.get('pace')) || 1;
const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d')!;
const view = { w: canvas.clientWidth, h: canvas.clientHeight };
const dpr = window.devicePixelRatio || 1;
canvas.width = Math.round(view.w * dpr);
canvas.height = Math.round(view.h * dpr);
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

const state = coverState(undefined, params.get('layout') ?? 'card');
const core = state.nodes.find(n => n.type === 'core')!;
// scene.ts clears 45 cells either side of the Core; the wide card sees past that, so the rest of its rows are cleared too.
{
  const { map } = state, cx = Math.floor(core.x), cy = Math.floor(core.y);
  for (let y = cy - 21; y <= cy + 21; y++) for (let x = cx - 90; x <= cx + 90; x++) {
    if (Math.abs(x - cx) <= 45 || x < 0 || x >= map.size) continue;
    const i = y * map.size + x;
    map.deposits[i] = null; map.ores[i] = null; map.deep[i] = null; map.water[i] = false; map.fertile[i] = false;
  }
}
// ?zoom= px per world unit, ?cx=&cy= camera offset from the Core in world units (the card: zoom 11, cx -5).
const camera = { x: core.x + Number(params.get('cx') ?? 0), y: core.y + Number(params.get('cy') ?? 0), zoom: Number(params.get('zoom')) || 17 };


type Node = (typeof state.nodes)[number];
type Link = (typeof state.links)[number];
const byId = new Map(state.nodes.map(n => [n.id, n]));
const linkOf = (from: Node, to: Node) => state.links.find(l => l.from === from.id && l.to === to.id)!;
const relay = state.nodes.find(n => n.type === 'relay')!;
const producers = ['lumber', 'quarry', 'forager'].map(t => state.nodes.find(n => n.type === t)!);
const hutFor = (p: Node) => byId.get(state.links.find(l => l.to === p.id && byId.get(l.from)!.type === 'hut')!.from)!;
const target = (p: Node) => byId.get(state.links.find(l => l.from === p.id)!.to)!;

// The building, step by step: a box (ghost, then placed) or a link (dragged, then made).
type Step = { place: Node } | { link: Link };
const steps: Step[] = [{ place: relay }, { link: linkOf(relay, core) }];
for (const p of producers) {
  const hut = hutFor(p);
  steps.push({ place: p }, { link: linkOf(p, target(p)) }, { place: hut }, { link: linkOf(core, hut) }, { link: linkOf(hut, p) });
}
// Seconds: the still held, the fade to bare ground, a breath, then each step.
const HOLD = 0.3, FADE = 0.5, GAP = 0.2;
const GHOST = 0.3 * PACE, AFTER_PLACE = 0.12 * PACE, DRAG = 0.35 * PACE, AFTER_LINK = 0.12 * PACE;
const timeline: { step: Step; start: number; done: number }[] = [];
let t = HOLD + FADE + GAP;
for (const step of steps) {
  const lead = 'place' in step ? GHOST : DRAG;
  timeline.push({ step, start: t, done: t + lead });
  t += lead + ('place' in step ? AFTER_PLACE : AFTER_LINK);
}
const BUILT = t;
if (BUILT > T - 1) throw new Error(`the building takes ${BUILT.toFixed(2)} s: T=${T} leaves under 1 s of the network running`);
const placedAt = new Map<number, number>([[core.id, 0]]);
const linkedAt = new Map<number, number>();
for (const e of timeline) {
  if ('place' in e.step) placedAt.set(e.step.place.id, e.done);
  else linkedAt.set(e.step.link.id, e.done);
}
// When each box starts working, and goods start along each link (simplified from the sim, for the
// picture): the Core and the Huts it feeds from the start; a producer once its Hut feeds it and it
// ships; a Relay once something reaches it and it ships on. A link carries once made and its source works.
const worksAt = new Map<number, number>([[core.id, 0]]);
for (const n of state.nodes) if (n.type === 'hut') worksAt.set(n.id, linkedAt.get(linkOf(core, n).id)!);
for (const p of producers) worksAt.set(p.id, Math.max(linkedAt.get(linkOf(hutFor(p), p).id)!, linkedAt.get(linkOf(p, target(p)).id)!));
{
  const feeding = producers.filter(p => target(p) === relay).map(p => Math.max(worksAt.get(p.id)!, linkedAt.get(linkOf(p, relay).id)!));
  worksAt.set(relay.id, Math.max(linkedAt.get(linkOf(relay, core).id)!, Math.min(...feeding)));
}
const flowsAt = new Map(state.links.map(l => [l.id, Math.max(linkedAt.get(l.id)!, worksAt.get(l.from)!)]));

// Game speeds (one second's advance from zero, draw.ts's own functions), each rounded so that from
// the moment it starts to T its dashes move whole patterns and the rings turn whole turns: at T the
// picture is the still again. Before the fade it runs on as at the end (the loop goes on through 0).
const v = new Map<number, number>(), w = new Map<number, number>();
advancePhases(v, state.links, SPEED);
advanceSpins(w, state, SPEED);
const DASH_PERIOD = 0.9;   // draw.ts: DASH = [0.525, 0.375]; n colours repeat every n periods
const colours = (l: Link) => Object.values(l.carried ?? {}).filter(r => (r as number) >= 0.01).length;
const report: Record<string, unknown>[] = [];
const phaseSpeed = new Map<number, number>();
for (const l of state.links) {
  const P = Math.max(1, colours(l)) * DASH_PERIOD, run = T - flowsAt.get(l.id)!, speed = v.get(l.id) ?? 0;
  const k = speed > 0 ? Math.max(1, Math.round(speed * run / P)) : 0;
  phaseSpeed.set(l.id, k * P / run);
  report.push({ link: `${byId.get(l.from)!.type}>${byId.get(l.to)!.type}`, made: +linkedAt.get(l.id)!.toFixed(2), flows: +flowsAt.get(l.id)!.toFixed(2), speed: +speed.toFixed(3), looped: +(k * P / run).toFixed(3) });
}
const spinSpeed = new Map<number, number>();
for (const [id, speed] of w) {
  const run = T - worksAt.get(id)!, m = speed > 0 ? Math.max(1, Math.round(speed * run / (Math.PI * 2))) : 0;
  spinSpeed.set(id, m * Math.PI * 2 / run);
  report.push({ node: byId.get(id)!.type, works: +worksAt.get(id)!.toFixed(2), spin: +speed.toFixed(3), looped: +(m * Math.PI * 2 / run).toFixed(3) });
}
report.push({ built: +BUILT.toFixed(2), T });

// The state at time t: the boxes placed and links made so far (the still's own objects), a box not yet
// at work idle, a link not yet carrying drawn empty.
const IDLE = { kind: 'idle' } as Node['status'];
function stateAt(t: number, all: boolean) {
  const nodes = state.nodes.filter(n => all || placedAt.get(n.id)! <= t)
    .map(n => (all || worksAt.get(n.id)! <= t || n.type === 'hut' ? n : { ...n, status: IDLE, efficiency: 0 }));
  const links = state.links.filter(l => all || linkedAt.get(l.id)! <= t)
    .map(l => (all || flowsAt.get(l.id)! <= t ? l : { ...l, rate: 0, carried: {} }));
  return { ...state, nodes, links };
}
// Dash phases and ring turns at t: running from when each starts (through the loop's end into its start).
const tt = (t: number) => (t < HOLD + FADE ? t + T : t);
function motion(t: number) {
  const phases = new Map<number, number>(), spins = new Map<number, number>();
  for (const [id, s] of phaseSpeed) { const d = tt(t) - flowsAt.get(id)!; if (d > 0) phases.set(id, (s * d) % 54); }
  for (const [id, s] of spinSpeed) { const d = tt(t) - worksAt.get(id)!; if (d > 0) spins.set(id, (s * d) % (Math.PI * 2)); }
  return { phases, spins };
}
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

const scene = (st: ReturnType<typeof stateAt>, t: number, extra: Partial<Parameters<typeof drawWorld>[1]> = {}) => ({
  state: st, camera, view, selection: null, ghost: null, drag: null, linkDrag: null,
  ...motion(t), time: 0, tooltip: null, labels: false, ...extra,
});
const off = document.createElement('canvas');
off.width = canvas.width; off.height = canvas.height;
const offCtx = off.getContext('2d')!;
offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

const drawAt = (t: number) => {
  t = ((t % T) + T) % T;
  if (t < HOLD + FADE) {
    // The still, running; then fading to the bare ground and the Core.
    drawWorld(ctx, scene(stateAt(t, true), t));
    const a = ease((t - HOLD) / FADE);
    if (a > 0) {
      drawWorld(offCtx, scene({ ...state, nodes: [core], links: [] }, t));
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a; ctx.drawImage(off, 0, 0); ctx.restore();
    }
    return;
  }
  // Building: the step under way shows the game's ghost (a box about to be placed) or link drag.
  const now = timeline.find(e => e.start <= t && t < e.done);
  let ghost = null, linkDrag = null;
  if (now && 'place' in now.step) {
    const n = now.step.place;
    ghost = { type: n.type, x: n.x, y: n.y, valid: true };
  } else if (now && 'link' in now.step) {
    const a = byId.get(now.step.link.from)!, b = byId.get(now.step.link.to)!, k = ease((t - now.start) / (now.done - now.start));
    linkDrag = { from: a.id, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }
  drawWorld(ctx, scene(stateAt(t, false), t, { ghost, linkDrag }));
};
Object.assign(window, { drawAt, loopReport: report });
drawAt(0);
