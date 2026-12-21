# corerelay hover loop

## v2: the network being built (use this one)
Files:
- `corerelay-build.webm`: VP9, 2000x440, 30 fps, 12.0 s, 319 KB
- `corerelay-build.mp4`: H.264 yuv420p, +faststart, 2000x440, 30 fps, 12.0 s, 306 KB
- `poster.png` = frame 0, byte-for-byte the card's `bg@2x.png` (PSNR inf). Keep bg@2x.png as the poster.

CSS as the still: `object-fit: cover; object-position: 38% center` (phones: center).

v1 (`corerelay.webm/mp4`, the finished network only, its dashes running) is superseded and kept
only for reference.

### What happens (T = 12 s)
| time | what |
|---|---|
| 0–0.3 s | the still, its dashes running on from the end of the loop |
| 0.3–0.8 s | the boxes and links fade away (smoothstep), leaving the bare ground and the Core |
| 1.0–8.64 s | built step by step, 17 steps (below) |
| 8.64–12 s | the whole network running, ending exactly on the still: frame 360 ≡ frame 0 |

The 17 steps:
1. place the Relay; link Relay → Core
2. then for Lumber Camp, Quarry and Forager in turn:
   - place the producer, and link it to its target (the Core, or the Relay)
   - place its Hut; link Core → Hut, then Hut → producer

Each placing shows the game's own placing ghost (`Scene.ghost`, the dashed green outline) for
0.3 s, then the box is there.

Each link shows the game's own link drag (`Scene.linkDrag`: the reach circle and the white line)
reaching from box to box over 0.35 s, then the link is there. It is first drawn idle, as a faint
line with no dashes. Its dashes start once goods go along it:
- the Core and its Huts work as soon as they are linked
- a producer works once its Hut feeds it and it ships
- the Relay works once something reaches it and it ships on

A producer stays idle until it works: the grey-blue border, as in the game.

Everything is drawn by the game's `drawWorld`. The boxes and links are the still's own warmed-up
objects (coverState plus the 40 s warm-up), shown or not, so the end state is the still. The game
has no placing animation of its own beyond the ghost, so none was added.

### Looping exactly
Each link's dash speed (draw.ts `advancePhases`) is rounded so that, from the moment its goods start
to T, it moves a whole number of dash patterns. The Relay's ring (`advanceSpins`) is rounded the
same way to whole turns. Before the fade, the motion runs on at those speeds, through t = 0.

Rounding over runs this short changes some speeds; capture-build.cjs prints them all. Examples:
- the last Core → Hut link: 0.114 → 0.228 world units/s
- Relay → Core: 0.80 → 0.94 world units/s
- the Relay's ring: 0.665 → 1.10 rad/s

### Redo
core-relay @ ebfbfa4, no tracked file changed. The page is copied into the repo root while
capturing and deleted afterwards.
```
cd ~/htdocs/core-relay && npm run dev &            # :5184
cp /tmp/layout-prop/clips/corerelay/loop-build.{html,ts} ~/htdocs/core-relay/
cd /tmp/layout-prop/clips/corerelay
NODE_PATH=/Users/manfroze/htdocs/toolbox/node_modules node capture-build.cjs bframes 12 30
#   -> loop-build.html?w=1000&h=220&zoom=11&cx=-5&T=12, window.drawAt(i/30) + canvas.toDataURL at DPR 2
ffmpeg -framerate 30 -i bframes/f%04d.png -c:v libvpx-vp9 -pix_fmt yuv420p -crf 18 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -an corerelay-build.webm
ffmpeg -framerate 30 -i bframes/f%04d.png -c:v libx264 -pix_fmt yuv420p -crf 14 -preset slow -tune animation -movflags +faststart -an corerelay-build.mp4
rm ~/htdocs/core-relay/loop-build.{html,ts}
```
Knobs:
- `?pace=` stretches the step timings. The page refuses to build if less than 1 s is left at the end.
- `?speed=` multiplies the game's speeds.
- `sheet.py` makes the contact sheets.

### Checked
- frame 0 is identical to bg@2x.png
- the encoded first frame against the poster: 44.1 dB (webm), 44.1 dB (mp4)
- `check/build_sheet.png`: the network area at frames 0, 15, 24, 33, 48, 75, 100, 135, 180, 220,
  260, 359, showing the fade, ghosts, link drags, idle and then working boxes, and dashes starting
- `check/build_quarters.png` (0/25/50/75%)
- `check/build_seam.png`: frame 359 above frame 0
- `check/build_half.png`: the 1050x440 crop at 38%, mid-build

### Doubtful
- The order of building is mine; the game has no recorded build of this layout.
- What "works" when, during the build, is a picture of the sim, not the sim itself. The gauges keep
  their warmed-up levels throughout.
- A link carrying two goods (Relay → Core) shows both colours as soon as it flows. In the real game
  it would show one until the second producer is connected.

## How the still was made (found in session 8f7e681f, subagent abe5dd860cb9bb2a9, 2026-10-31)
A copy of `src/cover/main.ts` (since deleted), with:
- no title
- layout `card`: the triangle network plus six ground patches of its own
- the ground cleared out to ±90 x ±21 cells
- `w=1000&h=220&zoom=11&cx=-5`, shot at DPR 2

Both loop-cover.ts and loop-build.ts rebuild it word for word.

## v1 (superseded): loop-cover.{html,ts}, capture.cjs
The still's network with only its dashes and the ring moving, at game speed, rounded to whole
patterns in 10 s. Encoded with CRF 18 (VP9) and 14 (H.264).
