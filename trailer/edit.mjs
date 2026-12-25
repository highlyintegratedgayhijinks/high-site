// The HIGH studio trailer: the edit. Everything that says when or what is
// here; the other scripts only read it.
//
// The cut is on the music's beat grid. "Knock Yourself In" (Ozzed, 8-bit
// Empire, CC BY-SA 3.0) runs at 150.67 BPM with its first downbeat 0.335 s
// into the file (measured: music.mjs --grid). The ident plays first, on its
// own sting; the music's first downbeat lands as it ends, at 2.0 s.
//
// Two cuts, chosen by the CUT environment variable:
//   v1 (default)  what's shipped, as on the homepage: 20 projects, 1:26, the
//                 track spliced from bar 20 to bar 44. Into out/.
//   CUT=v2        the /future/ catalogue too (and Eidolon, Hidden Maze):
//                 30 projects, 2:04, the whole track, no splice. Into out/v2/.
import { homedir } from 'node:os';

export const CUT = process.env.CUT === 'v2' ? 'v2' : 'v1';
export const OUTDIR = CUT === 'v1' ? 'out' : 'out/v2';
export const TAG = CUT === 'v1' ? '' : '-v2';   // in the deliverables' names

export const FPS = 30;
export const W = 1920, H = 1080;
export const BPM = 150.67;
export const BEAT = 60 / BPM;
export const MUSIC_FIRST_DOWNBEAT = 0.335; // s into the file
export const T0 = 2.0;                      // the trailer's beat 0
export const at = (beat) => T0 + beat * BEAT;

const HT = homedir() + '/htdocs';
const PRJ = homedir() + '/Documents/PROJECTS/HIGHLY INTEGRATED GAY HIJINKS';
export const IDENT = { file: HT + '/high-ident/out/high-ident-2160p.mp4', sting: HT + '/high-ident/out/sting.wav', dur: 2.0 };
export const MUSIC = {
  file: 'music/knock-yourself-in.mp3',
  // the trailer plays the file up to bar spliceFromBar, then jumps to bar
  // spliceToBar and runs to the track's own end: a real ending, not a fade.
  // Both are phrase starts, and bar 44 opens like bar 20 does (splice.mjs:
  // 0.71 apart, where the track's own repeats are 0.44 to 0.7, and the old
  // cut from 40 to 72 was 1.16, an audible jump)
  // v2 is long enough for the whole track: no splice (null).
  spliceFromBar: CUT === 'v1' ? 20 : null, spliceToBar: CUT === 'v1' ? 44 : null,
  lastDownbeat: 75,  // the track's final chord, in the file's bars
};

// Categories: the homepage's, in its colours (Catalog.astro).
export const CATS = {
  games: { name: 'Games', color: '#E70006', ink: '#fff' },
  incrementals: { name: 'Incrementals', color: '#5be37a', ink: '#000' },   // v2: /future/'s category
  playdate: { name: 'Playdate', color: '#ffc833', ink: '#000' },
  puzzles: { name: 'Puzzles and word games', color: '#54E2DC', ink: '#000' },
  tools: { name: 'Tools', color: '#D979FF', ink: '#000' },
  reference: { name: 'Reference', color: '#7f9cf5', ink: '#000' },
};

