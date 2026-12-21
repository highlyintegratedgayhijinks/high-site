// Injected before the game loads: requestAnimationFrame and performance.now run
// on a virtual clock. window.__auto = true lets it free-run (menus); set it to
// false and call window.__step(ms) to advance exactly one frame of ms.
(() => {
  let now = 0, id = 0;
  const cbs = new Map();
  const realRAF = window.requestAnimationFrame.bind(window);
  performance.now = () => now;
  window.requestAnimationFrame = (cb) => { cbs.set(++id, cb); return id; };
  window.cancelAnimationFrame = (i) => { cbs.delete(i); };
  const run = (ms) => { now += ms; const list = [...cbs.values()]; cbs.clear(); for (const cb of list) cb(now); };
  window.__step = (ms) => run(ms);
  window.__auto = !/manual/.test(location.search); window.__pending = () => cbs.size; window.__now = () => now;
  const pump = () => { if (window.__auto) run(1000 / 30); realRAF(pump); };
  realRAF(pump);
})();
