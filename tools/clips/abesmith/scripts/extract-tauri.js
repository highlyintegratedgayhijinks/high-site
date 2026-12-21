// Extract Tauri embedded (brotli) assets from a Mach-O arm64 binary.
// usage: node extract-tauri.js <binary> <outdir>
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const [bin, out] = process.argv.slice(2);
const b = fs.readFileSync(bin);
const DATA_START = 7782400, DATA_END = 7782400 + 147456 + 16384;
const TEXT_END = 7782400;
const tgt = w => { let t = Number(w & 0xFFFFFFFFFn); if (t >= 0x100000000) t -= 0x100000000; return t; };
let n = 0;
for (let o = DATA_START; o + 32 <= DATA_END; o += 8) {
  const p1 = tgt(b.readBigUInt64LE(o)), l1 = Number(b.readBigUInt64LE(o + 8));
  if (l1 < 2 || l1 > 200 || p1 <= 0 || p1 + l1 > TEXT_END) continue;
  if (b[p1] !== 0x2f) continue;
  const name = b.slice(p1, p1 + l1).toString('latin1');
  if (!/^\/[\x21-\x7e]+$/.test(name)) continue;
  const p2 = tgt(b.readBigUInt64LE(o + 16)), l2 = Number(b.readBigUInt64LE(o + 24));
  if (p2 <= 0 || l2 <= 0 || p2 + l2 > b.length) continue;
  let data;
  try { data = zlib.brotliDecompressSync(b.slice(p2, p2 + l2)); } catch (e) { console.log('raw?', name, l2); data = b.slice(p2, p2 + l2); }
  const rel = path.normalize(name).replace(/^\/+/, '');
  if (rel.includes('..')) continue;
  const dest = path.join(out, rel);
  if (fs.existsSync(dest)) continue; // a second table entry for the same path (seen: a 1-byte stub)
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, data); n++;
  console.log(name, l2, '->', data.length);
}
console.log('extracted', n);
