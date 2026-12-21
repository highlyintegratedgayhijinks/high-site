# Ship Shape card: the belt runs, the shapes ride down it

CSS layers, no clip. Open `demo.html` (works from file://). Hover a card to
run it; `?live` runs them all; `?still` shows the new static still
(`belt-still.png`, which is frame 0); `?old` the site's card as it is today
(old belt.png and placement); `?speed=N` sets CSS px per second (default 32).

Revised from the owner's feedback ("shapes are not spaced well in the belt"):
the shapes now ride at one even pitch, the first frame has one shape whole in
the middle with its neighbours entering and leaving by equal amounts, there is
a new static still to match, and sign and belt are placed about the card's
middle on cards at least 520px wide.

## Spacing and loop

- Pitch: 136 CSS px centre to centre (272 px at 2x). Three shapes make the
  loop: 408 CSS px = 17 slats of 24px, so both loops close together.
- Speed 32 CSS px/s: slats loop every 0.75 s, shapes every 12.75 s.
- Frame 0 (= `belt-still.png`): triangle whole in the middle (bbox centre at
  109.6 of 220), tray entering at the top (27px showing), circle leaving at
  the bottom (29.5px showing); edge-to-edge gaps 33.6 (tray to apex), 32
  (triangle to circle), 26.5 (circle to the next tray). Sprites sit on whole
  CSS px, so the centres are 136.1, 136.4 and 135.5 apart (the loop itself is
  exactly 408).
- Order down the belt: tray, triangle, circle.

## New static still

`belt-still.png` 180x220 and `belt-still@2x.png` 360x440, same format as the
site's belt.png (frame, surface, shapes, and the belt's shadow on the wall in
the last 10px, with alpha). Made by `scripts/still.js`: demo.html at rest
(layers paused at time 0), wall, sign, button and card background hidden,
transparent page, element screenshot of the belt box on the 1000 card (whole-px
position, checked); 2x at deviceScaleFactor 2 with the 2x assets, 1x at 1 with
the 1x assets. So it is frame 0 as Chrome draws it.

## Placement

- Cards at least 520px wide (`@container (min-width: 520px)`): sign at
  `left: calc(50% - 238px); top: -45px` (was 11px / -69px), belt at
  `left: calc(50% + 58px); top: 0` (was `right: 4px`), 180x220.
- Below 420px the phone rule is unchanged (belt at left:262px); 420-519px keeps
  the old `right: 4px`. No clash seen on the 366 card.

Rebuild everything with `scripts/build.sh` (needs ImageMagick, ffmpeg, and
Playwright from the toolbox, via `NODE_PATH=/Users/manfroze/htdocs/toolbox/node_modules`).
No game repo was touched; the sources are read in place.

## Layers (inside the `.shipshape-belt` box, 180 x 220)

| layer | file(s) | how it moves |
|---|---|---|
| `.ss-surface` (left 20px, 130 x 220) | `assets/belt-surface.png` 130x24, `@2x` 260x48 | `background-position-y` 11px to 35px, linear, 24/speed s |
| (same element, top background) | CSS gradient of black, measured | fixed |
| `.ss-strip` with 6 `img` (2 copies of 3 shapes, 408px apart) | `assets/{tray,triangle,circle}.png` + `@2x` | `translateY(0)` to `translateY(408px)`, linear, 408/speed s |
| `.ss-frame` (180 x 220) | `assets/belt-frame.png` 180x220, `@2x` 360x440 | fixed |

Both loops run at the same speed (24 and 408 CSS px, both over speed), so the
shapes sit still on the slats. Paused at time 0 the layers equal
`belt-still.png`, so the still can stand at rest and the layers take over
when live with no jump (or the layers can stand in for it all the time). As
on the site, they are paused unless the card has `.is-live`
(`.ss-card .ss-surface, .ss-card .ss-strip { animation-play-state: paused }`),
and `prefers-reduced-motion` drops the animation. Pausing on leave keeps the
belt wherever it got to; to settle back to the still instead, give the card
`data-live-settle="ss-ride"` (up to 12.75 s at 32 px/s).

Positions (CSS px, in the belt box; sprite boxes from `assets/shapes.json`,
halved): tray left 23 top -88 (124x135), triangle left 22 top 52 (128x127),
circle left 20 top 182 (128x140); the `.b` copies are 408px higher.

## How the assets were made

Sources: `~/htdocs/high/public/img/shipshape/belt@2x.png` (and `belt.png`),
the card's own belt, and the Catalog art
`.../SHIP SHAPE/Catalog/Website, feature size.png` (1600x960), which is the
same photoreal art at 4/3 of the card's 2x scale (the card is 0.375 CSS px
per pixel of it). There is no layered source for the photoreal shapes or belt
anywhere on disk (the PSDs in the SHIP SHAPE folder and the repo's
`originals/shapes.psd` are the game's 1-bit art; ship-shape-ios builds its
shapes in 3D), so everything is cut from these two flat images.

`scripts/belt.js` (belt surface, frame, lighting)
- Measured in belt@2x: rails at x 0-39 and 300-339, the wall shadow 340-359,
  the surface 40-299; slat seams every 48 rows (16, 64, 112, ...).
- Tile: rows 310-357, x 40-299, the one full slat no shape or shadow touches.
  Its sideways shading (dark next to the rails) is in it; it is the same down
  the whole belt.
