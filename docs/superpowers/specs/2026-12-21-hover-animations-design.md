# Cards that come alive on hover

2026-12-21. Being built: the mechanism and the CSS cards are in (dev pages only); the clips are being made.

## Intent

At rest the homepage is a calm wall of stills. Point at a card and it moves:
a scene from the game plays, or the graphic the card already has starts
doing what it suggests (ink gets drawn, pigs fly, a belt runs). Not every
card: only the ones with a scene from the game or a graphic that already
animates or plainly could.

## Rules for every animated card

- **The rest state is today's still**, and the first frame of the motion is
  that still, so starting is seamless. Where a clip replaces a still, the
  clip's first frame becomes the new still.
- **Starts on hover or keyboard focus** (`:focus-visible` on the card's link),
  on devices that can hover (`(hover: hover) and (pointer: fine)`).
- **On leave it pauses** where it is (clips) or eases back to rest (CSS),
  never snaps.
- **Reduced motion:** nothing moves, ever.
- **Weight:** clips load nothing until needed (`preload="none"`, poster = the
  still). They start fetching when the pointer first enters the catalog, or on
  idle once the page has loaded, for cards on screen. Budget about 1 MB a clip
  (webm VP9, mp4 x264 fallback), 220px tall at 2x.
- **One mechanism:** a small script sets `.is-live` on a card while it's
  hovered or focused. CSS animations use `animation-play-state` keyed on it.
  Clips `play()` and `pause()` on it.

## Three ways to make the motion

| | How | Good for | Cost |
|---|---|---|---|
| **A. Clip** | Record the game itself headless, framed as the card (as done for Burglarize with its e2e bot) | Real gameplay from browser games | ~1 MB each, a recording session per game |
| **B. Layers** | CSS/SVG on the card's existing layers | Graphic cards (WinLight, TG4PD, Mind Valley) | Tiny; pixel-crisp |
| **C. Lab loop** | Render frames through the game's own renderer or lab (pixel exact), encode a short loop | Pixel-art games with a lab (Micropigs, Lone Arrow, Quattro) | Small; some lab work |

## Card by card

What exists comes from each repo (researched 2026-12-21).

| Card | What would move | Source that exists | Way |
|---|---|---|---|
| **Abe Smith** | The town, played | No repo here; a pre-beta teaser on YouTube; the still came from the macOS app's web build | A, **needs footage from Matsor** |
| **Void Junker** | The ship mining, flying itself | Browser game (`:5182`), `?autopilot`, `trailer/` capture scripts, `trailer/out/preview.mp4` and others | A, framed like the card (ship right of the wordmark) |
| **Déjà Nuit** | A walk down the night street | Browser game (`:8740`), `?t=` time and `?at=x,z` position, headless walkers in `tools/` | A |
| **Burglarize** | (has its clip) | `heist.webm`, always playing now | Switch to hover only |
| **Micropigs** | The crowd flies along its trails | `lab/scripts/flying-pigs.*` (draws the card's pigs), `js/intro.js` (the game's own fly-in), `trailer/out/shots/intro.mp4` | C: move each pig along its heading in the lab, loop |
| **Core Relay** | The settlement map working | `cover.html` + `src/cover/` (the card's bg comes from it, a live canvas) | A, record the cover |
| **Ship Shape** | The belt runs, shapes ride down it | Layers only: wall, belt, sign; Playdate only, no web renderer | B, needs a seamless belt tile |
| **Quattro** | The car steering round the machine | `pdpreview` runs the Lua headless; `builds/trailer.mp4`; Catalog gifs | C via `pdpreview`, or the 1-bit screen shown 1:1 |
| **Lone Arrow** | The arrow flies the dotted path, clouds drift | The itch lab's split layers (`lab/itch/`: hero, rocks, logo), `tests/autopilot.lua`, trailer | C via the itch lab |
| **TG4PD** | The cloud bank drifts; the two bubbles arrive one after the other | Layers: cloud tile (already seamless), `chat.png` | B; split the chat image into two bubbles |
| **WinLight** | The marks get drawn, stroke by stroke, the way you mark a screenshot | The inline SVG, marks already their own group | B (stroke-dashoffset) |
| **Mind Valley** | Asterisks turn, sunbursts pulse | `pattern.svg` | B, the pattern inlined |
| **Keydraw** | The drawing types itself in, key by key | Its bg SVG of squares | B |
| **Redattolo** | The blacked-out word is revealed | The card's own redaction span | B, tiny |
| **HIGHDUCKS** | The three comics fan out | The card's images | B |
| **Worldr, Extravagaria, Cadavra, Yarda, IWTPTG** | (already animate, all the time) | Their scripts and keyframes | Hover only, if you agree (decision 1) |
| Atlas, Pkers, Chromle | Nothing; nothing in them asks to move | | — |
| In the works (Lil' Junker, Pizza Spin, Tiny Atlas…) | Later, once they're cards for real | Pizza Spin's cloth tile scrolls easily; Tiny Atlas has a map-pan capture | — |

## Order

1. **The mechanism, and the cheap ones:** the `.is-live` controller, the
   reduced-motion and touch rules, the clip loader. Then WinLight, TG4PD,
   Redattolo, Mind Valley, HIGHDUCKS, Keydraw. This is where we find out
   whether hover motion feels right before spending on clips.
2. **Browser games:** Burglarize to hover, then clips of Void Junker, Déjà
   Nuit and Core Relay, and the Micropigs lab loop.
3. **Playdate:** Lone Arrow and Quattro loops, the Ship Shape belt.
4. **Abe Smith,** once there's footage.

## Decisions (the owner's, 2026-12-21)

1. **Worldr, Yarda and Extravagaria keep moving all the time.** Cadavra,
   IWTPTG and Burglarize move only when live.
2. **Phones:** the card nearest the middle of the screen is live, one at a
   time.
3. **Playdate cards:** the card art comes alive, not the console screen.
4. **Abe Smith:** the full game is in ~/Downloads (`abe-smith.app`); record
   it headless from its web build, like the still.

Also asked for: every card that links somewhere grows a little on hover
(scale 1.025, with a shadow), and the proposal's cards stop at 1240px.

## As built

- `src/scripts/card-live.ts`: the controller. `ProjectCard live` sets
  `data-live`; `live="<keyframes>"` sets `data-live-settle`, for a card
  whose cycle runs on to its rest frame after the pointer leaves (WinLight,
  TG4PD). Each change fires `card-live` on the card for its own script
  (IWTPTG's log, Keydraw's typing).
- Clips: `video.card-clip`, `preload="none"`, the poster its first frame;
  `card-clip--fade` for one that fades in over a different still.
- CSS: the "Cards that come alive" section at the end of global.css.
