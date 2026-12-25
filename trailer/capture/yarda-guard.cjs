// Preloaded into every Node process of the local Yarda run (NODE_OPTIONS=--require).
// Refuses any socket or DNS lookup that is not loopback, and logs each refusal,
// so the server cannot reach Sentry, PostHog, yarda.io or anything else
// (but the font hosts named in YARDA_GUARD_ALLOW).
const net = require('node:net');
const dns = require('node:dns');
const fs = require('node:fs');

const LOG = process.env.YARDA_GUARD_LOG || '/tmp/yarda-film/guard.log';
const LOCAL = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0', '::', '']);
// YARDA_GUARD_ALLOW: extra hosts (comma-separated), for next/font's download of Google Fonts
const ALLOW = new Set((process.env.YARDA_GUARD_ALLOW || '').split(',').map((h) => h.trim()).filter(Boolean));
const isLocal = (h) => h == null || LOCAL.has(String(h).replace(/^\[|\]$/g, '')) || /^127\./.test(String(h)) || ALLOW.has(String(h));
const note = (what) => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} pid ${process.pid} blocked ${what}\n`); } catch {} };

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  let o = args[0];
  if (Array.isArray(o)) o = o[0];
  let host = null, path = null;
  if (o && typeof o === 'object') { host = o.host; path = o.path; }
  else if (typeof o === 'number' || /^\d+$/.test(String(o))) host = typeof args[1] === 'string' ? args[1] : 'localhost';
  else if (typeof o === 'string') path = o;
  if (!path && !isLocal(host)) {
    note(`connect ${host}:${o && o.port}`);
    const err = Object.assign(new Error(`yarda-film guard: no network to ${host}`), { code: 'ECONNREFUSED' });
    process.nextTick(() => this.destroy(err));
    return this;
  }
  return connect.apply(this, args);
};

const lookup = dns.lookup;
dns.lookup = function (host, ...rest) {
  const cb = rest[rest.length - 1];
  if (!isLocal(host)) {
    note(`dns ${host}`);
    const err = Object.assign(new Error(`yarda-film guard: no dns for ${host}`), { code: 'ENOTFOUND' });
    return process.nextTick(() => cb(err));
  }
  return lookup.call(this, host, ...rest);
};
const plookup = dns.promises.lookup;
dns.promises.lookup = function (host, ...rest) {
  if (!isLocal(host)) {
    note(`dns ${host}`);
    return Promise.reject(Object.assign(new Error(`yarda-film guard: no dns for ${host}`), { code: 'ENOTFOUND' }));
  }
  return plookup.call(this, host, ...rest);
};
