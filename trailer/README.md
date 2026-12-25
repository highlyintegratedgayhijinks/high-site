# The HIGH studio trailer

Everything we've shipped, in about 86 seconds, all of it in footage: no homepage
cards. 3840 x 2160 and 1920 x 1080, 30 fps, AAC 320k at about -14 LUFS. For
YouTube: `youtube.md` (title, description with every link, the music credit)
and `out/thumbnail.jpg`.

**Two cuts** (`CUT` in the environment picks one; `edit.mjs` holds both):
- **v1** (the default): the 20 shipped projects, 1:26, into `out/`.
- **v2** (`CUT=v2`): also the projects still in the works that /future/ shows,
  plus Eidolon and Hidden Maze: 30 projects, 2:04, into `out/v2/`. It plays the
  whole track with no splice, and has /future/'s Incrementals shelf (Micropigs,
  Core Relay, Shaperino, I want to play this game) after Games.

**The shape:**
1. The ident, on its own sting.
2. The site's own words: "Highly Integrated Gay Hijinks is our creative lab. We
   are friends and we do whatever we want."
3. The homepage's shelves in order (Games, Playdate, Puzzles and word games,
   Tools, Reference):
   - each opens on a card in its colour;
   - then each project gets a few seconds of footage, labelled like its card.
     The footage is the project's own trailer where it has one, and a capture
     made for this trailer where it doesn't.
4. A montage, a cut every half beat.
5. "We may not be entirely gay, but our hijinks surely are."
6. The end:
   - the thumbnail's picture: every project's footage in a tilted grid, and
     the ident's first frame (the square) on a white plate;
   - the ident plays out and the white grows to fill the screen;
   - the dot lands on the track's last downbeat, with the sting and
     hijinks.uno.

It is cut on the music's beat grid. v1 has only shipped projects, as on the
homepage.

## Rebuilding

```sh
node trailer/capture/<id>.mjs        # a project's capture: out/captures/<id>.mp4 (once each)
node trailer/prep.mjs --scale 2      # footage frames, grid tiles, ident frames, out/audio.wav
node trailer/render.mjs --scale 2    # every frame from stage.html: out/frames-2x/
sh trailer/encode.sh 2               # out/high-trailer-2160p.mp4, out/high-trailer-1080p.mp4
node trailer/render.mjs --scale 2 --thumb   # out/thumbnail.jpg
```

For v2, put `CUT=v2` before each of the last four (`CUT=v2 node trailer/prep.mjs
--scale 2`, …); everything goes into `out/v2/`, named `high-trailer-v2-*`.

`--scale 1` everywhere gives a 1080p draft (`encode.sh 1` writes
`out/high-trailer-draft.mp4`). `render.mjs --from s --to s --every n` renders
part of it, to look at. `prep.mjs --only clips|grid|ident|audio --ids a,b`
redoes part of the prep.

## Where things are

| | |
|---|---|
| `edit.mjs` | the whole edit: the beat grid, the music's cut, every shot (in beats), the footage files, in-points and labels |
| `grid.mjs` | the end's tilted grid: tile size, positions, which project each tile shows |
| `stage.html` | draws any instant from its time: words, category cards, footage with its label, the montage, the end (drawing the ident live with high-ident's `drawIdent`) |
| `capture/` | the captures: `harness.mjs` films a web page on a fake clock with a scripted cursor and keys; one script per project |
| `splice.mjs` | finds where the music can jump without the jump being heard |
| `music/` | the track and its credit |

**Footage:**
- **Own trailers.** Void Junker, Micropigs, Core Relay, Quattro, Lone Arrow and
  Cadavra (each repo's trailer output).
  Micropigs and Core Relay are cropped to leave out captions burnt into the
  source.
- **Abe Smith.** The game itself, played by a script (`capture/abesmith.mjs`).
- **Ship Shape.** The game's own Lua in `pdpreview`, played by a script
  (`capture/shipshape.mjs`, `shipshape-pre.lua`), in the Playdate frame the
  other Playdate games use (`toolbox/trailer/frame.mjs`).
- **TG4PD.** The app's real Lua running headless in `pdpreview`, with its
  Telegram layer faked: invented chats, no network (`capture/tg4pd-pre.lua`).
  Same Playdate frame.
- **Mind Valley.** The real app (the iPhone build, installed on this Mac),
  filmed with `screencapture` on a demo credential that was never saved:
  `capture/mindvalley-film.py` takes the GUI over (it clicks for real, so
  only when nobody is using the Mac), and `capture/mindvalley-app.sh` sets
  the phone on a backdrop. The raw take is in `out/captures/raw/`. The
  first version, three phones from the promo film, is `capture/mindvalley.sh`.
- **Yarda.** A real five-player game on a local copy of the repo, with a
  database in /tmp and every outside connection refused (`capture/yarda.mjs`,
  `yarda-guard.cjs`).
- **Lil' Junker.** The game's own C sim and renderer, built for the Mac and
  flown by a pilot program (`capture/liljunker.c`, `liljunker.mjs`).
- **Hidden Maze**, and the other Playdate games in v2: the game's Lua in
  `pdpreview`, with a planned crank input (`capture/hiddenmaze.mjs`).
- **WinLight.** The installed app, filmed with `screencapture`. It needs
  Screen Recording and Accessibility permission for the app running the shell.
- **Everything else.** The live sites, driven headless by `capture/<id>.mjs`.
  Nothing is ever written to them: any POST is blocked or avoided.

## The music

"Knock Yourself In" by Ozzed (*8-bit Empire*), CC BY-SA 3.0.
- **The beat:** 150.67 BPM, first downbeat 0.335 s in. The ident plays first,
  and the music's first downbeat lands on its last frame.
- **The cut (v1):** bars 0–19, then from bar 44 to the track's own end. v2
  plays the whole track. Both are
  phrase starts, and bar 44 opens like bar 20 does: `node splice.mjs` scores
  them 0.71 apart, where the track's own repeats are 0.44–0.7.
  - The first version cut from 40 to 72, which scores 1.16, worse than two
    random bars. That was the audible jump.
- **The ending:** the end's ident lands on the file's bar 75, its last chord
  (v1's bar 51, v2's bar 75). In both, the montage, the outro and the end sit
  on the same bars of the music.
- **The credit:** goes in the video description; see `music/CREDITS.md`.

## Gotchas

- Captures must never write to production. Watch the requests and block any
  that write with `page.route`, or use a local build.
- `pdpreview` has no `--font` in the toolbox's `record()`, so `capture/tg4pd.mjs`
  calls it directly.
- After recapturing a project, re-run `prep.mjs --ids <id>` (clips and grid)
  for every cut that uses it. The stage reads the prepared frames, not the
  capture, so a stale prep silently keeps the old footage (it once kept the
  first Ship Shape in v1). Compare the capture's date with `prep-2x/clips/<id>`.
- Pixel art (`pixel: true` in `edit.mjs`, the Playdate games) is never scaled
  on the stage: a slow zoom of a few percent smears 1-px dither into uneven dots.
- `alimiter` changes a stream's length: pad before it and trim after it, or
  `encode.sh`'s `-shortest` cuts the picture to the shorter audio.
