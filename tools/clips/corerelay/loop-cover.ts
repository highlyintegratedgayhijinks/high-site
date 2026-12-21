// The cover scene (src/cover/main.ts) with its network running, for a seamless loop of ?T= seconds.
// The game state is held as the still has it (no ticks): only the links' dashes and the rings turn,
// each at its own game speed rounded so that after T seconds every dash pattern and ring is back where it began.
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

// Game speeds: one second's advance from zero (draw.ts's own functions).
const v = new Map<number, number>(), w = new Map<number, number>();
advancePhases(v, state.links, SPEED);
advanceSpins(w, state, SPEED);
// draw.ts: DASH = [0.525, 0.375]; a link of n colours repeats every n dash periods.
const DASH_PERIOD = 0.9;
const colours = (id: number) => {
  const l = state.links.find(k => k.id === id)!;
  return Object.entries(l.carried ?? {}).filter(([, r]) => (r as number) >= 0.01).length;
};
const report: Record<string, unknown>[] = [];
const phaseSpeed = new Map<number, number>();
for (const [id, speed] of v) {
  const P = Math.max(1, colours(id)) * DASH_PERIOD;
  const k = speed > 0 ? Math.max(1, Math.round(speed * T / P)) : 0;
  phaseSpeed.set(id, k * P / T);
  report.push({ link: id, speed, looped: k * P / T, colours: colours(id) });
}
const spinSpeed = new Map<number, number>();
for (const [id, speed] of w) {
  const m = speed > 0 ? Math.max(1, Math.round(speed * T / (Math.PI * 2))) : 0;
  spinSpeed.set(id, m * Math.PI * 2 / T);
  report.push({ node: id, type: state.nodes.find(n => n.id === id)!.type, spin: speed, looped: m * Math.PI * 2 / T });
}

const drawAt = (t: number) => {
  const phases = new Map([...phaseSpeed].map(([id, s]) => [id, s * t]));
  const spins = new Map([...spinSpeed].map(([id, s]) => [id, (s * t) % (Math.PI * 2)]));
  drawWorld(ctx, {
    state, camera, view, selection: null, ghost: null, drag: null, linkDrag: null,
    phases, spins, time: 0, tooltip: null, labels: false,
  });
};
Object.assign(window, { drawAt, loopReport: report });
drawAt(0);