// Footage: a window of a project's own trailer, or of a capture made for this
// trailer (capture/*.mjs, into out/captures). crop is the part of the source
// frame shown (x, y, w, h in its pixels, 16:9), where the source has a
// caption burnt in to leave out. in: seconds into the source. pixel: pixel art
// (the Playdate games, 8 device px to a game pixel), shown 1:1, never scaled:
// a slow zoom smears their 1-px dither into uneven dots.
const CAP = new URL('./out/captures/', import.meta.url).pathname;
const ALL = {
  abesmith: { name: 'Abe Smith', line: 'What kind of Smith will you become?', where: 'itch.io', file: CAP + 'abesmith-cut.mp4', in: 0 },   // the teaser's logo, then gameplay (capture/abesmith-cut.sh)
  voidjunker: { name: 'Void Junker', line: 'These asteroids yearn to be mined…', where: 'Steam · itch.io', file: HT + '/void-junker/trailer/out/shots/preview-arcs.mov', in: 1.0 },
  micropigs: { name: 'Micropigs', line: 'Run a factory of little plastic pigs.', where: 'Browser · itch.io', file: HT + '/micropigs/trailer/out/shots/repeat-wide.mp4', in: 0.4, crop: [384, 0, 3072, 1728] },
  corerelay: { name: 'Core Relay', line: 'Bring all to the Core.', where: 'Browser · itch.io', file: HT + '/core-relay/trailer-data/ui.mp4', in: 10.6, crop: [160, 0, 1600, 900] },
  // the Playdate games, all in the same Playdate frame (toolbox/trailer/frame.mjs)
  shipshape: { name: 'Ship Shape', line: 'Follow the rules, ship the shapes!', where: 'Playdate · itch.io', file: CAP + 'shipshape.mp4', in: 1.6, pixel: true },
  quattro: { name: 'Quattro', line: 'Falling blocks on a stage you turn with the crank.', where: 'Playdate · itch.io', file: HT + '/quattro/builds/trailer.mp4', in: 12.6, pixel: true },
  lonearrow: { name: 'Lone Arrow', line: 'You’re an arrow, passed from bow to bow.', where: 'Playdate · itch.io', file: HT + '/lone-arrow/build/trailer.mp4', in: 9.6, pixel: true },
  tg4pd: { name: 'TG4PD', line: 'An unofficial Telegram client for Playdate.', where: 'Playdate · itch.io', file: CAP + 'tg4pd.mp4', in: 0, pixel: true },
  cadavra: { name: 'Cadavra', line: 'Write a story with strangers.', where: 'cadavra.net', file: HT + '/cadavra/trailer/out/cadavra-trailer.mp4', in: 43.0 },
  extravagaria: { name: 'Extravagaria', line: 'Puzzle games galore!', where: 'extravagaria.net', file: CAP + 'extravagaria.mp4', in: 2.2 },
  yarda: { name: 'Yarda', line: 'Build acronyms.', where: 'yarda.io', file: CAP + 'yarda.mp4', in: 0.767 },
  redattolo: { name: 'Redattolo', line: 'Che articolo è? Scoprilo parola per parola…', where: 'redattolo.vercel.app', file: CAP + 'redattolo.mp4', in: 3.4 },
  chromle: { name: 'Chromle', line: 'See the color, guess the hex.', where: 'chromle.vercel.app', file: CAP + 'chromle.mp4', in: 1.7 },
  winlight: { name: 'WinLight', line: 'Highlight anything. Zero muddy overlaps.', where: 'macOS · winlight.hijinks.uno', file: CAP + 'winlight.mp4', in: 1.6 },
  worldr: { name: 'Worldr', line: 'Build the worlds behind your stories.', where: 'worldr.net', file: CAP + 'worldr.mp4', in: 0.4 },
  mindvalley: { name: 'Mind Valley', line: 'See the pieces. Remember the secret.', where: 'App Store', file: CAP + 'mindvalley.mp4', in: 0.1 },
  keydraw: { name: 'KeyDraw', line: 'Draw with your keyboard!', where: 'keydraw.hijinks.uno', file: CAP + 'keydraw.mp4', in: 2.4 },
  atlas: { name: 'Atlas Mundi', line: 'An interactive atlas with lots of interesting data.', where: 'atlasmundi.net', file: CAP + 'atlas.mp4', in: 0.4 },
  highducks: { name: 'HIGHDUCKS', line: 'Every Disney comic, who made it, and everywhere it was printed.', where: 'highducks.hijinks.uno', file: CAP + 'highducks.mp4', in: 0.3 },
  pkers: { name: 'Pkers', line: 'Poche ragazze da quelle parti?', where: 'pkers.org', file: CAP + 'pkers.mp4', in: 0 },
  // v2 only: still in the works (catalog.ts's soon list), or not in the catalogue at all
  dejanuit: { name: 'Déjà Nuit', line: 'A whole night in the city, minute by minute.', where: 'Coming soon', file: CAP + 'dejanuit.mp4', in: 1.2 },
  burglarize: { name: 'Burglarize', line: 'Every night, three flats. Pick one and break in.', where: 'Coming soon', file: CAP + 'burglarize.mp4', in: 3.2 },
  eidolon: { name: 'A Pale Eidolon', line: 'A faceless figure goes down through a structure trying to remember people.', where: 'Coming soon', file: CAP + 'eidolon.mp4', in: 2.6 },
  'shipshape-ios': { name: 'Ship Shape', line: 'Follow the rules, ship the shapes!', where: 'iOS · coming soon', file: CAP + 'shipshape-ios.mp4', in: 4.0 },
  shaperino: { name: 'Shaperino', line: 'A shape-based clicker.', where: 'shaperino.hijinks.uno', file: CAP + 'shaperino.mp4', in: 4.3 },
  iwanttoplaythisgame: { name: 'I want to play this game', line: 'Mentalize. Reify. Pulverize. Purify.', where: 'iwtptg.hijinks.uno', file: CAP + 'iwanttoplaythisgame.mp4', in: 0.2 },
  liljunker: { name: 'Lil’ Junker', line: 'Drill rock, blast pirates, haul your ore down into the void.', where: 'Playdate · coming soon', file: CAP + 'liljunker.mp4', in: 0, pixel: true },
  pizzaspin: { name: 'Pizza Spin', line: 'Top it, flame it, spin it, serve it!', where: 'Playdate · coming soon', file: CAP + 'pizzaspin.mp4', in: 0, pixel: true },
  tinyatlas: { name: 'Tiny Atlas', line: '198 countries in your pocket: pan the planet!', where: 'Playdate · coming soon', file: CAP + 'tinyatlas.mp4', in: 0, pixel: true },
  hiddenmaze: { name: 'Hidden Maze', line: 'A maze you can’t see. Turn the box, find the slot.', where: 'Playdate · coming soon', file: CAP + 'hiddenmaze.mp4', in: 3.9, pixel: true },
};

