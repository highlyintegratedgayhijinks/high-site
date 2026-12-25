-- Tiny Atlas for the HIGH trailer: the game's own Lua (its Find it round, map, sidebar, hit map and
-- scoring) run headless by pdpreview with this file before main.lua (--pre). What pdpreview's shim
-- lacks is stood in for here:
--
--  * playdate.file: the two binary files the game reads (data/hitmap.bin, data/outlines.bin) come in
--    SHOT_FILES, written into the pre by tinyatlas.mjs.
--  * CoreLibs/ui (gridview, crankIndicator), CoreLibs/timer, getCrankTicks, the font and image
--    methods the shim has not got, drawPixel, the menu image: enough for the screens to load.
--  * The crosshair's XOR (kColorXOR): pdpreview can't read a pixel back, so the lines drawn in
--    XOR are kept (SHOT_XOR) and tinyatlas.mjs inverts them in each recorded frame.
--
-- No title screen: the boot goes straight into a Find it round, math.random seeded with SHOT.seed
-- so every run asks the same countries. A player stands in too: it reads the country asked, pans
-- the map to it with the d-pad (through FindScreen's own handlers, as pdpreview's --keys would) and
-- answers with Ⓐ, then skips the right answer's second with Ⓐ.
--
-- SHOT (seed, ...) may be set before this file runs; SHOT_LOG says what was asked and when it was
-- found, for the capture script.

local gfx = playdate.graphics
SHOT = SHOT or {}
SHOT.seed = SHOT.seed or 166
SHOT.done = SHOT.done or 1   -- questions already found when the round opens
SHOT.read = SHOT.read or 4     -- frames to read the question before moving
SHOT.settle = SHOT.settle or 3 -- frames on the country before Ⓐ
SHOT.skip = SHOT.skip or 6     -- frames of the right answer's feedback before Ⓐ moves on
SHOT_FILES = SHOT_FILES or {}
SHOT_LOG = {}

-- ---- what the shim lacks ------------------------------------------------------------

rawset(playdate, 'isSimulator', false)
rawset(playdate, 'simulator', false)
rawset(playdate, 'argv', {})
rawset(playdate, 'setMenuImage', function() end)
rawset(playdate, 'isCrankDocked', function() return false end)

-- playdate.file, for the files SHOT_FILES holds.
rawset(playdate, 'file', {
  exists = function(path) return SHOT_FILES[path] ~= nil end,
  getSize = function(path) return SHOT_FILES[path] and #SHOT_FILES[path] end,
  open = function(path)
    local data = SHOT_FILES[path]
    if not data then return nil, 'no file ' .. path end
    local pos = 1
    return {
      read = function(_, n) local s = data:sub(pos, pos + n - 1); pos = pos + n; return s end,
      close = function() end,
    }
  end,
})

-- CoreLibs/crank's getCrankTicks: whole ticks of 360/n degrees since the last call.
do
  local acc = 0
  rawset(playdate, 'getCrankTicks', function(n)
    acc = acc + (playdate.getCrankChange())
    local per = 360 / n
    local ticks = acc >= 0 and math.floor(acc / per) or -math.floor(-acc / per)
    acc = acc - ticks * per
    return ticks
  end)
end

