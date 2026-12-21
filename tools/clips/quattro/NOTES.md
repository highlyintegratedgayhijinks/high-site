# Quattro hover clip

The card's still (`high/public/img/quattro/machine@2x.png`, the itch banner's machine with no
wordmark and no pieces) brought to life the way the game moves: the machine's face turns a
quarter at a time, the way the crank turns the stage. It goes four times round, settling onto each
side with a slight overshoot. The googly eyes in the portholes ride round with it. Their pupils
lag behind the turn and swing back (a damped spring), and the eyes blink now and then (the
game's 160 ms blink, with its half and shut lids).

There is no car in Quattro. "Steering" here means what the game calls steering: turning the
stage with the crank.

## Files
- `quattro.webm`: VP9, CRF 8, 1000 x 440, 30 fps, 240 frames = 8.0 s, about 742 KB, no audio
- `quattro.mp4`: H.264 High, CRF 8, yuv420p, +faststart, the same frames, about 665 KB
- `poster.png`: frame 0, 1000 x 440. It is **pixel-identical** to `machine@2x.png`, so the
  clip can start over the still with no visible change.
- `tools/`: everything needed to make it again (see below); `check/`: the verification images.

Both videos are tagged BT.709 (matrix, primaries, transfer), limited range. In headless Chrome
the violet decodes as #beaaed against the still's #beaaf0.

## Pixels
Everything is drawn at 500 x 220 game px, one pixel per game pixel, then doubled with
nearest-neighbour, so each game pixel is a 2x2 block on even coordinates and the 4:2:0 chroma
lines up with game pixels. The face turns in whole degrees and is resampled nearest-neighbour,
the same inverse mapping the game's `src/rotate.c` uses. Mid-turn frames therefore have the
game's own 1-bit jaggies and moiré in the dot and hatch textures. Encode quality: about 44 dB
PSNR against the source frames (checked on the CRF 18 test encode; CRF 8 is higher).

## Timeline (`tools/frames.mjs`)
- Each 60-frame segment is a 20-frame rest, a 20-frame turn (cubic ease-in, back-out with about
  4° of overshoot), then a 20-frame rest. Four segments make 360° clockwise.
- Pupils follow `phi'' = -w0² phi - 2 z w0 phi' - theta''`, with a period of 0.65 s + 0.05 s per
  eye and z = 0.42. The simulation runs two loops and keeps the second, so it is periodic.
  Pupils settle (under 6°) before frame 0, and the 12-spot pupil quantisation of
  `Eyes.pupilSpot` is reproduced.
- Blinks, as [eye, first frame]: [0,52] [3,96] [1,131] [5,168] [2,203] [4,226] [0,150].
- The loop seam falls during a rest: the last frame (239, at 360°) and frame 0 are the same
  picture.

## How the still was made (reconstructed)
No script for `machine.png` was committed. `high` commit c66545b only says "the banner's
machine plate". Reconstruction: `quattro/tools/cover.lua`'s art at `Cover.size(500, 220,
false, 100)`, which puts the machine centre at (249, 100). The backdrop still keeps clear of where
the wordmark would go, but the art has no wordmark and no pieces, and is tinted as
`tools/cover.mjs` does it (face #beaaf0, eyes white). `tools/clip-extra.lua` is appended to
`cover.lua` in a temporary file to draw those layers. The result matches the committed still to
the pixel.

## Remake
```
./tools/encode.sh      # needs pdpreview on PATH, node, ffmpeg; reads ~/htdocs/quattro (QUATTRO=... to override)
```
1. `node tools/layers.mjs` runs `pdpreview render` from the quattro repo (commit 4e114b4) with
   `cover.lua` and `clip-extra.lua` as `--pre`. It renders `art`, the `face` and `disc` masks,
   and the rotor (the art at 500 x 240, the centre 10 px lower, so turning brings nothing in from
   off-card), and writes `scratch/layers.json`.
2. `node tools/frames.mjs --raw scratch/frames.rgb` writes 240 frames of 500 x 220 rgb24.
   `--png N` writes a single frame; `--angles` prints the face angle and pupil lag per frame.
3. The ffmpeg commands in `encode.sh`:
   - scale: `scale=1000:440:flags=neighbor+full_chroma_inp+full_chroma_int:out_color_matrix=bt709:out_range=tv,format=yuv420p`
   - webm: `-c:v libvpx-vp9 -crf 8 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -g 240`
   - mp4: `-c:v libx264 -preset veryslow -crf 8 -tune animation -g 240 -movflags +faststart`
   - both get the BT.709 tags.

## Checks
- `node tools/diff.mjs poster.png ~/htdocs/high/public/img/quattro/machine@2x.png` reports 0
  differing pixels.
- Frames 0, 60, 120, 180, 239 and 32 (mid-turn) were extracted from the webm and looked at
  (`check/sheet-a.png`, `check/sheet-b.png`). 239 against 0 shows no jump.
- Half-card crops at 1050 x 440 (the 1.05x cover scale, centred): `check/half-32.png` and
  `check/half-120.png`.
- `NODE_PATH=~/htdocs/toolbox/node_modules node tools/check.cjs` runs headless Chromium at DPR 2
  with `tools/card.html`: the webm in a 525 x 220 card next to the still, and the mp4 in a
  366 x 220 card, with the wordmark at the card's CSS position. Both decode (1000 x 440, 8 s),
  there are no console errors, `image-rendering: pixelated` keeps the video crisp, and the
  wordmark registers with the video exactly as with the still (`check/chrome-*.png`).

## Doubts
- At the half card's 1.05x scale, Chrome's nearest-neighbour row and column picking for the
  video can land one device pixel off from the `<img>` (PSNR between the two is only 24 dB,
  from a one-pixel offset, not blur). During the 250 ms crossfade that may show as a faint
  shimmer. At exact sizes (500 x 220 CSS) it would not.
- `full-32.png`: in a full-row 1000 x 220 card, cover scales the art to 2 CSS px per game px and
  the wordmark hides most of the face. That is true of the still too, not something the clip
  adds.
- The mid-turn frames alias the way the game itself does. That is intended, not smoothed.

# Wordmark blink (`logo-blink/`)

The owner asked for "the Q blink". In the game it is the **O** that blinks: its lid comes down
over the dark middle. The Q is the other eye, whose pupil swings (the title calls it the
googly eye). So this is the game's existing O blink. The machine clip is unchanged. The blink
belongs on the logo layer, not baked into the clip, because the wordmark is a separate image
over it.

## Files
- `logo-blink.png`: 1204 x 62, 4 frames of 301 x 62 side by side, transparent, 6 KB
- `logo-blink@2x.png`: 2408 x 124, 4 frames of 602 x 124, every pixel doubled, 21 KB
- Frames: 0 open, 1 half, 2 shut, 3 half. Frame 0 equals `high/public/img/quattro/logo.png`,
  and the @2x frame 0 equals `logo@2x.png`, RGBA pixel for pixel (`tools/same.mjs`: 0
  differing).
- `blink.css`: the `.quattro-logo-blink` box (the logo's own `left`/`top`/size), the sheet as
  an `image-set` background, and the keyframes. `demo.html` shows it over the still and over
  the machine clip in 525 x 220 cards.
- `tools/blink.mjs` and `tools/logo-extra.lua` remake the sheets: `node tools/blink.mjs`.
  `tools/check.cjs` is the headless check. Shots are in `check/`.

## How it's made
`tools/logo-extra.lua` is appended to `quattro/tools/cover.lua`. pdpreview then draws
`Title.parts.drawLogo(x, y, LOOK, lid)` for lid nil, 'half' and 'shut'. These are the game's own
lid images from `oLid` in source/title.lua (lines 138-161), drawn at the still's placement
(`Cover.size(500, 220, false, 100)`). Each mask is tinted and bordered exactly as
`tools/cover.mjs` does it: the 5-shade gradient with a 2x2 dither, then black within 1.5 px, a
white outline to 2.5 px, black to 4.5 px. The gradient rows are taken from the open wordmark.
Each frame is cut to the card's logo box: columns 98-398 and rows 69-130 of the 500 x 220 still.

## Timing
The game's, quoted from the quattro repo (4e114b4):
- `source/view.lua:43`: `local BLINK_MS <const> = 160`
- `source/view.lua:47-49`: `View.blinking(ms)` returns `(ms >= 40 and ms < 120) and 'shut' or
  'half'` within the 160 ms. So it is half for 40 ms, shut for 80 ms, half for 40 ms.
- `source/view.lua:57`: the first blink comes `now + math.random(500, 7000)` ms in.
- `source/view.lua:59`: after each blink, the next comes `now + math.random(2000, 7000)` ms
  later. The gap is uniformly random, 2 to 7 s.
- `source/title.lua:502`: the title draws the O with `View.lid(oEye, now)`, so it uses that
  random timing.
- `source/title.lua:38,41`: the launcher card's loop (20 fps, 5 s) blinks the O once, at
  `CARD_O_BLINK = 2.1` s.

On the card, CSS cannot be random, so it runs an 8 s cycle (the machine clip's length) with two
blinks, at 2.20 s and 6.10 s. That gives gaps of 3.9 s and 4.1 s, inside the game's 2-7 s. Both
fall in the clip's rests and miss its porthole blinks. The durations are uneven (1:2:1), so
`steps()` alone won't do. `blink.css` uses keyframes with `step-end`:

```css
.quattro-logo-blink { animation: quattro-blink 8s step-end infinite; background-size: 1204px 62px; }
@keyframes quattro-blink {
  0% { background-position: 0 0; }
  27.5% { background-position: -301px 0; }   /* 2.20 s half */
  28% { background-position: -602px 0; }     /* 2.24 s shut */
  29% { background-position: -903px 0; }     /* 2.32 s half */
  29.5% { background-position: 0 0; }        /* 2.36 s open */
  76.25% { background-position: -301px 0; }  /* 6.10 s */
  76.75% { background-position: -602px 0; }
  77.75% { background-position: -903px 0; }
  78.25% { background-position: 0 0; }
  100% { background-position: 0 0; }
}
```

To make it random like the game, have JS add a class every 2-7 s that runs a one-shot 160 ms
`step-end` animation: `0% -301px` (half), `25% -602px` (shut), `75% -903px` (half), `100% 0`.
Remove the class on `animationend`.

Frame 0 is the logo, so the sheet can stay in place at rest with the animation paused. Keep
the `<img alt="Quattro">` for accessibility, or give the div `role="img"` and an `aria-label`
as the demo does.

## Checks
Headless Chromium at DPR 2 (`NODE_PATH=~/htdocs/toolbox/node_modules node
logo-blink/tools/check.cjs`). The animation was seeked with the Web Animations API to 1.0,
2.22, 2.28, 2.34, 2.4, 6.12, 6.18, 6.24 and 6.3 s. Computed `background-position` read 0,
-301, -602, -903, 0, -301, -602, -903, 0, as intended. There were no console errors or failed
requests. In the shots (`check/states-still.png`, `check/shut-over-clip.png`) the wordmark
stays crisp and registered on the still and on the clip; the half lid covers the O's top half,
and the shut lid shows its curved lash line.

# Wordmark card loop (`logo-card/`)

Owner: "The Q pupil should move too like in the card anim". This layer replays the Playdate
launcher card's 5 s loop (`Title.card`, quattro source/title.lua): the Q's pupil swings as the
card rocks, and the O blinks. It is a separate layer for the wordmark and leaves
`logo-blink/` and the machine clip untouched. Use it instead of `logo-blink`; it already
contains the blink.

## Files
- `logo-card.png`: 2107 x 124, 17.5 KB. `logo-card@2x.png`: 4214 x 248, 73 KB.
- 14 distinct cells of 301 x 62 CSS, 7 to a row and 2 rows. The two rows keep the @2x sheet
  under 8192 px wide, a texture limit on some phones. The loop's 100 frames, with identical ones
  merged, come down to 12 pupil places plus 2 lid states.
- Cell 0 equals `logo.png`, and the @2x cell 0 equals `logo@2x.png`, RGBA pixel for pixel.
- Because the 14 cells fit easily in one sheet, the whole wordmark is swapped per frame. There
  are no separate small region sheets, so there are no seams to line up.
- `logo-card.css`: the `.quattro-logo-card` box (the same left, top and size as
  `.quattro-logo`) and the keyframes, generated.
- `frames.json`: every frame (time, cell, pupil place, angle, lid), the cells with their
  background-positions, and the runs.
- `demo.html`: the loop over `machine@2x.png` and over `quattro.webm` in 525 x 220 cards, plus
  reference cards with the plain `logo.png` `<img>`.
- `tools/card.mjs` plus `tools/card-extra.lua` remake everything: `node tools/card.mjs`.
- `tools/check.cjs`, `vs-logo.mjs`, `vs-cells.mjs` and `logo-region.mjs` are the checks.

## How it's made
`card-extra.lua` is appended to `tools/cover.lua` and run in pdpreview. It steps the Q's pupil
exactly as `Title.card` does, with the same constants and the same `swing()`, and works out its
pixel place with `drawLogo`'s own formula. The O's lid comes from `View.blinking`.

In JS, each frame's mask is assembled from the game's masks: the letters alone on the Q side
plus the pupil sprite at its place, and the whole wordmark with the frame's lid on the O side.
On frames 10, 43 and 63 I checked the assembled masks against the game's own full `drawLogo`
render, and 0 pixels differ.

Each mask is then tinted and bordered as `tools/cover.mjs` does it and cut to the `logo.png`
box.

## The game's timing (quattro 4e114b4)
- `source/title.lua:38`: `local CARD_FPS <const>, CARD_LOOP <const> = 20, 5`, so 20 fps and
  100 frames.
- `title.lua:39`: `CARD_ROCKS = {{at = 0.1, deg = -35}, {at = 2.8, deg = 30}}`. "Down" tips this
  far and back.
- `title.lua:40`: `ROCK_S = 0.5`, each rock lasting 0.5 s on a half-sine.
- `title.lua:524-536`: the simulation runs `n = ceil(1/20/0.011)` = 5 steps a frame. The gravity
  vector is `(G sin a, G cos a)` with `G = 400` (eyes.lua:9), and the pupil swings
  `swing(q, Logo.q.reach, DAMP, ...)`.
- `title.lua:16`: `DAMP = 5`. `title.lua:18`: `STEP = 0.011`. `title.lua:478-481`: `swing()`.
- `title.lua:41`: `CARD_O_BLINK = 2.1`. `title.lua:547`:
  `drawLogo(x, CARD_LOGO_Y, q.th, View.blinking((t - CARD_O_BLINK) * 1000), SHADED)`.
- `view.lua:43,47-49`: the blink is 160 ms (half for 40 ms, shut 40-120 ms, then half). At
  20 fps that gives frame 42 half, 43-44 shut, 45 half.

## Frames (time in ms and length, then cell)
0+250 c0 · 250+50 c1 · 300+100 c2 · 400+50 c3 · 450+50 c4 · 500+50 c5 · 550+50 c6 · 600+50 c5 ·
650+50 c4 · 700+50 c3 · 750+50 c2 · 800+50 c1 · 850+50 c0 · 900+350 c7 · 1250+850 c0 ·
2100+50 c8 (half) · 2150+100 c9 (shut) · 2250+50 c8 · 2300+650 c0 · 2950+100 c7 · 3050+50 c10 ·
3100+50 c11 · 3150+200 c12 · 3350+50 c11 · 3400+50 c13 · 3450+50 c10 · 3500+50 c7 ·
3550+50 c0 · 3600+350 c1 · 3950+1050 c0.

The runs are uneven, so the CSS uses `step-end` keyframes. Frame f starts at f% of the 5 s
loop. See `logo-card.css`; it begins:

```css
.quattro-logo-card { animation: quattro-card 5s step-end infinite;
  background: image-set(url(logo-card.png) 1x, url(logo-card@2x.png) 2x) 0 0 / 2107px 124px no-repeat; }
