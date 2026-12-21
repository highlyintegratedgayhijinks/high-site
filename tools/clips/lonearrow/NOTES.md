# Lone Arrow: the hover loop

## v4 (current): the catch at the big bow

Owner's note on v3: "still see artifact behind big bow as it catches the arrow… the point of
the arrow… pac-manning… the black splotch".

- **The nocked arrow's point was cut flat.** The big bow's poses were drawn in 100 px cells, and
  the arrow, nocked at 2.2 x, ran past the cell's edge. They are now 120 px cells (6 to a sheet),
  in `render.mjs`.
- **A stray dot.** On the dive into the big bow, the one trail dot left in open sky shrank away
  beside the bow after the catch, and looked like a chomped arrowhead. The flights to and from the
  big bow now leave no trail (`timeline.mjs`, `bare`).
- Same story, timing and encode as v3: `NAME=lonearrow-v4 POSTER=poster-v4.png WCRF=18 sh tools/encode.sh`.

---

## v3 (superseded): no patches round the bows

Owner's note on v2: "bows have some strange clipped animation behind them".

**Files:**
- `lonearrow-v3.webm`: VP9, CRF 18, 1.01 MB.
- `lonearrow-v3.mp4`: H.264 yuv420p, CRF 14, faststart, 0.75 MB.
- Both are 1520 x 440, 30 fps, 252 frames = 8.4 s, with no audio.
- `poster-v3.png` is frame 0.
- `still-scene-v3.png` (760 x 220) and `still-scene-v3@2x.png` (1520 x 440) are the same frame.
- The story and timing are v2's, below.

**What it was.** There was no compositing fault: sprites were only ever their own pixels over the
live scene. `render.mjs --audit` draws every frame with and without its sprites, and the only
pixels the sprites change are the ink and halo colours. The two things seen were these:

