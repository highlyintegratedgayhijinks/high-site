# Abe Smith card: hover loop

Abe (the smiley) walks a loop round the town clearing at night and ends where he
started. Fireflies (the asterisks) and the little critters wander, the lake and
the grass shimmer, and the woods' lit edge moves with his sight. Everything is
drawn by the game itself, captured frame by frame from its web build. It uses the
same framing as the current still (`public/img/abesmith/town@2x.png`): the town
to the right, 1 game px = 1 CSS px = 2 device px.

## Files
- `abesmith.webm`: VP9, 2000x568, 30 fps, 240 frames = 8.0 s, no audio, ~535 KB
- `abesmith.mp4`: H.264 High, yuv420p, faststart, 2000x568, 30 fps, 8.0 s, no audio, ~529 KB
- `poster.png`: frame 0 exactly (lossless, 47 KB, smaller than a JPEG would be)
- `plan.json`: the key schedule (made by `scripts/makeplan.cjs`)
- `scripts/`: everything below. `scripts/make.sh` rebuilds all three files.
- `src/bin/abe-smith.bin`: a copy of the .app's executable (sha1 911ecfa0…, the
  same as `~/Downloads/abe-smith.app` and the zip). `src/web/`: the web build
  extracted from it.

## Source
`~/Downloads/abe-smith.app` (v0.9.3, `net.nerdship.abesmith`) is a **Tauri** app.
Its web build (a Dart game compiled to JS, `main.dart.js`, drawn to a canvas with
the bitmap fonts) is compiled into the Mach-O executable. Each asset is stored
brotli-compressed. `build-identity.json` names source commit `f324efebb185…`.
The .app was never launched.

`scripts/extract-tauri.js <binary> <outdir>` reads the asset table in
`__DATA_CONST`/`__DATA`: (path ptr, len, data ptr, len) quads with
chained-fixup pointers, decoding the low 36 bits as the file offset. It then
brotli-decompresses each asset with node's zlib. This yields 18 files: index.html,
main.dart.js (8.7 MB), fonts, font PNGs and a debug page.

Served with `serve /tmp/layout-prop/clips/abesmith/src/web 5296`.

## Capture (deterministic)
`scripts/capture.cjs <seed> plan.json <outdir>`: headless Chromium, viewport
2400x800 CSS at deviceScaleFactor 2. At that size the map panel is ~1340x620 CSS,
so the card's 1000x284 window fits inside it, and the camera holds still on the
town.
- `scripts/seed.js` (init script) pins every source of chance. The game seeds its
  `rng` and `visualRng` from `DateTime.now()`, so `Date.now` is pinned to
  2026-12-21 17:10 UTC + seed seconds, plus the virtual clock.
  `Math.random` and `crypto.getRandomValues` come from mulberry32(seed).
  The seed picks the night: **seed 11** has the most fireflies and critters
  (I surveyed seeds 1–12).
- `scripts/fakeclock.js` (init script) replaces `requestAnimationFrame` and
  `performance.now` with a virtual clock. With `?manual` it never runs by itself:
  `window.__step(1000/30)` runs exactly one game refresh. The game's tick uses
  the rAF timestamp and its delta, so every refresh is one 1/30 s frame.
- The steps: boot, then 30 frames, `n` (new Smith), 15 frames, `Enter` (create,
  which drops you in the Town), 45 frames. Then for each of 255 frames: press
  that frame's keys, step once, and screenshot the clip
  `{x:458, y:335, width:1000, height:284}` CSS. That is 2000x568 device px at an
  even device offset (916, 670), so glyph pixels stay 2x2 and line up with the
  4:2:0 chroma blocks.
- I found the clip rect by template-matching the current still against a full
  shot (`scripts/match.cjs town@2x.png shot.png` gives device offset 916,670 for
  every seed). The town map and Abe's start tile are the same in every run, so
  this framing matches the still.
- Two runs give byte-identical frames.

The walk (`scripts/makeplan.cjs`): after 15 idle "pre" frames and 12 more idle
frames, Abe moves one tile every 10 frames (3 tiles/s): left 4, down 2, right 6,
up 2, left 2, with a 6-frame pause at each corner. 16 moves, the last at frame
186. He then stands on his start tile until the end.

## Loop seam
`scripts/assemble.cjs work/raw work/final 15 15` drops the 15 pre frames. It
crossfades the last 15 frames (0.5 s) linearly into those pre frames, which are
the idle frames that lead straight into frame 0. Abe is on his start tile in both,
so only the drifting fireflies and critters fade from one place to another.

## Encode
```
ffmpeg -framerate 30 -i work/final/g%04d.png -c:v libvpx-vp9 -pix_fmt yuv420p -crf 20 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -an abesmith.webm
ffmpeg -framerate 30 -i work/final/g%04d.png -c:v libx264 -pix_fmt yuv420p -crf 14 -preset veryslow -tune animation -movflags +faststart -an abesmith.mp4
cp work/final/g0000.png poster.png
```
`sh scripts/make.sh` runs the whole thing (the server on :5296 must be up). The mp4
and poster come out byte-identical on a rerun. The webm comes out of the same
frames but is not byte-identical (VP9 row-mt).

## Checked
- I looked at decoded frames 0, 60, 120, 180 and 239, and at last against first:
  the seam is near-identical. Zoomed to 4x, the glyph pixels are clean blocks with
  no smear in either codec.
- Both files play in headless Chromium (2000x568, 8 s).
- Half card (525x220 CSS at `object-position: 0% center`): there `cover` scales
  the clip to 0.775, as it already does the still. Abe stays in view the whole
  time, but in the right ~30% of the card, right of the text. The house is cropped
  off there, as it is in the still.
- The walk keeps clear of the left text area and of the bottom-right button on the
  full card (the button sits over the woods and the lake's edge). In the half card,
  the bottom leg of the walk passes ~27 CSS px above the button's top edge.

## Doubts
- Frame 0 is not the current still pixel for pixel: same framing and town, but the
  fireflies and critters are in other places, and the night's light is slightly
  different. `poster.png` can replace `town@2x.png` (and a 1x
  downscale replace `town.png`) for a seamless start.
- The game is turn-based, so the critters only move when Abe does. While he stands
  still at the start and end, only the ambient shimmer moves.