// The timeline, in beats from T0 (4 to a bar). Each entry: [beat, beats, kind, …].
// Every shelf starts on a bar. The music runs the file's bars 0 to 19, then
// 44 to its end, so the trailer's bar 20 is the file's bar 44.
const SHOTS_V1 = [
  // the intro: the site's own words, on the track's quiet first bars
  [0, 8, 'title'],
  [8, 8, 'friends'],
  [16, 4, 'cat', 'games'],
  [20, 8, 'clip', 'abesmith'],
  [28, 8, 'clip', 'voidjunker'],
  [36, 8, 'clip', 'micropigs'],
  [44, 8, 'clip', 'corerelay'],
  [52, 4, 'cat', 'playdate'],
  [56, 8, 'clip', 'shipshape'],
  [64, 8, 'clip', 'quattro'],
  [72, 8, 'clip', 'lonearrow'],
  [80, 8, 'clip', 'tg4pd'],
  [88, 4, 'cat', 'puzzles'],
  [92, 8, 'clip', 'cadavra'],
  [100, 6, 'clip', 'extravagaria'],
  [106, 6, 'clip', 'yarda'],
  [112, 6, 'clip', 'redattolo'],
  [118, 6, 'clip', 'chromle'],
  [124, 4, 'cat', 'tools'],
  [128, 6, 'clip', 'winlight'],
  [134, 6, 'clip', 'worldr'],
  [140, 6, 'clip', 'mindvalley'],
  [146, 6, 'clip', 'keydraw'],
  [152, 4, 'cat', 'reference'],
  [156, 8, 'clip', 'atlas'],
  [164, 6, 'clip', 'highducks'],
  [170, 6, 'clip', 'pkers'],
  // everything again, a cut every half beat; then the last line
  [176, 8, 'montage'],
  [184, 8, 'outro'],
  // the end: the thumbnail's picture, the footage in a tilted grid and the
  // square of the ident's first frame on a white plate. The ident plays,
  // the white grows to fill the screen, and the dot lands, with the sting
  // and the URL, on the track's last downbeat.
  [192, 16, 'end'],
];