@keyframes quattro-card {
  0% { background-position: 0px 0px; }
  5% { background-position: -301px 0px; }
  6% { background-position: -602px 0px; }
  ...  /* 30 runs */
  79% { background-position: 0px 0px; }
  100% { background-position: 0 0; }
}
```

The loop's last frame and its first are both cell 0, at rest, so it loops cleanly. It is 5 s
against the machine clip's 8 s; they are not meant to stay in sync.

## Checks
Headless Chromium at DPR 2 (`NODE_PATH=~/htdocs/toolbox/node_modules node
logo-card/tools/check.cjs`).
- **Seeks:** the animation was seeked with the Web Animations API to 0, 0.3, 0.55, 2.12, 2.18,
  3.2, 3.42 and 4.9 s. The computed background-positions were the expected cells.
- **Errors:** no console errors or failed requests.
- **Frame 0:** at 0 s, the wordmark over the still and over the clip equals `logo@2x.png` on
  all 56,812 opaque pixels. The sheet card over the clip is also identical to the `<img>` card
  over the clip, across the whole card.
- **Every seek:** the wordmark equals its cell's pixels, 0 differing.
- **No bleed:** outside the wordmark, and in its transparent holes, every seeked shot equals the
  0 s shot. Nothing from neighbouring cells shows.
- **Placement:** Chrome puts `calc(50% - 152px)` on a 525 card at 111 CSS px (device column
  222). It snaps 110.5 up, the same for the `<img>` and the sheet.
- **Shots read:** `check/moments.png` shows the pupil at rest, swung left (0.55 s), swung right
  (3.2 s), and the O shut (2.18 s). `check/b-3.2.png` shows the same over the clip.
- **Background:** the still behind the wordmark can sample its 1.05x scale differently
  depending on where the card sits on the page, so two cards at different heights differ in the
  background. That is not the wordmark.
