# voidjunker: hover loop of the card painting

The card's own box-art painting, animated: the drill beam pulses on the rock, the
cut glows brighter and dimmer with it, sparks fly off and come back, chips of rock
drift out and tumble, the engine flames and flares flicker, and the two glints on
the hull twinkle. The ship, rock, sky and camera do not move.

- `voidjunker.webm`: VP9, CRF 22 two-pass, yuv420p, no audio. 696 KB
- `voidjunker.mp4`: H.264 High, CRF 21, yuv420p, +faststart, no audio. 496 KB
- 2000 x 568 (the size of the art), 30 fps, 240 frames = 8.000 s
- `poster.png`: frame 0, lossless. It is bit-for-bit the page's still
  (card-sky.webp with card-ship.webp over it), checked with `cmp` on the raw RGB.
- Loop: every motion is periodic in the loop phase with a whole number of cycles,
  so frame 240 would be frame 0. No crossfade.

Show it with the same CSS as the painting (`object-fit: cover; object-position:
center`, or `0% center` + `translateX(50px)` on half cards). The clip has the sky
and the ship baked into one picture. The old page hid the ship layer below a
900px viewport. If that rule still applies, play the clip only where the ship
shows.

## How it is made

Game repo `~/htdocs/void-junker` at commit `5adcc40`. The painting comes from its
Box Art lab (`labs/box-art-lab.html`, `src/lab/boxArtLab.ts`, format `high-card`,
group "HIGH homepage").

1. `lab/boxArtAnim.ts` is a copy of `src/lab/boxArtLab.ts` with an animation
   clock (`animT`, 0..1) added, and `lab/box-art-anim.html` is a copy of the lab
   page. What the copy changes:
   - `flicker(t, a, b, c)`: a sum of whole-cycle sines, 0 at t = 0. It scales
     the beam glow's width and intensity, the beam core, the impact and muzzle
     flares, the rock's `uHeat` (the glow of the cut), the bounce light
     `uBeamColour`, the flames' length and width, and the engine flares.
   - Sparks: each of the lab's 26 travels out along its own line and wraps
     (8 to 13 laps a loop). Its distance runs from -0.15 over 2.6 units, with a
     fade in and out. At t = 0 each sits at the distance the lab gave it, at
     full strength. 22 more sparks are added, unseen at t = 0, to fill out the
     spray.
   - Chips: each of the lab's 9 drifts out once a loop and wraps. It grows from
     nothing and shrinks to nothing at the ends of its run, and tumbles a whole
     number of turns. At t = 0 each sits where the lab put it.
   - The glints on the hull twinkle (2 and 3 cycles a loop).
   - `window.boxArt.frame(t)` paints phase t and returns a PNG.
   - Frame 0 of the copy is identical to the lab's own render (PSNR inf).
2. `node render-frames.mjs 240 work/frames` copies those two files into the repo
   as untracked files, renders 240 frames (t = i/240) headless through the game's
   dev server on :5182 (Chromium on the GPU, Metal ANGLE), then deletes the
   copies. It takes about 55 s.
3. `node composite.mjs work/frames work/loop.mkv` builds lossless FFV1 frames.
   The site's webps were exported on 2026-10-19, before the lab was committed.
   Today's lab paints a hair differently (PSNR 34 dB against the still, mostly
   the glow round the hull), so the frames are not used as they come. Each
   output frame is `lab(t) + w * (still - lab(0))`. Here w = 1 where a pixel
   changed little since frame 0 (it gets the still plus the lab's change) and
   w = 0 where it changed a lot (it gets the lab's own pixel, so a chip that
   has flown off leaves no ghost). Pixels in between blend. The change is the
   largest channel difference, dilated 3x3. Below 8 levels w is 1, above 32
   it is 0.
4. `./encode.sh` makes the webm, mp4 and poster from `work/loop.mkv`.

`work/` holds only the check images. The 240 PNGs and the 160 MB lossless master
were deleted. Steps 2 to 4 make them again in about 2 minutes.

## Checks done

- The poster is bit-identical to the page's composited still.
- I looked at frames 0, 60, 120, 180 and 239 of the encoded files (`work/check2/`).
  The seam (239 against 0, `seam-full.png`) shows no jump. The half-card crop
  (`half.png`: 1226 px of the clip from the left, scaled to 950 x 440, shifted
  100 px, left fade) keeps the rock, beam and ship in view, as the still does.
- I checked for a ghost where a chip sat at frame 0: there is none at 1:1. At 4x
  zoom a very faint dark disc remains, about 30 px across.
- An overlay-only version (static base plus a small animated layer) is possible
  in principle. It isn't worth it: the bloom spreads each flicker over a wide
  area, alpha video would need VP9-alpha (no Safari), and the full-frame clip is
  already only 0.7 MB.
