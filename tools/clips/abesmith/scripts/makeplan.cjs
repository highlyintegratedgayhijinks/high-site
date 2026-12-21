// Writes plan.json: Abe walks a loop round the clearing and ends where he began.
// usage: node makeplan.cjs <out.json>
const fs = require('fs');
const FPS = 30, PRE = 15;              // PRE idle frames captured before frame 0 (for the seam crossfade)
const legs = [['ArrowLeft', 4], ['ArrowDown', 2], ['ArrowRight', 6], ['ArrowUp', 2], ['ArrowLeft', 2]];
const STEP = 10, CORNER = 6, HEAD = 12, TAIL = 0;
const keys = {};
let f = PRE + HEAD;
for (const [k, n] of legs) { for (let i = 0; i < n; i++) { keys[f] = k; f += STEP; } f += CORNER; }
const frames = 240 + PRE;
console.log('last move at', f - STEP - CORNER - PRE, 'of', frames - PRE);
fs.writeFileSync(process.argv[2], JSON.stringify({ fps: FPS, pre: PRE, frames, clip: { x: 458, y: 335, width: 1000, height: 284 }, keys }, null, 1));
