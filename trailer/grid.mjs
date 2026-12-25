// The end's grid: the thumbnail's picture, in footage. 16:9 tiles in rows,
// every other row shifted half a tile, the whole tilted -9 degrees about the
// screen's middle. Shared by prep.mjs (the tiles' size) and the stage (where
// each sits and which project it shows).
import { CLIPS } from './edit.mjs';

export const TILE = { w: 400, h: 225, gap: 26, r: 14 };
export const TILT = -9;
// The order the projects are dealt into the grid: neighbours differ.
const IDS = Object.keys(CLIPS);
export function tiles() {
  const out = [];
  for (let r = -3; r <= 3; r++) for (let c = -4; c <= 4; c++) {
    const x = c * (TILE.w + TILE.gap) + (r & 1 ? (TILE.w + TILE.gap) / 2 : 0);
    const y = r * (TILE.h + TILE.gap);
    const id = IDS[(((r * 7 + c * 3) % IDS.length) + IDS.length * 4) % IDS.length];
    out.push({ x, y, id, d: Math.hypot(x, y * 1.6) });
  }
  return out;
}
