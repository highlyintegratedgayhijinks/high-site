// Yarda: one real game, played on a local run of ~/htdocs/yarda. The letters
// G P A O S and the topic come up; "Grumpy parrots always order sushi" is
// typed into them, each initial lighting its letter green; the sentence goes
// in; the vote (a favourite and a face); the results.
//
//   node trailer/capture/yarda.mjs   # copies, serves on 3050, films, stops the server
//
// About 90 s of set-up (a fresh copy, `next dev`, its first compiles), then
// the filming. The server it starts is stopped at the end, whatever happens.
//
// Nothing here can touch production (yarda.io, yarda.hijinks.uno):
// - The app runs from a copy of the repo's working tree in /tmp/yarda-film/app
//   (APFS clones), without .git, .local (its databases) or any .env file, so
//   `next dev` loads no env file and writes .next there, not in the repo.
// - Its env is built from nothing (env -i): DATABASE_PATH is a fresh SQLite
//   file in /tmp/yarda-film, migrated by the app's own boot (drizzle/); no
//   YARDA_BACKEND_URL and no VERCEL, so the app is its own backend. PostHog
//   gets a dummy key (with none, the server action that saves a sentence
//   throws) and, as its host, a sink in this script on 127.0.0.1 that
//   answers 200 and keeps nothing.
// - Every Node process of the server preloads yarda-guard.cjs, which refuses
//   any socket or DNS lookup that is not loopback and logs it to
//   /tmp/yarda-film/guard.log (Sentry's DSN is hard-coded in the repo; it
//   cannot reach it).
// - The browser may only reach localhost:PORT, and not its /ingest (PostHog)
//   or /monitoring (Sentry) proxies; everything else is aborted and logged.
// - Our own requests (the other four players) go to localhost only.
//
// The other four players are anonymous users made through the app's own
// better-auth endpoint, playing and voting through its JSON API. The game and
// its topic are seeded into the /tmp database with sqlite3, and the
// five-minute grace before voting is skipped there by hand (the ticker's own
// update).
import { film } from './harness.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, rmSync, mkdirSync, readFileSync, appendFileSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import http from 'node:http';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = join(process.env.HOME, 'htdocs', 'yarda');
const W = '/tmp/yarda-film';
const APP = join(W, 'app');
const DB = join(W, 'yarda.db');
const PORT = 3050; // yarda's own (`servers ports`)
const BASE = `http://localhost:${PORT}`;

const LETTERS = 'GPAOS';
const TOPIC = 'Animals';
const HERO = 'Grumpy parrots always order sushi';
const BOTS = [
  'Goats prefer avocado on sourdough',
  'Giraffes play accordion on Sundays',
  'Geese patrol all our sandwiches',
  'Gerbils panic at opera singers',
];
// other games waiting in the "New" row, for a lived-in homepage
// fixed, since the vote and results pages order sentences by a seed from it
const GAME = '6a5d0e3c-9b41-4f7e-a2c8-17d4e9b05f62';
const DECOYS = [['TRAIN', 'Holidays'], ['BMW', 'Breakfast'], ['CHEF', 'Music']];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sql = (q) => execFileSync('sqlite3', ['-cmd', '.timeout 5000', DB, q]).toString().trim();
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

// ---- the server --------------------------------------------------------

const portBusy = () => new Promise((ok) => {
  const s = net.connect(PORT, '127.0.0.1');
  s.on('connect', () => { s.destroy(); ok(true); });
  s.on('error', () => ok(false));
});

// PostHog's host for the run: takes anything, keeps nothing, says OK
let sunk = 0;
const sink = http.createServer((req, res) => { sunk++; req.resume(); req.on('end', () => { res.setHeader('Content-Type', 'application/json'); res.end('{"status":1}'); }); });
await new Promise((ok) => sink.listen(0, '127.0.0.1', ok));
const SINK = `http://127.0.0.1:${sink.address().port}`;

function prepare() {
  rmSync(W, { recursive: true, force: true });
  mkdirSync(APP, { recursive: true });
  const skip = /^(\.git|\.local|\.next|\.env.*|\.DS_Store|\.agentastic|\.claude|\.superpowers|\.vscode|.*\.tsbuildinfo)$/;
  const items = execFileSync('ls', ['-A', REPO]).toString().trim().split('\n').filter((f) => !skip.test(f));
  execFileSync('cp', ['-cR', ...items.map((f) => join(REPO, f)), APP]);
  if (execFileSync('ls', ['-A', APP]).toString().split('\n').some((f) => /^\.env/.test(f))) throw new Error('an env file got into the copy');
}

