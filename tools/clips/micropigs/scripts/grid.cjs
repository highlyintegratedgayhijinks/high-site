// node grid.cjs <wCss> <hCss> <out.png>: the card's dot grid, anchored at the right top corner, at 2x.
const { chromium } = require('playwright');
const [w, h, out] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
(async () => {
  const b = await chromium.launch({ headless: true });
  try {
    const p = await b.newPage({ viewport: { width: w + 40, height: h + 40 }, deviceScaleFactor: 2 });
    await p.setContent(`<body style="margin:0"><div id="g" style="width:${w}px;height:${h}px;background:#ffe1ec radial-gradient(circle, rgba(0,0,0,.18) 1px, transparent 1.5px) right top / 12px 12px"></div></body>`);
    await p.locator('#g').screenshot({ path: out });
  } finally { await b.close(); }
})();
