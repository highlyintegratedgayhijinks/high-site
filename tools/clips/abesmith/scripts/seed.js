// Injected before the game: every source of chance from one fixed seed, so a
// run (hero name, race, run seed, town night, fireflies) is the same each time.
// Math.random and crypto.getRandomValues come from mulberry32(seed); Date.now
// is pinned to 2026-12-21 17:10 UTC + seed seconds, plus the (virtual)
// performance clock. The game seeds its own rng and visualRng from
// DateTime.now(), so the seed picks the run through Date.now.
(() => {
  const m = /seed=(\d+)/.exec(location.search);
  let a = m ? +m[1] : 1;
  const rnd = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Math.random = rnd;
  const gv = (arr) => { const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); for (let i = 0; i < u8.length; i++) u8[i] = Math.floor(rnd() * 256); return arr; };
  try { Object.defineProperty(Crypto.prototype, 'getRandomValues', { value: gv, configurable: true, writable: true }); } catch (e) {}
  const BASE = Date.UTC(2026, 11, 21, 17, 10, 0) + (m ? +m[1] : 1) * 1000;
  Date.now = () => BASE + Math.floor(performance.now());
})();
