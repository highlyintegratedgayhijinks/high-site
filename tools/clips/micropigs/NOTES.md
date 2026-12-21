# micropigs hover loops (full card and the new, wider half card)

## Files
| file | what | size |
|---|---|---|
| `micropigs-full.webm` | VP9 yuv420p, 1440x440, 30 fps, 10.0 s, **dot grid baked in** | 1.34 MB |
| `micropigs-full.mp4` | H.264 yuv420p +faststart, same | 1.36 MB |
| `micropigs-full-poster.png` | frame 0 with the grid (the clip's exact first frame, before encoding) | 50 KB |
| `micropigs-full-still.png` | frame 0, transparent: the same picture as today's pigs.png (see below) | 80 KB |
| `micropigs-half.webm` | VP9, 840x440, 30 fps, 10.0 s, grid baked in | 0.85 MB |
| `micropigs-half.mp4` | H.264, same | 0.89 MB |
| `micropigs-half-poster.png` | frame 0 with the grid | 33 KB |
| `micropigs-half-still.png` | **replaces pigs-half.png**: 840x440 transparent, the loop's exact frame 0 | 51 KB |

The stills are unoptimised canvas PNGs. No PNG optimiser is installed; one would make them smaller.

## CSS
- **Card background, anchored at its top-right corner** (needed so the baked grid lines up):
  `#micropigs { background: #ffe1ec radial-gradient(circle, rgba(0,0,0,.18) 1px, transparent 1.5px) right top / 12px 12px; }`
- Full card: still and clip as today: `right:0; top:0; width:720px; height:220px`.
- Half card: **`right:0; top:0; width:420px; height:220px`**, still and clip the same.
  `top:-36px`, `right:12px` and the CSS left-edge mask are no longer needed: the trails fade inside
  the picture.
- The still keeps `image-rendering: pixelated`. The video is 1 device px per pixel at 2x, so it
  needs nothing.

## Why baked grid video (option c)
- **Animated lossless WebP with alpha (a)** is perfectly crisp, but 5.0 MB for the full card.
  Everything moves in every frame, so the frame diffs save little.
- **Lossy WebP with alpha** was worse: 3.9 MB for only 60 frames.
- **VP9 with alpha (b)** leaves Safari out, unless an HEVC-alpha file is added next to it (more work
  and less sure).
- **Grid baked in (c)** is 1.34 MB full and 0.85 MB half, with an mp4 for Safari. It plays
  everywhere.
  - In headless Chrome the flat pink inside the video decodes to 255,224,236, against the CSS's
    255,225,236.
  - The dots line up with the card's own grid. At the box's edge there is no visible seam
    (`check/card_seam_zoom.png`, `check/card_half_614.png`).
  - Crispness: the 1 px black outlines stay sharp. 4:2:0 and CRF 26 (VP9) / 20 (H.264) soften the
    faint white and pink trail steps slightly, visible only zoomed in (`check/codec_cmp.png`: the
    reference, then VP9, then H.264, at 3x).

## How the pigs fly (scripts/loop.html + scripts/flying-pigs-loop.js, served from pigsroot)
`flying-pigs-loop.js` is flying-pigs.js's drawCrowd split in two:
- each pig's sprite is rendered once, by the game's own PixelView, exactly as drawCrowd does it
- every frame, each pig is moved by whole (2u, u) device pixels along its heading (the trails'
  2:1), so nothing is re-rasterised; then all the trails are drawn, then the pigs, smallest first
  (drawCrowd's order)

Frame 0 is drawCrowd's picture. For the full card it matches today's pigs.png to within a few
stray pixels from the GPU (alpha identical; RGB PSNR 44 dB).

Each pig flies its own line, from out of sight to out of sight again (a, b steps either side of
its place in the still):
- It repeats along that line every P = max(a, b, (a+b)/1.7) steps. P ≥ a and P ≥ b, so the still
  shows each pig once. Dividing by 1.7 keeps the crowd about as thick as the still.
- Its speed is chosen near 70 CSS px/s, so that it covers a whole number of periods in 10 s. That
  gives a seamless loop, and speeds of 48 to 91 px/s.
- **Left edge** (the only edge inside the card):
  - a pig's body fades in over its first 60 CSS px past the edge (40 px on the half)
  - trails fade out over the picture's leftmost band, no wider than the still's leftmost trail,
    so the still is untouched
- Top, right and bottom are the card's own edges, so pigs simply fly out through them.

Layouts (half.html's layout code, word for word, with extra knobs that are off for the full card):
- **full**: flying-pigs.html: seed 5, 26 pigs, X0 180, LIFT 18, 720x220.
- **half**: seed 5, 14 pigs, sizes x0.85, 420x220, X0 110, LIFT 14.
  - Every pig is centred at least 6.2 k from the left edge, so its trails end inside the picture.
    The leftmost trail starts at 58 CSS px.
  - Pigs of k ≥ 17 are centred right of x 252. In the still, the big bodies start at about 210 CSS
    px of the image and the smallest at 107, which is card x ≥ 301 on a 614 card.
  - No body is clipped except at the top and right card edges.

## Redo
```
cp scripts/loop.html scripts/flying-pigs-loop.js /tmp/layout-prop/pigsroot/lab/scripts/
cd /tmp/layout-prop/pigsroot && serve . 5291 &        # pigsroot/js -> ~/htdocs/micropigs/js
cd /tmp/layout-prop/clips/micropigs
NODE_PATH=/Users/manfroze/htdocs/toolbox/node_modules node scripts/capture.cjs full full-frames
NODE_PATH=/Users/manfroze/htdocs/toolbox/node_modules node scripts/capture.cjs half half-frames
NODE_PATH=/Users/manfroze/htdocs/toolbox/node_modules node scripts/grid.cjs 720 220 scripts/grid-full.png   # and 420 220 grid-half.png
# per card (G = grid png, F = frames dir, O = output name):
ffmpeg -framerate 30 -loop 1 -i $G -framerate 30 -i $F/f%04d.png -filter_complex "[0][1]overlay=format=auto:shortest=1,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -frames:v 300 -c:v libvpx-vp9 -crf 26 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -an $O.webm
ffmpeg -framerate 30 -loop 1 -i $G -framerate 30 -i $F/f%04d.png -filter_complex "[0][1]overlay=format=auto:shortest=1,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -frames:v 300 -c:v libx264 -crf 20 -preset veryslow -tune animation -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -movflags +faststart -an $O.mp4
```
- The renders use micropigs @ e0c1e5b **plus its uncommitted working-tree changes**
  (pigsroot/js is a symlink to the live js/).
- The rendered frames are kept in full-frames/ and half-frames/, in case those changes move on.
- scripts/explore.cjs renders frame 0 of candidate layouts. scripts/card-test.cjs and
  card-half-*.html screenshot a clip inside a mock card in headless Chrome.

## Checked
- full: frame 0 against pigs.png (above)
- frames 0/75/150/225/299 from the encoded webm for both (`check/full_sheet.png`,
  `check/half_sheet.png`). 299 flows into 0.
- the half clip in mock 614 and 525 cards, with logo, tagline and button (`check/card_half_*.png`)
- the full clip in a 1000 card (`check/card_full_vp9.png`), with the colour match and the edge seam
- **Not checked**: mp4 playback in a real Safari. Playwright's Chromium played the webm only.

## Doubtful
- A pig that comes in at the left edge is see-through for a moment.
  - On the full card that is around card x 280–340, under the end of the tagline.
  - On the half card it is behind or near the logo, and more so on a 525 card.
- In motion, pigs cross the whole picture, big ones included. So mid-loop, big pigs pass behind
  the logo on a 525 half card (`check/card_half_525.png`). The "left 200 px for trails and small
  pigs" holds for the still only.
- Several pigs do two laps in 10 s, so at 5 s about half the crowd is back in its starting places
  (`check/half_sheet.png`, frame 150). It still loops seamlessly; it is just less random.
- Pig speeds differ (48–91 px/s), so pigs overtake each other. Bigger pigs are drawn on top.