const MONTAGE_V1 = ['abesmith', 'quattro', 'micropigs', 'atlas', 'voidjunker', 'keydraw', 'lonearrow', 'worldr',
  'corerelay', 'extravagaria', 'shipshape', 'highducks', 'cadavra', 'winlight', 'tg4pd', 'redattolo'];

// v2: the whole track, 76 bars. The categories as /future/ has them, with
// Incrementals after Games. The montage, the outro and the end sit on the
// same bars of the music as v1's (the file's bars 68, 70 and 72).
const SHOTS_V2 = [
  [0, 8, 'title'],
  [8, 8, 'friends'],
  [16, 4, 'cat', 'games'],
  [20, 8, 'clip', 'abesmith'],
  [28, 8, 'clip', 'voidjunker'],
  [36, 8, 'clip', 'dejanuit'],
  [44, 8, 'clip', 'burglarize'],
  [52, 8, 'clip', 'eidolon'],
  [60, 8, 'clip', 'shipshape-ios'],
  [68, 4, 'cat', 'incrementals'],
  [72, 8, 'clip', 'micropigs'],
  [80, 8, 'clip', 'corerelay'],
  [88, 8, 'clip', 'shaperino'],
  [96, 8, 'clip', 'iwanttoplaythisgame'],
  [104, 4, 'cat', 'playdate'],
  [108, 8, 'clip', 'shipshape'],
  [116, 8, 'clip', 'quattro'],
  [124, 8, 'clip', 'lonearrow'],
  [132, 8, 'clip', 'tg4pd'],
  [140, 8, 'clip', 'liljunker'],
  [148, 8, 'clip', 'pizzaspin'],
  [156, 8, 'clip', 'tinyatlas'],
  [164, 8, 'clip', 'hiddenmaze'],
  [172, 4, 'cat', 'puzzles'],
  [176, 8, 'clip', 'cadavra'],
  [184, 6, 'clip', 'extravagaria'],
  [190, 8, 'clip', 'yarda'],
  [198, 8, 'clip', 'redattolo'],
  [206, 6, 'clip', 'chromle'],
  [212, 4, 'cat', 'tools'],
  [216, 8, 'clip', 'winlight'],
  [224, 8, 'clip', 'worldr'],
  [232, 6, 'clip', 'mindvalley'],
  [238, 6, 'clip', 'keydraw'],
  [244, 4, 'cat', 'reference'],
  [248, 8, 'clip', 'atlas'],
  [256, 8, 'clip', 'highducks'],
  [264, 8, 'clip', 'pkers'],
  [272, 8, 'montage'],
  [280, 8, 'outro'],
  [288, 16, 'end'],
];
const MONTAGE_V2 = ['abesmith', 'liljunker', 'dejanuit', 'quattro', 'micropigs', 'burglarize', 'atlas', 'shaperino',
  'voidjunker', 'hiddenmaze', 'keydraw', 'eidolon', 'lonearrow', 'worldr', 'pizzaspin', 'shipshape-ios'];

export const SHOTS = CUT === 'v1' ? SHOTS_V1 : SHOTS_V2;
export const MONTAGE = CUT === 'v1' ? MONTAGE_V1 : MONTAGE_V2;
// the cut's projects, in ALL's order (the end grid deals them in it)
export const CLIPS = Object.fromEntries(Object.entries(ALL).filter(([id]) => SHOTS.some((s) => s[2] === 'clip' && s[3] === id)));

// the end, in beats from T0: the dot lands on the track's last downbeat
// (the file's bar 75 is v1's bar 51, v2's bar 75)
export const LAND_BEAT = 4 * (MUSIC.lastDownbeat - (MUSIC.spliceFromBar == null ? 0 : MUSIC.spliceToBar - MUSIC.spliceFromBar));
export const IDENT_LAND = 1.25;                       // high-ident's LAND
export const END_IDENT = at(LAND_BEAT) - IDENT_LAND;  // the end's ident starts here
export const END = at(LAND_BEAT) + 2.6;                // the last chord rings out, then a breath
