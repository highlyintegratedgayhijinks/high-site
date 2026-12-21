// Tiny raw-RGBA image helpers over ImageMagick (no PIL, no native deps).
const { execFileSync } = require('child_process');
function load(path) {
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', path + '[0]']).toString().split(' ').map(Number);
  const data = execFileSync('magick', [path + '[0]', '-alpha', 'on', '-depth', '8', 'rgba:-'], { maxBuffer: 1 << 28 });
  return { w, h, data: new Uint8ClampedArray(data) };
}
function save(img, path) {
  execFileSync('magick', ['-size', `${img.w}x${img.h}`, '-depth', '8', 'rgba:-', '-define', 'png:color-type=6', path], { input: Buffer.from(img.data) });
}
function blank(w, h) { return { w, h, data: new Uint8ClampedArray(w * h * 4) }; }
function px(img, x, y) { const i = (y * img.w + x) * 4; return img.data.subarray(i, i + 4); }
module.exports = { load, save, blank, px };
