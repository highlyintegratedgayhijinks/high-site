// Renders the machine still's 1-bit layers through pdpreview, from the
// quattro repo's own art code (tools/cover.lua + source/machine.lua, with
// clip-extra.lua appended for the still's variant: no wordmark, no pieces):
//   node layers.mjs  ->  ../scratch/layers.json
// QUATTRO=~/htdocs/quattro by default.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = process.env.QUATTRO || join(homedir(), 'htdocs/quattro');
const { decodePng } = await import(join(REPO, 'tools/png.mjs'));
const W = 500, H = 220, CY = 100, SW = 400, PAD = 10;
const tmp = mkdtempSync(join(tmpdir(), 'quattro-clip-'));
const pre = join(tmp, 'pre.lua');
writeFileSync(pre, readFileSync(join(REPO, 'tools/cover.lua'), 'utf8') + readFileSync(join(here, 'clip-extra.lua'), 'utf8'));
const render = (expr, extra = []) => execFileSync('pdpreview',
  ['render', 'source', '--pre', pre, '--frames', '1', '--eval', expr, ...extra], { cwd: REPO, encoding: 'utf8' });
// what, drawn w x h with the machine at row cy, as 0/1 bytes in base64
function pass(what, h = H, cy = CY) {
  const px = new Uint8Array(W * h);
  for (const left of [0, W - SW]) {
    const out = join(tmp, 'p.png');
    render(`(function() Cover.size(${W}, ${h}, false, ${cy}) Clip.draw(0, '${what}', ${left}) end)()`, ['--crop', `0,0,${SW},${h}`, '--scale', '1', '--bw', '--out', out]);
    const { rgba } = decodePng(readFileSync(out));
    for (let y = 0; y < h; y++) for (let x = 0; x < SW; x++) px[y * W + left + x] = rgba[(y * SW + x) * 4] > 127 ? 1 : 0;
  }
  return Buffer.from(px).toString('base64');
}
try {
  const meta = JSON.parse(render(`(function() Cover.size(${W}, ${H}, false, ${CY}) return Clip.eyes() end)()`).trim());
  const out = { W, H, ...meta, art: pass('art'), face: pass('face'), disc: pass('disc'),
    // the rotor (everything inside the inner ring) from a canvas PAD taller
    // each side, so turning it brings nothing in from off the card
    pad: PAD, rotor: pass('art', H + 2 * PAD, CY + PAD),
    commit: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim() };
  mkdirSync(join(here, '../scratch'), { recursive: true });
  writeFileSync(join(here, '../scratch/layers.json'), JSON.stringify(out));
  console.log('layers.json', W, H, 'quattro', out.commit);
} finally { rmSync(tmp, { recursive: true, force: true }); }
