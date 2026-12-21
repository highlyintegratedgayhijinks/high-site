// Renders poses through pdpreview (the game's own Render), 32 to a sheet, ink
// and halo; returns [{sheet, cell index}] per pose and writes sheets/.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO } from './serve.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const lua = readFileSync(join(here, 'poses.lua'), 'utf8');
const val = v => typeof v === 'string' ? JSON.stringify(v) : typeof v === 'boolean' ? String(v) : Number(v).toPrecision(10);
export function renderSheets(poses, outDir) {
  mkdirSync(outDir, { recursive: true });
  const sheets = [];
  for (let i = 0; i < poses.length; i += 32) {
    const batch = poses.slice(i, i + 32), k = sheets.length;
    const table = 'POSES = {' + batch.map(p => '{' + Object.entries(p).map(([a, b]) => `${a}=${val(b)}`).join(',') + '}').join(',') + '}';
    for (const pass of ['ink', 'halo']) {
      const out = join(outDir, `sheet-${k}-${pass}.png`);
      execFileSync('pdpreview', ['render', join(REPO, 'source'), '--frames', '1',
        '--eval', `(function() ${table} return ${lua}("${pass}") end)()`, '--scale', '1', '--bw', '--out', out], { encoding: 'utf8' });
    }
    sheets.push(k);
  }
  return poses.map((p, i) => ({ sheet: Math.floor(i / 32), cell: i % 32 }));
}
