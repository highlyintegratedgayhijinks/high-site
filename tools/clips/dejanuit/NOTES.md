# dejanuit: hover loop

The card's own view, then a slow walk down the street. You (the coat and the
hat) stand outside Duke's for the first frame, as in the still. Then you turn
and stroll right along the pavement, past Duke's and the Handy Store. The
camera follows smoothly at the still's angle. People, cars and the walk signal
carry on as usual. The last second crossfades back to the start.

- `dejanuit.webm`: VP9, CRF 34 two-pass, yuv420p, no audio. 926 KB
- `dejanuit.mp4`: H.264 High, CRF 25, yuv420p, +faststart, no audio. 959 KB
- 2000 x 440, 30 fps, 270 frames = 9.000 s
- `poster.png`: frame 0, lossless (the source frame before encoding)

Show it with the still's CSS: `object-fit: cover; object-position: 70% center`.

## How the still was made (found in the 2026-11-30 session log)

`grab.mjs` (Playwright, headless, Metal ANGLE): viewport 1280x720, DPR 2,
`http://localhost:8799/?at=3820,233`, wait 12 s in real time, hide the UI with
`#phone,#pockets,#title,#bubbles,#prompt,#hint,#nav,#choices{display:none!important}`,
screenshot. Then `magick l-3820,233.png -crop 2560x563+0+500 +repage -resize 2000x440! -quality 88 street@2x.webp`.
The game now serves on port 8740.

## How the clip is made

Game repo `~/htdocs/dejanuit` at commit `f4f232f`, on its dev server on :8740
(already running).

1. `node dn-capture.mjs walk work/walk 9 3802,230.5`. It uses the same URL
   (`?at=3820,233&nosave`), viewport, DPR and hidden UI as the still, with
   Playwright's clock installed and paused. The 12 s warm-up is 720 steps of
   1/60 s. Then it hooks two things in the page, without touching the repo:
   - `game.view.setIso` is wrapped. The camera's azimuth stays at the still's
     (-3.281 rad). Its focus eases after the player, with a 0.6 s time
     constant, keeping the still's offset from them.
   - A system is pushed onto `game.systems` whose `control` returns an `aim`
     (the game's own held-pointer or click-to-walk). The player walks toward
     (3802, 230.5), which is 18 m down the pavement, screen right.
     `game.player.boost = 0.5` halves the pace to 1.6 m/s, and the legs keep
     time because the walk animation follows the measured speed.

   It shoots 30 frames standing (`pre-*.png`, the second before frame 0), then
   sets `__walk` and shoots 270 frames of walking. Each frame is 2 game steps
   of 1/60 s (30 fps) and a 2560x1440 PNG. It takes about 4.5 minutes.
2. `./make-loop.sh` cuts each frame exactly as the still was cut (crop
   2560x563+0+500, lanczos to 2000x440). It keeps frames 0 to 239 as they are
   and crossfades frames 240 to 269 into the 30 standing frames (`xfade`, 1 s).
   The last frame therefore leads into frame 0, which is the still's view.
   Then it encodes the webm, mp4 and poster.

The 1.2 GB of PNGs and the lossless master were deleted. Steps 1 and 2 make
them again.

## Checks done

- The framing matches the still: same spot, camera, crop and scale
  (`work/cmp.png`: today's grab above, the still below). The game has changed
  since 2026-11-30. The building over Duke's is lit warmer now, the walk
  signal is red in frame 0 (green in the still), and the people at the tables
  are not quite the same. So frame 0 is the still's view, not its exact
  pixels.
- I looked at frames 0, 67, 135, 202 and 269 (`work/check/sheet.png`). The
  seam is clean: the last frame against the first in `seam.png`. The
  crossfade's middle, frame 255, is a double exposure, as a dissolve is.
- Half-card crop (`half34.png`: 1050 x 440 px at object-position 70%, frame
  135): you, Duke's door and the Handy Store are all in view.
- Not pixel art: the game's "fine" look is drawn at full device resolution. The
  2560 to 2000 resize is the same one the still had.
- Doubtful: the game draws a fine moving grain on every frame, which costs bits.
  At CRF 34 it is mostly smoothed away, so dark areas read a little cleaner
  than in the game. The player walks slightly toward the kerb over the 9 s
  (z 233 to 231.3), so they end a little lower in the frame.