- Lighting: the still's surface is brighter in the middle (about 16% from top
  to the brightest slat at y 100 CSS). Each slat's flat part was measured on
  columns 44-58 (left of every shape and shadow) against the tile; the tile is
  brightened to the brightest slat (x1.114) and a fixed black gradient
  (`assets/belt.json` -> `gradient`, copied into demo.html) brings each row back
  down. The right-hand columns were not used: the tray's shadow darkens them at
  the top.
- Frame: belt@2x with x 40-299 made transparent; the 1x frame is the card's
  own belt.png with x 20-149 cut the same way.
- 1x tile: the 2x tile halved (box filter).

`scripts/shapes.js` (sprites, 2x then halved with a box filter for 1x)
- Every sprite is cut on the old still's pixel grid, origin at even
  coordinates and even size, so the 1x one lands on whole CSS pixels; demo.html
  then moves them by whole CSS px to the even spacing. Each is cut with an exact
  geometric mask (4x4 supersampled edge), its edge pixels refilled from 1.8px
  inside so no belt colour fringes it, and given a shadow matched to the one
  under the still's triangle: the mask moved 6px down, Gaussian blur sigma 5,
  black at 55%.
- Triangle: whole in the still, cut straight from belt@2x. Edges fitted by
  least squares to the still: apex (169.83, 65.29), base y 261.0, left
  x = 205.945 - 0.55319 y, right x = 132.264 + 0.57540 y.
- Tray (214 px square, corner radius 29, at x 63-277, bottom edge 34): the
  still shows only its bottom 34 rows, and the Catalog art's big tray runs off
  its top. So the big tray (x 1115-1400, bottom edge 166, scaled 0.751) gives
  the lower 60%, crisp, and the same tray on the sign (x 315-417, y 397-499,
  scaled 2.1) gives the top, blended over 24 rows inside the flat red.
- Circle (222 px across, centre x 168.75, top edge 391): the big disc (centre
  x 1257, top 863, r 148.4) gives the top third, crisp; the sign's disc (centre
  365.5,336, r 55.25, scaled 2.0) the rest, blended over 28 rows. The scaled-up
  part had lost the wood's fine grain, so synthetic grain is added there:
  Gaussian noise drawn out along the grain (it runs "/", 0.35 px across per px
  down, measured on the still's disc by autocorrelation; streak sigma 12px),
  at half the strength that would match the crisp part's high-pass energy
  (full strength looked harsh), fading in as the crisp art fades out.

`scripts/check.js`: headless Chromium, deviceScaleFactor 2 and 1: screenshots
of the 1000, 525 and 366 cards three ways (layers at rest, `?still`, `?old`),
plus the 525 card at 0, 1.06, 2.13, 4.25, 6.38, 8.5, 10.63 and 12.75 s
(animations paused, their `currentTime` set). Reports console errors, page
errors and failed requests.

`scripts/record.js` + ffmpeg: the 525 card at 2x, one whole loop at 24 fps
(306 frames) on the animations' own clock, then
`ffmpeg -framerate 24 -i f%04d.png -c:v libvpx-vp9 -b:v 0 -crf 30 -pix_fmt yuv420p -an recording-525.webm`.
`frame-strip.png`: 8 of those frames (every 1.59 s), cropped to the belt.

`scripts/build.sh` runs it all in order: belt.js, shapes.js, still.js, check.js, record.js, ffmpeg.

## Checks (in `checks/`)

- No console errors, page errors or failed requests at 2x or 1x.
- `belt-still` against the layers at rest, pixel by pixel (ImageMagick AE):
  identical (0 pixels differ) on the 1000 card at 2x and 1x, where the belt is
  on whole CSS px. On the 525 card (belt at x 320.5: 50% of an odd width) and
  the 366 phone card a few thousand pixels differ by 1-2 levels of 255
  (Chrome draws the surface slightly differently from the flat image at that
  offset): invisible.
- `t0` and `t12_75` are identical (AE 0): the loop closes exactly.
  `seam-last-first.png`: the recording's last frame runs into its first with
  no jump.
- The shapes keep the same spacing all the way through (`frames.png`); the
  slats scroll with no seam and the lighting stays put.
- The shadow alpha on the wall matches the old belt.png (e.g. 24/255 at
  x 350 at 2x).
- Cards checked at 1000, 525 and 366 wide; the sign's posts still run off the
  top and bottom at top -45px.

## Doubtful / to judge by eye

- `calc(50% + 58px)` and `calc(50% - 238px)` land on half pixels on
  odd-width cards (and on the grid's fractional widths), which softens the
  belt and sign a little at 1x. `left: calc(round(down, 50%, 1px) + 58px)`
  would keep them on whole pixels.
- On the 525 card the Play button sits over the belt's lower right (rail and
  part of the surface), as it did before.
- The circle's lower two thirds are scaled up 2x and carry synthetic grain;
  at 1:1 on a 2x screen it reads as one disc, but its fine grain is not the
  original's. The tray's top 40% is likewise scaled up 2.1x; smooth plastic
  hides that well.
- background-position animation repaints the surface every frame (cheap,
  130 x 220); if it ever stutters, the surface can be a 130 x 244 element with
  the tile, moved by `transform` like the strip, inside an overflow:hidden box.
- `belt-still@2x.png` is 223 KB and `belt-frame@2x.png` 210 KB (as heavy as
  the old belt@2x.png: the rails' noise); sprites 41-79 KB at 2x. All are
  plain PNG-32; a lossless optimiser (oxipng) or WebP would cut them.