async function serve() {
  if (await portBusy()) throw new Error(`port ${PORT} is in use; stop that server or change PORT`);
  const env = {
    PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR ?? '/tmp',
    NODE_OPTIONS: `--require ${join(here, 'yarda-guard.cjs')}`,
    YARDA_GUARD_LOG: join(W, 'guard.log'),
    // next/font fetches Space Mono (the app's face) from Google Fonts when it compiles
    YARDA_GUARD_ALLOW: 'fonts.googleapis.com,fonts.gstatic.com',
    DATABASE_PATH: DB,
    BETTER_AUTH_SECRET: randomBytes(32).toString('base64'),
    BETTER_AUTH_URL: BASE,
    NEXT_PUBLIC_URL: BASE,
    NEXT_PUBLIC_POSTHOG_KEY: 'phc_local_film_dummy',
    NEXT_PUBLIC_POSTHOG_HOST: SINK,
    NEXT_TELEMETRY_DISABLED: '1',
  };
  const child = spawn(join(APP, 'node_modules', '.bin', 'next'), ['dev', '-p', String(PORT)], { cwd: APP, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  const log = (d) => appendFileSync(join(W, 'server.log'), d);
  child.stdout.on('data', log); child.stderr.on('data', log);
  for (let i = 0; ; i++) {
    try { if ((await fetch(BASE + '/api/health')).ok) break; } catch {}
    if (i > 120 || child.exitCode !== null) throw new Error('the server did not come up; see ' + join(W, 'server.log'));
    await sleep(1000);
  }
  return () => { try { process.kill(-child.pid, 'SIGTERM'); } catch {} };
}

// ---- the other players, through the app's own API -----------------------

async function call(path, { cookie, body, method = 'POST' } = {}) {
  const url = new URL(path, BASE);
  if (url.hostname !== 'localhost') throw new Error('not local: ' + url);
  const r = await fetch(url, {
    method,
    headers: { Origin: BASE, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${text.slice(0, 200)}`);
  return { json: text ? JSON.parse(text) : null, headers: r.headers };
}

async function player() {
  const { json, headers } = await call('/api/auth/sign-in/anonymous', { body: {} });
  const cookie = headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return { id: json.user.id, cookie, token: cookie.split('=').slice(1).join('=') };
}
const play = async (p, bucket, sentence) => {
  const { json } = await call(`/api/game/buckets/${bucket}/sentences`, { cookie: p.cookie, body: { sentence } });
  if (json.outcome !== 'BucketPlayed') throw new Error('play: ' + json.outcome);
};
const vote = async (p, bucket, playId, emotions = []) => {
  const { json } = await call(`/api/game/buckets/${bucket}/votes`, { cookie: p.cookie, body: { playId, emotions } });
  if (json.outcome !== 'BucketVoted') throw new Error('vote: ' + json.outcome);
};
const playIds = (bucket) => Object.fromEntries(sql(`select user_id, id from play where bucket_id = ${q(bucket)}`).split('\n').map((l) => l.split('|')).map(([u, i]) => [u, +i]));

// ---- set up ------------------------------------------------------------

let stop = () => {};
try {
  prepare();
  stop = await serve();

  // the app's boot has migrated the fresh database; is it the one we made?
  if (!/bucket/.test(sql('.tables'))) throw new Error('the /tmp database was not migrated');
  const now = Date.now();
  sql(`insert into category (name, minimum_letters, maximum_letters, exempla, letteries, date_created, date_updated) values (${q(TOPIC)}, 5, 5, '[]', '[]', ${now}, ${now})`);

  const bots = [];
  for (const _ of BOTS) bots.push(await player());
  const hero = await player();
  // Avatars (shapatars) are drawn from a 36-character UUID; better-auth's
  // new ids are 32 characters, and every such player gets the same green
  // placeholder. So, in this throwaway database, our players get UUIDs, as
  // the players imported from the old backend have (sqlite3 leaves foreign
  // keys off, and nothing references them yet but their sessions).
  for (const p of [...bots, hero]) {
    const id = randomUUID();
    sql(`begin; update session set user_id = ${q(id)} where user_id = ${q(p.id)}; update user set id = ${q(id)} where id = ${q(p.id)}; commit;`);
    p.id = id;
  }
  const game = GAME;
  sql(`insert into bucket (id, status, letters, category, user_created, date_created, date_updated) values (${q(game)}, 'waiting-for-players', ${q(LETTERS)}, ${q(TOPIC)}, ${q(bots[0].id)}, ${now - 600000}, ${now - 60000})`);
  DECOYS.forEach(([l, c], i) => {
    const id = randomUUID();
    sql(`insert into bucket (id, status, letters, category, user_created, date_created, date_updated) values (${q(id)}, 'waiting-for-players', ${q(l)}, ${q(c)}, ${q(bots[i + 1].id)}, ${now - 300000 * (i + 1)}, ${now - 300000 * (i + 1)})`);
  });
  for (const [i, b] of bots.entries()) await play(b, game, BOTS[i]);

  // warm every route the film visits (next dev compiles on first request)
  for (const p of ['/', `/buckets/play/${game}`, `/buckets/vote/${game}`, `/buckets/view/${game}`, '/api/buckets/homepage']) {
    await fetch(BASE + p, { headers: { Cookie: hero.cookie } }).then((r) => r.text());
  }

  const blocked = [];
  const sync = () => page_.evaluate(() => {
    if (window.__sync) return;
    const t0 = new Map();
    window.__sync = async (t) => {
      for (const a of document.getAnimations()) {
        if (!t0.has(a)) t0.set(a, t);
        try { a.pause(); a.currentTime = Math.max(0, (t - t0.get(a)) * 1000); } catch {}
      }
    };
  });
  let page_;

  await film('yarda', {
    url: BASE + '/',
    // 960 x 540 at dsf 4: 4K, and the play card large in the frame
    viewport: { width: 960, height: 540 }, dsf: 4,
    before: async (page, context) => {
      page_ = page;
      // in every document: PostHog's and Sentry's beacons go nowhere (a
      // beacon can slip past page.route), and the dev-only badges (React
      // Query devtools, Next's error toast) are hidden
      await context.addInitScript(() => {
        // PostHog opted out, by its own switch (its timers also trip on the paused clock)
        try { localStorage.setItem('__ph_opt_in_out_phc_local_film_dummy', '0'); } catch {}
        const dead = (u) => /^\/(ingest|monitoring)\b/.test(new URL(String(u), location.href).pathname);
        const beacon = navigator.sendBeacon?.bind(navigator);
        navigator.sendBeacon = (u, d) => (dead(u) ? true : beacon(u, d));
        const f = window.fetch.bind(window);
        window.fetch = (u, o) => (dead(u instanceof Request ? u.url : u) ? Promise.resolve(new Response('{}', { status: 200 })) : f(u, o));
        const open = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function (m, u, ...r) { return open.call(this, m, dead(u) ? 'data:application/json,{}' : u, ...r); };
        const css = () => {
          const st = document.createElement('style');
          st.textContent = '.tsqd-parent-container, .tsqd-open-btn-container, nextjs-portal { display: none !important }';
          document.head.append(st);
        };
        if (document.head) css(); else document.addEventListener('DOMContentLoaded', css);
      });
      await context.addCookies([{ name: 'better-auth.session_token', value: hero.token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
      await context.route('**/*', (r) => {
        const u = new URL(r.request().url());
        const local = (u.hostname === 'localhost' || u.hostname === '127.0.0.1') && u.port === String(PORT);
        if (local && !/^\/(ingest|monitoring)\b/.test(u.pathname)) return r.continue();
        blocked.push(r.request().method() + ' ' + u.href.slice(0, 100));
        return r.abort();
      });
    },
  }, async (h, page) => {
    // a navigation outside the harness: wait for it in real time, let the
    // page's clock run a little so React settles, keep the clock paused
    const settle = async () => {
      await h.idle(8000);
      await page.clock.runFor(400).catch((e) => console.log('page timer threw:', e.message.split('\n')[0]));
      await sync();
    };
    // a client-side navigation needs the page's timers: run its clock,
    // filming nothing, until the URL (and the page) has changed
    const reach = async (re, ready) => {
      for (let i = 0; i < 300; i++) {
        if (re.test(page.url()) && (!ready || await ready.count())) return settle();
        await page.clock.runFor(100).catch((e) => console.log('page timer threw:', e.message.split('\n')[0]));
        await sleep(100);
      }
      throw new Error('never reached ' + re);
    };
    const box = async (loc) => { const b = await loc.boundingBox(); if (!b) throw new Error('no box'); return b; };

    // 1. the homepage: the game in the New row, clicked
    await settle();
    await page.locator(`[id="${game}"]`).waitFor();
    const card = await box(page.locator(`[id="${game}"]`));
    await h.move(card.x + card.width * 0.45, card.y + card.height * 0.5, 0.55);
    await h.click();
    await reach(/\/buckets\/play\//, page.locator('textarea'));

    // 2. the letters and the topic; the sentence typed into them
    const ta = page.locator('textarea');
    await ta.waitFor();
    await ta.focus();
    await h.wait(0.1);
    await h.type(HERO, 0.05);
    await h.wait(0.35);
    // down to the button, under the fold at this size
    await h.move(480, 420, 0.2);
    await h.scroll(220, 0.45);
    const submit = await box(page.getByRole('button', { name: 'Submit' }));
    await h.move(submit.x + submit.width * 0.5, submit.y + submit.height * 0.55, 0.35);
    await h.click();
    // the server action answers in real time; the page then routes home
    await reach(new RegExp('^' + BASE + '/$'));

    // the five-minute grace, skipped: what the ticker would do
    sql(`update bucket set status = 'waiting-for-judgements', date_ready = ${Date.now() - 360000}, date_updated = ${Date.now()} where id = ${q(game)}`);
    const ids = playIds(game);
    const heroPlay = ids[hero.id];
    await vote(bots[0], game, heroPlay, [{ emotion: '1', play: heroPlay }]);
    await vote(bots[1], game, heroPlay, [{ emotion: '5', play: heroPlay }]);
    await vote(bots[2], game, ids[bots[1].id], [{ emotion: '5', play: ids[bots[1].id] }, { emotion: '1', play: heroPlay }]);

    // 3. the vote
    await page.goto(`${BASE}/buckets/vote/${game}`);
    await settle();
    // the list and its button in view (the letters scroll off the top)
    await page.getByRole('button', { name: 'Submit Vote' }).evaluate((b) => b.scrollIntoView({ block: 'end' }));
    await page.clock.runFor(100);
    // the favourite: the first other sentence clear of the header
    const labels = page.locator('label');
    let fav, fb;
    for (let i = 0; i < await labels.count(); i++) {
      const l = labels.nth(i), b = await box(l);
      if (b.y > 90 && !(await l.innerText()).includes('Grumpy')) { fav = l; fb = b; break; }
    }
    console.log('voting for', (await fav.innerText()).trim());
    await h.move(fb.x + fb.width * 0.35, fb.y + fb.height * 0.5, 0.4);
    await h.click();
    await h.wait(0.1);
    const face = await box(fav.locator('button'));
    await h.move(face.x + face.width / 2, face.y + face.height / 2, 0.3);
    await h.click();
    await h.idle(1500);
    const star = await box(page.locator('[role=dialog] button, [data-radix-popper-content-wrapper] button').first());
    await h.move(star.x + star.width / 2, star.y + star.height / 2, 0.25);
    await h.click();
    const sv = await box(page.getByRole('button', { name: 'Submit Vote' }));
    await h.move(sv.x + sv.width * 0.5, sv.y + sv.height * 0.55, 0.35);
    await h.click();
    await reach(new RegExp('^' + BASE + '/$'));
    await vote(bots[3], game, heroPlay, [{ emotion: '5', play: heroPlay }]);
    if (sql(`select status from bucket where id = ${q(game)}`) !== 'concluded') throw new Error('the game did not conclude');

    // 4. the results
    await page.goto(`${BASE}/buckets/view/${game}`);
    await settle();
    await h.move(700, 380, 0.01);
    // a little, keeping the winning sentence (3 votes) in view
    await h.scroll(120, 0.9);
    await h.wait(0.5);
  });

  console.log('browser requests blocked:', blocked.length ? '\n  ' + blocked.join('\n  ') : 'none');
  const guard = existsSync(join(W, 'guard.log')) ? readFileSync(join(W, 'guard.log'), 'utf8').trim() : '';
  const hosts = {};
  for (const l of guard ? guard.split('\n') : []) { const k = l.replace(/^.* blocked /, ''); hosts[k] = (hosts[k] ?? 0) + 1; }
  console.log('server connections blocked (guard.log):', guard ? hosts : 'none');
  console.log('posthog requests sunk locally:', sunk);
} finally {
  stop();
  sink.close();
}
