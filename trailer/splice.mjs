// Where the music can jump without a jump being heard. Each bar of the track
// becomes a fingerprint (log-band spectra, one per 16th note); a cut from bar
// A to bar B (the trailer plays ... A-1, then B, B+1 ...) is smooth when the
// bars around A sound like the bars around B. Prints the best cuts for each
// forward jump asked for.
//   node splice.mjs [jump ...]          e.g. node splice.mjs 24 28 32
//   node splice.mjs --bars 68 78        loudness and onsets of bars, per beat
import { execFileSync } from 'node:child_process';
import { BEAT, MUSIC, MUSIC_FIRST_DOWNBEAT } from './edit.mjs';

const FLOOR = Number(process.env.FLOOR || 1e-2);
const SR = 22050, BAR = 4 * BEAT, N = 1024, BANDS = 32;
const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', MUSIC.file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
const x = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4);
const bars = Math.floor((x.length / SR - MUSIC_FIRST_DOWNBEAT) / BAR);

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + len / 2;
      const tr = re[q] * c - im[q] * s, ti = re[q] * s + im[q] * c;
      re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
    }
  }
}
const edges = Array.from({ length: BANDS + 1 }, (_, i) => Math.round(2 * Math.pow(N / 2 / 2, i / BANDS)));
function spectrum(t) {
  const s0 = Math.round(t * SR), re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = (x[s0 + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  fft(re, im);
  const out = [];
  for (let b = 0; b < BANDS; b++) { let e = 0; for (let k = edges[b]; k < Math.max(edges[b + 1], edges[b] + 1); k++) e += re[k] ** 2 + im[k] ** 2; out.push(Math.log10(FLOOR + e)); }
  return out;
}
const barStart = (b) => MUSIC_FIRST_DOWNBEAT + b * BAR;
const print = Array.from({ length: bars }, (_, b) => Array.from({ length: 16 }, (_, k) => spectrum(barStart(b) + k * BEAT / 4)).flat());
const dist = (a, b) => { if (a < 0 || b < 0 || a >= bars || b >= bars) return 99; let d = 0; for (let i = 0; i < print[a].length; i++) d += (print[a][i] - print[b][i]) ** 2; return Math.sqrt(d / print[a].length); };

const args = process.argv.slice(2);
if (args[0] === '--bars') {
  const [from, to] = args.slice(1).map(Number);
  for (let b = from; b <= to; b++) {
    const beats = [0, 1, 2, 3].map((k) => { const s0 = Math.round((barStart(b) + k * BEAT) * SR), n = Math.round(BEAT * SR); let e = 0, pk = 0; for (let i = 0; i < n; i++) { e += (x[s0 + i] || 0) ** 2; pk = Math.max(pk, Math.abs(x[s0 + i] || 0)); } return `${(10 * Math.log10(e / n + 1e-12)).toFixed(0)}dB/${pk.toFixed(2)}`; });
    console.log(`bar ${b} @${barStart(b).toFixed(2)}s  ${beats.join('  ')}`);
  }
} else {
  // typical difference between bars, for scale
  const all = []; for (let a = 0; a < bars; a++) for (let b = a + 1; b < bars; b++) all.push(dist(a, b)); all.sort((p, q) => p - q);
  console.log(`bars ${bars}; bar distance median ${all[all.length >> 1].toFixed(3)}, 5% ${all[Math.floor(all.length * 0.05)].toFixed(3)}`);
  for (const jump of (args.length ? args : ['24', '28', '32']).map(Number)) {
    const rows = [];
    for (let a = 4; a + jump < bars - 4; a++) {
      const b = a + jump, ctx = [-2, -1, 0, 1].map((k) => dist(a + k, b + k));
      rows.push({ a, b, score: ctx.reduce((s, d) => s + d, 0) / 4, ctx });
    }
    rows.sort((p, q) => p.score - q.score);
    console.log(`jump ${jump}:`, rows.slice(0, 6).map((r) => `${r.a}->${r.b} ${r.score.toFixed(3)} [${r.ctx.map((d) => d.toFixed(2)).join(' ')}]`).join(' | '));
  }
  console.log('the old cut 40->72:', [-2, -1, 0, 1].map((k) => dist(40 + k, 72 + k).toFixed(2)).join(' '));
}
if (process.env.NEAR) for (let a = 0; a < bars; a++) {
  const near = []; for (let b = 0; b < bars; b++) if (Math.abs(b - a) >= 4) near.push([b, dist(a, b)]);
  near.sort((p, q) => p[1] - q[1]);
  console.log(`bar ${a}: ` + near.slice(0, 5).map(([b, d]) => `${b}:${d.toFixed(2)}`).join(' '));
}