-- CoreLibs/timer: only what the game touches (List's key repeat, which a Find it round never uses).
rawset(playdate, 'timer', {
  updateTimers = function() end,
  keyRepeatTimer = function() return {remove = function() end} end,
})

-- CoreLibs/ui: List's and Result's grid views and the crank indicator, which never show here.
local function gridview()
  local row, rows = 1, 0
  return {
    setNumberOfRows = function(self, n) rows = n end,
    getNumberOfRows = function() return rows end,
    setSelectedRow = function(self, r) row = r end,
    getSelectedRow = function() return row end,
    setScrollPosition = function() end,
    scrollToRow = function() end,
    drawInRect = function() end,
    needsDisplay = false,
  }
end
rawset(playdate, 'ui', {
  gridview = {new = function() return gridview() end},
  crankIndicator = {draw = function() end, resetAnimation = function() end},
})

-- Graphics the shim has not got.
gfx.kColorXOR = 3
gfx.kDrawModeInverted = 7
gfx.drawPixel = function(x, y) gfx.fillRect(x, y, 1, 1) end
gfx.setStencilImage = function() end
gfx.getDisplayImage = function() return gfx.image.new(400, 240) end
do
  local setColor, drawLine, xor = gfx.setColor, gfx.drawLine, nil
  gfx.setColor = function(c)
    if c == 3 then xor = {}; SHOT_XOR_NOW = xor; return end
    xor = nil
    setColor(c)
  end
  gfx.drawLine = function(x1, y1, x2, y2)
    if xor then
      for _, v in ipairs({x1, y1, x2, y2}) do xor[#xor + 1] = v end
      return
    end
    drawLine(x1, y1, x2, y2)
  end
  local setMode = gfx.setImageDrawMode
  gfx.setImageDrawMode = function(m) setMode(m == 7 and 0 or m) end -- Inverted: List's and the mark picker's, never filmed
end

-- Fonts: drawText and drawTextAligned on the font itself, which leave the font set as it was.
do
  local probe = gfx.font.new('fonts/Roobert-10-Bold')
  local Font = getmetatable(probe).__index
  local current
  local setFont = gfx.setFont
  gfx.setFont = function(f) current = f; setFont(f) end
  gfx.getFont = function() return current end
  local function with(font, s, x, y, align)
    __pd_setFont(font.id)
    __pd_drawText(tostring(s), x, y, align or 0)
    if current then __pd_setFont(current.id) end
  end
  rawset(Font, 'drawText', function(self, s, x, y) with(self, s, x, y, 0) end)
  rawset(Font, 'drawTextAligned', function(self, s, x, y, align) with(self, s, x, y, align) end)
end

-- An image drawn in kDrawModeFillWhite: the shim blits it as it is. The only one the screens
-- filmed draw so is a city name's ink, set with drawText, stamped white round itself for a halo
-- (cities.lua). So each image keeps the text drawn into it since it was last cleared, and one drawn
-- in FillWhite draws that text again, white, which is what the device shows.
do
  local probe = gfx.image.new(1, 1)
  local Image = getmetatable(probe).__index
  local stack, mode, fontId = {}, 0, 0
  local push, pop, clear, setMode = gfx.pushContext, gfx.popContext, gfx.clear, gfx.setImageDrawMode
  local texts = setmetatable({}, {__mode = 'k'})  -- image -> {{font id, s, x, y, align}, ...}
  gfx.pushContext = function(img) stack[#stack + 1] = img or false; push(img) end
  gfx.popContext = function() stack[#stack] = nil; pop() end
  gfx.clear = function(c)
    local img = stack[#stack]
    if img then texts[img] = {} end
    clear(c)
  end
  gfx.setImageDrawMode = function(m) mode = m; setMode(m) end
  gfx.getImageDrawMode = function() return mode end
  local setFontId, drawText = __pd_setFont, __pd_drawText
  __pd_setFont = function(id) fontId = id; setFontId(id) end
  __pd_drawText = function(s, x, y, align)
    local img = stack[#stack]
    if img then
      texts[img] = texts[img] or {}
      table.insert(texts[img], {fontId, s, x, y, align})
    end
    drawText(s, x, y, align)
  end
  local draw = Image.draw
  rawset(Image, 'draw', function(self, x, y, ...)
    if mode == gfx.kDrawModeFillWhite and texts[self] then
      local was = fontId
      for _, t in ipairs(texts[self]) do
        setFontId(t[1])
        drawText(t[2], x + t[3], y + t[4], t[5])
      end
      setFontId(was)
      return
    end
    return draw(self, x, y, ...)
  end)
end

-- Images: drawScaled is only reached by a zoom, which the player never makes.
do
  local probe = gfx.image.new(1, 1)
  local Image = getmetatable(probe).__index
  rawset(Image, 'drawScaled', function() error('not in the shim: image:drawScaled (the player never zooms)', 2) end)
end

-- ---- the round, at once ----------------------------------------------------------------

-- Every frame, after the game's update: the XOR lines now on screen, kept per frame. The crosshair
-- is only drawn over a freshly drawn map, so the lines last drawn are the ones showing.
local tick, xorShown, xorLog = 0, nil, {}
local function endOfFrame()
  tick = tick + 1
  if SHOT_XOR_NOW ~= xorShown then
    xorShown = SHOT_XOR_NOW
    xorLog[#xorLog + 1] = tick .. ' ' .. table.concat(xorShown or {}, ',')
  end
end

local findRound, findControl, exploreControl, lastControl, inIntro = nil, nil, nil, nil, false
local afterImport = import
function import(path)
  afterImport(path)
  if path == 'home' then
    HomeScreen.enter = function() end
    HomeScreen.update = function() end
  elseif path == 'mapcontrol' then
    local new = MapControl.new
    MapControl.new = function(...) lastControl = new(...); findControl = lastControl; return lastControl end
  elseif path == 'mapscreen' then
    exploreControl = lastControl -- made as mapscreen.lua loads
    local update = MapScreen.update
    MapScreen.update = function() explorer(); update() end
  elseif path == 'findround' then
    -- SHOT.done questions already found, all of them right
    local new = FindRound.new
    FindRound.new = function(...)
      findRound = new(...)
      for k = 1, SHOT.done or 0 do
        local q = findRound.questions[k]
        q.guess, q.correct = q.answer, true
        findRound.score, findRound.index = findRound.score + 1, k + 1
      end
      return findRound
    end
  elseif path == 'intro' then
    local at = Intro.at
    Intro.at = function(...) inIntro = true; return at(...) end
  elseif path == 'findscreen' then
    local update = FindScreen.update
    FindScreen.update = function()
      local intro = inIntro
      inIntro = false
      pilot(intro)
      update()
    end
  elseif path == 'capture' then
    Capture.start = function()
      math.randomseed(SHOT.seed)
      if SHOT.mode == 'explore' then
        local w = MapMath.size(SHOT.level)
        App.exploreFrom({level = SHOT.level, fx = SHOT.start[1] / w, fy = SHOT.start[2] / w},
          Nav.indexOfCode(COUNTRIES, SHOT.start[3]))
      else
        App.startQuiz('find')
      end
    end
    Capture.update = endOfFrame
  end
end

-- ---- the player ------------------------------------------------------------------------

local frame, held, q = 0, {}, nil
local function hold(name, on)
  if (held[name] or false) == on then return end
  held[name] = on
  __button(name, on and 'Down' or 'Up')
end
local function tap(name) __button(name, 'Down'); __button(name, 'Up') end

-- intro: the round's intro was still playing last frame (arrows do nothing then).
function pilot(intro)
  frame = tick + 1
  local r, control = findRound, findControl
  if intro or not r or not control then return end
  if r.phase == 'feedback' then
    for _, d in ipairs({'up', 'down', 'left', 'right'}) do hold(d, false) end
    q.wait = (q.wait or 0) + 1
    if q.wait == SHOT.skip then tap('a') end
    return
  end
  if r.phase ~= 'asking' then return end
  if not q or q.index ~= r.index then
    q = {index = r.index, answer = r:current().answer, start = frame, read = SHOT.read, settle = 0}
    SHOT_LOG[#SHOT_LOG + 1] = q
  end
  if q.read > 0 then q.read = q.read - 1; return end
  local c, v = COUNTRIES[q.answer], control.view
  local w = MapMath.size(v.level)
  local dx = MapMath.wrapHalf(c.px - v.fx) * w
  local dy = (c.py - v.fy) * w
  local speed = math.min(10, 2 + control.holdFrames // 10)
  hold('right', dx > speed / 2)
  hold('left', dx < -speed / 2)
  hold('down', dy > speed / 2)
  hold('up', dy < -speed / 2)
  if math.abs(dx) <= speed / 2 and math.abs(dy) <= speed / 2 then
    q.settle = q.settle + 1
    if q.settle == SHOT.settle then
      q.found, q.right = frame, Pick.isOn(v, HIT, q.answer)
      tap('a')
    end
  end
end

-- Explore: SHOT.start = {x, y, code}, where the crosshair starts (in the level's pixels) and the
-- country the sidebar shows; SHOT.route, a list of stops, each {country code, pause, pages = n}: the
-- crosshair is steered to the country's own point (where the game lands on it) and rests there
-- `pause` frames, pressing Ⓑ every n frames of it if pages is set; a stop with no pause is passed
-- through at speed, turning for the next one EARLY px before it.
local EARLY = 14
local leg = 1
function explorer()
  frame = tick + 1
  local control, stop = exploreControl, SHOT.route and SHOT.route[leg]
  if not control or not stop then
    for _, d in ipairs({'up', 'down', 'left', 'right'}) do hold(d, false) end
    return
  end
  local c, v = COUNTRIES[Nav.indexOfCode(COUNTRIES, stop[1])], control.view
  local w = MapMath.size(v.level)
  local dx = MapMath.wrapHalf(c.px - v.fx) * w
  local dy = (c.py - v.fy) * w
  if stop.rest then
    stop.rest = stop.rest - 1
    -- pages: Ⓑ every `pages` frames of the rest, round the facts pages and back to the first
    if stop.pages and stop.rest % stop.pages == 0 and stop.rest > 0 then tap('b') end
    if stop.rest <= 0 then leg = leg + 1 end
    return
  end
  local speed = math.min(10, 2 + control.holdFrames // 10)
  local near = (stop[2] or 0) == 0 and math.max(EARLY, speed) or speed / 2
  if math.abs(dx) <= near and math.abs(dy) <= near then
    SHOT_LOG[#SHOT_LOG + 1] = {index = leg, start = frame, answer = Nav.indexOfCode(COUNTRIES, stop[1]),
                               found = frame, right = Pick.at(v, HIT) == Nav.indexOfCode(COUNTRIES, stop[1])}
    if (stop[2] or 0) > 0 then
      for _, d in ipairs({'up', 'down', 'left', 'right'}) do hold(d, false) end
      stop.rest = stop[2]
    else
      leg = leg + 1
      return explorer()
    end
    return
  end
  hold('right', dx > speed / 2)
  hold('left', dx < -speed / 2)
  hold('down', dy > speed / 2)
  hold('up', dy < -speed / 2)
end

-- What SHOT_LOG says, then the XOR lines, for --eval: "Q index start code found right" lines,
-- then "X frame x1,y1,x2,y2,..." each time the lines on screen change.
function shotLog()
  local out = {}
  for _, o in ipairs(SHOT_LOG) do
    out[#out + 1] = string.format('Q %d %d %s %s %s', o.index, o.start, COUNTRIES[o.answer].code,
      tostring(o.found), tostring(o.right))
  end
  for _, x in ipairs(xorLog) do out[#out + 1] = 'X ' .. x end
  return table.concat(out, '\n')
end
