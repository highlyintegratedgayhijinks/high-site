// Renders poses through pdpreview (the game's own Render), ink and halo, in
// sheets of one cell size: 50 (32 to a sheet) or 120 px (6 to a sheet).
// Returns {prefix, sheet, cell} per pose; writes DIR/PREFIX-K-{ink,halo}.png.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO } from './serve.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const lua = readFileSync(join(here, 'poses.lua'), 'utf8');
const val = v => typeof v === 'string' ? JSON.stringify(v) : typeof v === 'boolean' ? String(v) : Number(v).toPrecision(10);
export function renderSheets(poses, outDir, cell = 50, prefix = 'sheet') {
  mkdirSync(outDir, { recursive: true });
  const per = Math.floor(400 / cell) * Math.floor(240 / cell);
  for (let i = 0, k = 0; i < poses.length; i += per, k++) {
    const batch = poses.slice(i, i + per);
    const table = `CELL = ${cell} POSES = {` + batch.map(p => '{' + Object.entries(p).map(([a, b]) => `${a}=${val(b)}`).join(',') + '}').join(',') + '}';
    for (const pass of ['ink', 'halo']) {
      execFileSync('pdpreview', ['render', join(REPO, 'source'), '--frames', '1',
        '--eval', `(function() ${table} return ${lua}("${pass}") end)()`, '--scale', '1', '--bw',
        '--out', join(outDir, `${prefix}-${k}-${pass}.png`)], { encoding: 'utf8' });
    }
  }
  return poses.map((p, i) => ({ prefix, cell, sheet: Math.floor(i / per), index: i % per }));
}