1. **The cloud seam next to the bows.** v2 drifted the far clouds 8 px. Over the last second (7.4–8.4 s) it dissolved them back to where they began. Those clouds sit right behind the bow on the tree and the right-hand bow. So a dithered strip, as wide as the drift, flickered along the cloud's edge beside each bow. That was the "rectangular notch".
2. **Halos.** The game draws every bow and arrow twice: in white with 3 px wider lines, then in black. It also draws a white disc round an arrowhead and round a bow's peg.
   - On the Playdate that white melts into a white or dithered sky.
   - The itch lab colours it cream (#ffe6bd), so it filled each small bow's belly, ringed every arrowhead like a moon, and made blobs by the big bow's peg and string. (The lab's thin halo for the big bow still filled the narrow gaps.)

**The fix:**
- The far clouds (behind the bows and the pillar) stay still. Only the two big near clouds at the
  top drift, 16 px, with the same seam, and they are away from every bow.
- Bows and arrows get a rim on their outside only (`compose.js` `outsideHalo`):
  - It covers the clear pixels within r of the game's ink that the outside reaches without
    crossing ink. r is 1.5 for a bow's size and 2 for the big bow's size, which is lab.js's
    thin halo.
  - So each bow keeps a light outline and shows the sky inside its belly and round its peg. The
    arrowhead keeps its outline but no moon.
  - The ink is exactly the game's. Birds and trail dots keep the game's own halo.
- The look changes from today's still: the small bows used to be cream-filled leaves and the
  arrowhead had a moon. Every bow now has the same thin outline.

**Checks** (`check/v3/`, `check/web-v3-*.png`):
- `render.mjs --audit`: every frame's sprites change only ink and halo pixels.
- Every 6th frame of the decoded webm, through the whole loop, tiled and looked at: round the bow
  on the tree and the big bow (`bow-a-every6.png`, `bow-h-every6.png`), and round the middle and
  right bows (`bow-bc-every6.png`). Every frame of each catch and loose was looked at at full
  size, from the rendered frames. No patches, boxes or blobs, and the clouds behind the bows
  don't move.
- Frames 0, 25, 50, 75% and the last; the seam from 251 to 0; half-card crops at frames 0 and 189.
- Headless Chromium at 2x: both files load as 1520 x 440, 8.4 s, in 525, 1000 and 366 cards with
  the logo on top. No page errors (the failed requests are aborted range requests).

**To redo it:** as v2's, with `encode.sh` now defaulting to the v3 names. v2's tools are in
`tools/v2/` (copy them over `tools/` to remake v2), and v1's are in `tools/v1/`.

---

## v2 (superseded): the big bow takes part

Owner's note: "have the big bow participate".

**Files:**
- `lonearrow-v2.webm`: VP9, CRF 18, 1.05 MB.
- `lonearrow-v2.mp4`: H.264 yuv420p, CRF 14, faststart, 0.81 MB.
- Both are 1520 x 440, 30 fps, 252 frames = 8.4 s, with no audio.
- `poster-v2.png` is frame 0.
- `still-scene-v2.png` (760 x 220) and `still-scene-v2@2x.png` (1520 x 440) are the same frame, to
  replace `public/img/lonearrow/scene.png` / `scene@2x.png`.

The rules are the same as v1: 2 x 2 device px per game px on even coordinates, the game's own
`Render` through pdpreview, the lab's colours, and a seam made the same way.

**The story**, with frame 0 as the big bow's shot over the pillar:

1. The arrow comes in from the left to the bow on the tree, A.
2. A turns down (the game's spring), draws and looses it down to the big bow in front, H. H is the
   launcher card's bow, drawn 2.2 times a bow's size, with the lab's thin halo. On the way, the
   arrow grows to H's size, as it comes towards the viewer.
3. H catches it, turns (the spring, from its rest at −32°), draws and looses.
4. The arrow shrinks back to a bow's size over 0.3 s as it flies into the course, over the pillar,
   to the middle bow, B.
5. B sends it up to the right-hand bow, C, which looses it out of the top right. After 0.4 s it
   comes back in from the left.
6. Every bow that looses twangs, then eases back to its rest.

**Frame 0** is calm:
- H is empty and at rest (−32°, string slack), having just loosed.
- The arrow is on its trail over the pillar, tip at (454, 133): it rises from H's arrowhead and
  clears the pillar by about 10 px.
- Everything else is as in today's still. The difference from today's still: H holds no arrow and
  is not drawn, and the arrow and trail have moved.

**Timing:** each hold is 9 frames of turning, then a 1.2 s draw (the game quickens its draws from
2.4 s to 1 s as a run goes on), 45 frames in all.

**Aims**, worked out from the arcs:
- A to H: +26.87° (down).
- H to B: −13.78°.
- B to C: −26.76°.
- C out of the picture: −40°.

**What changed from v1** (v1's tools are in `tools/v1/`; copy them over `tools/` to remake v1):
- `timeline.mjs`:
  - Bows now have a size z. An arrow's z goes from the bow it leaves to the bow it reaches over
    `ZOOM_S`. The reach is CATCH_R x z, and the tip comes out TIP_OUT x z from the pivot.
  - A bow that has loosed eases back to rest: a smoothstep over 10 frames, starting 3 frames after
    it looses. In v1 it was the game's spring 8 frames after. The ease lets the big bow be at rest
    by frame 0, 13 frames after its shot.
  - N is 252.
- `poses.lua`: takes z and a cell size (CELL). `sprites.mjs`: renders sheets of 50 px cells (a
  bow's size) or 100 px cells (the big bow, and any arrow bigger than 1).
- `compose.js`: the big bow and big arrows get `thinHalo(pic, 2)`, as `lab.js` gives the big bows.
  The big bow is drawn after the others, in front, and the arrow and trail are drawn over the bows.
- `render.mjs`: H is posed like the others. It is no longer the lab's static `hero-normal-thin`.
- `encode.sh`: NAME and POSTER default to the v2 names.

**To redo it:**

    cd /tmp/layout-prop/clips/lonearrow/tools
    NODE_PATH=/Users/manfroze/htdocs/toolbox/node_modules node render.mjs
    WCRF=18 sh encode.sh
    cp ../frames1x/0000.png ../still-scene-v2.png; cp ../frames/0000.png ../still-scene-v2@2x.png

**Checks** (`check/v2/`, and `check/web-v2-*.png`):
- Frames 0, 63, 126, 189 and 251, decoded from the webm, looked at. The seam from 251 to 0 has no jump.
- Half-card crops at frames 0 and 189 (1050 x 440 from x 235).
- Every frame of the catch and the loose looked at full size: the arrow grows into H, H turns and
  draws, the string twangs, and the arrow shrinks away.
- Headless Chromium at 2x DPR: both files load as 1520 x 440, 8.4 s, played in 525, 1000 and 366
  cards with the logo on top. No page errors; the failed requests are aborted range requests.
- Every flight stays clear of the logo and the button.

**Doubts:**
- An empty, slack big bow at frame 0 is plainer than the still's fully drawn bow with its arrow.
  Frame 0 could be moved to while H is drawn, but then the arrow would not be on its trail.
- The arrow changing size is a liberty: the game draws every arrow at 1.
- Part of the trail over the pillar crosses the small far cloud, where its dots stand out less.

---

## v1 (superseded)

`lonearrow.webm` (VP9, CRF 18, about 1.0 MB) and `lonearrow.mp4` (H.264 yuv420p, CRF 14, faststart,
about 0.57 MB) are 1520 x 440, 30 fps, 240 frames = 8.0 s, with no audio. Every game pixel is a
2 x 2 block on even coordinates, so the 4:2:0 chroma falls on game-pixel boundaries.

- `poster.png` is frame 0.
- `still-scene.png` (760 x 220) and `still-scene@2x.png` (1520 x 440) are the same frame, in the
  format of `public/img/lonearrow/scene.png` / `scene@2x.png`, so they can replace them.

## What it shows

It is the card's own scene (the itch lab's dusk palette and the game's sprites), with the course in play:

- The left bow catches the arrow, turns to aim with the game's spring, draws (its smoothstep pull)
  and looses it.
- The arrow flies over the pillar to the middle bow, which sends it up to the right-hand bow.
- That bow looses it out of the top right. After 0.2 s it comes back in from the left to the first bow.
- Each bow twangs as it looses, then springs back to its rest angle.
- Trail: the arrow leaves the lab's dotted trail: dots 9 px apart across, 30 to 138 px behind the
  tip. Once a bow catches it, the trail goes from its oldest dot, two a frame.
- Birds: the flock in the top-right cloud flaps and bobs in place (14 wingbeats and 5 bobs a loop).
- Clouds drift left: near ones 16 px, far ones 8 px.
- The logo is not in the clip. Every flight stays below it:
  - In the half card (1:1, logo at scene y 28–80) the arrow is never above y 96 in the logo's columns.
  - In the full 1000 px card (scaled 1.316, logo at scene y 48–87) it clears the logo by 12 px.
- Nothing moves under the button.

Frame 0 is the shot over the pillar, as the still has it. It differs from today's still only in
the arrow and its trail (`check/frame0-vs-current-still-diff.png`): they sit about 17 px higher on
a flatter arc, with the tip at (462, 114) where the still has (458, 131). The still's arc cannot
link any of its bows: its top is at (374, 116), below the left bow, and it falls to the ground
before it reaches the right ones. So the loop flies a real bow-to-bow arc. Hence the new still.

## Liberties (say if any should go)

- Arcs: the bows here are 382 px apart, and the game puts them at most 175 apart. No game-gravity
  arc at a bow's speed reaches that far.
  - So the arrow crosses at about the game's speed (360 px/s; normal bows are 340).
  - Its arcs are flatter than the game's gravity would make them (curvature 0.00045 per px).
  - Each arc is a true parabola, with the arrow turning along it.
- Bows: in the game a bow that has loosed stays at its last aim. Here it springs back to its rest
  angle (the game's spring), 8 frames after loosing, so the scene ends as it began.
- Not shown: the aim guide and the closing ring (gameplay UI, not card art), and the HUD.
- Clouds: the game moves them only when the view scrolls; here they drift.

## The seam

- Bows, arrow, trail and birds are periodic by construction: each frame is a function of frame mod 240.
- The clouds drift by whole periods of the 8 x 8 ordered dither they are drawn with (16 and 8 px)
  over frames 0–209, then hold.
- Over frames 210–239 the start layer dissolves back in through the Bayer 8 x 8 order, which is
  how the game crossfades its skies (`render.lua`).
- Because the dots of the two layers line up, only the clouds' edges change.
- Frame 239 runs into frame 0 with no jump (`check/seam-last-first.png`).

## How it was made

The game repo is ~/htdocs/lone-arrow at commit 42dfe91, used read only (`git status` is clean).
Everything below is in `tools/`.

1. **Scene rebuilt from the lab.** There was no committed code for the 760 x 220 card scene, so
   I found it again from the still.
   - `lab-core.js` is `tools/itch-lab/lab.js` (copied as `lab-orig.js`) without its page code,
     with `ROOT = '/'` and its functions exported.
   - `fit.mjs` and `fitfar.mjs` template-match every lab picture against `ref-scene.png` (a copy
     of the card's still).
   - `scene.js` places them. `diff.mjs` gives 0 differing pixels against the still.
   - Ground at y 206. Clouds: far-2 (470,70), far-4 (80,96), far-1 (340,120), near-1 (−40,−10),
     near-3 (500,−26).
   - Far trees: 2@28 3@93 4@152 5@205 6@275 1@339 2@397 3@449 4@518 5@581 6@638 1@689 2@757.
   - Near trees 2@118 and 1@602. Pillar rock-wall-3 @374.
   - Bows: light −50° @(148,102), normal −50° @(530,128), normal −30° @(596,96).
   - Flock @(552,34). Hero (thin halo) @(268,168).
   - The still's own shot had its top at (374,116), trail 320..428, arrow-15 at x 458.
2. **Story.** `timeline.mjs` works out the catches (CATCH_R 12, on the game's 1/120 s substeps),
   the springs (K 600, D 18, four steps a frame), the draw (ORIENT 9 frames, then a 1.6 s draw
   with PULL 0.6 smoothstep), the twang (1 decaying 2.5/s), the relax and the trails. It pads the
   loop to exactly 240 frames and rotates it so that frame 0 is the shot over the pillar.
   `node timeline.mjs` prints the events.
3. **Sprites.** `poses.lua` draws each distinct pose with the game's own `Render.bow`,
   `Render.arrow` and `Render.bird`. It draws them at their fractional positions, 32 to a 400 x 240
   sheet, through `pdpreview render ... --bw --scale 1`, once on white (ink) and once on black
   (halo), as `tools/itch-sprites.lua` does. `sprites.mjs` runs it and writes `tools/sheets/`.
4. **Frames.** `render.mjs` runs steps 2 and 3, then draws every frame in headless Chromium with
   the lab's own functions and colours (`compose.js`). It writes `frames/` (2x) and `frames1x/`.
5. **Encoding.** `encode.sh` (run as `WCRF=18 sh tools/encode.sh`) encodes the webm at CRF 18 and
   the mp4 at CRF 14. Both use nearest-neighbour bt709 conversion and are tagged bt709/tv. It also
   copies the poster.

To redo it all:

    cd /tmp/layout-prop/clips/lonearrow/tools
    NODE_PATH=/Users/manfroze/htdocs/toolbox/node_modules node render.mjs   # about 25 s
    WCRF=18 sh encode.sh
    cp ../frames1x/0000.png ../still-scene.png; cp ../frames/0000.png ../still-scene@2x.png

`pdpreview` must be on PATH (it is in ~/htdocs/toolbox/bin). LONE_ARROW=path overrides the
repo's location.

## Checks

- Scene rebuild: 0 differing pixels against the still at 1x. The still's 2x is exactly its 1x
  doubled, and so is every frame.
- Frames 0, 60, 120, 180 and 239, decoded from the webm, looked at
  (`check/frames-0-25-50-75-last.png`). The seam is checked in `check/seam-last-first.png`.
- Half-card crops (1050 x 440 from x 235): `check/half-card-0.png` and `half-card-60.png`.
- Codec: at 6x zoom the webm and mp4 cannot be told from the source frames, in the dots, the
  clouds' dither or the trail. RGB PSNR is about 34.6 dB, against a 48.5 dB ceiling for 4:2:0
  alone; the dithered sky is all fine detail.
- Browser: `web-check.cjs` (headless Chromium, 2x DPR) plays the clip in the card's CSS
  (`object-fit: cover`, centred, pixelated) with the real logo on top, in 525, 1000 and 366 px
  cards. Shots are `check/web-*.png`. Both files load as 1520 x 440, 8 s, with no page errors.
  The only failed requests are aborted range requests, which is normal for video.

## Doubts

- On a phone card (366 px wide, scene x 197–563) the left and right bows are cut off. There you
  see the arrow come in over the pillar and the middle bow hold and loose. For about 4 s of the 8
  only the clouds and birds move.
- The full-row card scales the art by 1.316, as it already does with the still, so the pixels are
  not whole there.
- The 0.2 s gap between the arrow leaving at the top right and coming back in at the left is
  short. It reads as the course going on, and does not look like the same arrow.
