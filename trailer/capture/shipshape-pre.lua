-- Ship Shape for the HIGH trailer: the game's own GameplayScene, RunSession,
-- DeckGenerator and Rules, run headless by pdpreview with this file before
-- main.lua (--pre). What pdpreview's shim lacks is stood in for here:
--
--  * Noble Engine: a small stand-in with the same frame order (Sequence, the
--    scene's background, the scene's update), the real Sequence library under
--    it, and Noble.new starting a classic shift at once instead of the title.
--  * The save, certification, Daily and scoreboard services: stubs that keep
--    nothing (GameplayScene only asks them for a run id).
--  * Playdate calls the shim has not got: drawArc, image:draw with a source
--    rect, inverted and NXOR text, drawTextInRect, the system font, ...
--  * The game's Lua uses Playdate's += and -=; import rewrites them.
--
-- The shift starts mid-way, SHOT.correct orders already shipped, with
-- math.random seeded with SHOT.seed so every run deals the same belts. A
-- player stands in too: it reads each order, cranks to the nearest card that
-- follows the rules and ships it (right on the d-pad), all through the same
-- input handlers pdpreview's --keys reach.
--
-- SHOT (seed, correct, ...) may be set before this file runs; SHOT_LOG holds
-- what each order was and when it shipped, for the capture script.

local gfx = playdate.graphics
SHOT = SHOT or {}
SHOT.seed = SHOT.seed or 7
SHOT.correct = SHOT.correct or 6 -- orders shipped before the first frame
SHOT.read = SHOT.read or 3       -- frames to read an order once its static clears
SHOT.settle = SHOT.settle or 2   -- frames the card rests in the frame before shipping
SHOT.vmax = SHOT.vmax or 14      -- crank degrees a frame, at most
SHOT.accel = SHOT.accel or 3     -- crank degrees a frame, gained each frame
SHOT_LOG = {}

-- ---- Lua the device's runtime has --------------------------------------------

table.create = table.create or function() return {} end
table.indexOfElement = table.indexOfElement or function(t, v)
    for i, x in ipairs(t) do if x == v then return i end end
end

-- ---- what the shim lacks ------------------------------------------------------

rawset(playdate, 'getReduceFlashing', function() return false end)
rawset(playdate, 'scoreboards', {})
rawset(playdate, 'gameWillPause', function() end)
rawset(playdate, 'gameWillResume', function() end)
rawset(playdate, 'drawFPS', function() end)
rawset(playdate, 'metadata', {name = 'Ship Shape', bundleID = 'com.simonezanfini.shipshape', version = '2.0.0'})
rawset(playdate.display, 'getWidth', function() return 400 end)
rawset(playdate.display, 'getHeight', function() return 240 end)
rawset(playdate.display, 'setOffset', function() end) -- the shake; no strikes are filmed
rawset(gfx.sprite, 'setBackgroundDrawingCallback', function() end)

-- Penner's easings, as CoreLibs/easing has them (t, b, c, d).
local function outBounce(t, b, c, d)
    t = t / d
    if t < 1 / 2.75 then return c * (7.5625 * t * t) + b
    elseif t < 2 / 2.75 then t = t - 1.5 / 2.75; return c * (7.5625 * t * t + 0.75) + b
    elseif t < 2.5 / 2.75 then t = t - 2.25 / 2.75; return c * (7.5625 * t * t + 0.9375) + b
    else t = t - 2.625 / 2.75; return c * (7.5625 * t * t + 0.984375) + b end
end
rawset(playdate, 'easingFunctions', {
    linear = function(t, b, c, d) return c * t / d + b end,
    inQuad = function(t, b, c, d) t = t / d; return c * t * t + b end,
    outQuad = function(t, b, c, d) t = t / d; return -c * t * (t - 2) + b end,
    inOutQuad = function(t, b, c, d)
        t = t / d * 2
        if t < 1 then return c / 2 * t * t + b end
        t = t - 1
        return -c / 2 * (t * (t - 2) - 1) + b
    end,
    inQuart = function(t, b, c, d) t = t / d; return c * t ^ 4 + b end,
    outBounce = outBounce,
    inBounce = function(t, b, c, d) return c - outBounce(d - t, 0, c, d) + b end,
})

-- Draw modes by the SDK's numbers. Text in Inverted or NXOR is only ever drawn
-- on black here, so it is white: the shim's fill-white.
gfx.kDrawModeCopy, gfx.kDrawModeFillWhite, gfx.kDrawModeFillBlack = 0, 3, 4
gfx.kDrawModeXOR, gfx.kDrawModeNXOR, gfx.kDrawModeInverted = 5, 6, 7
gfx.kImageUnflipped = 0
do
    local setMode, mode = gfx.setImageDrawMode, 0
    gfx.setImageDrawMode = function(m)
        mode = m
        setMode((m == 6 or m == 7) and 3 or (m == 3 and 3 or 0))
    end
    gfx.getImageDrawMode = function() return mode end
    local setWidth, width = gfx.setLineWidth, 1
    gfx.setLineWidth = function(w) width = w; setWidth(w) end
    gfx.getLineWidth = function() return width end
    local setColor, color = gfx.setColor, 0
    gfx.setColor = function(c) color = c; setColor(c) end
    gfx.getColor = function() return color end
    local bg = 1
    gfx.setBackgroundColor = function(c) bg = c end
    gfx.getBackgroundColor = function() return bg end
    gfx.setDrawOffset = function() end
    gfx.getDrawOffset = function() return 0, 0 end
end

-- drawArc(x, y, radius, startAngle, endAngle) with the line width: the ring
-- between radius - width/2 and radius + width/2 (never below 0), from
-- startAngle clockwise to endAngle, 0 up, as the SDK draws it.
gfx.drawArc = function(x, y, r, a0, a1)
    while a1 <= a0 do a1 = a1 + 360 end
    local w = gfx.getLineWidth()
    local outer, inner = r + w / 2, math.max(0, r - w / 2)
    local pts, steps = {}, math.max(2, math.ceil((a1 - a0) / 6))
    local function at(rad, a)
        a = math.rad(a)
        pts[#pts + 1] = x + rad * math.sin(a)
        pts[#pts + 1] = y - rad * math.cos(a)
    end
    for i = 0, steps do at(outer, a0 + (a1 - a0) * i / steps) end
    if inner == 0 then
        pts[#pts + 1], pts[#pts + 2] = x, y
    else
        for i = steps, 0, -1 do at(inner, a0 + (a1 - a0) * i / steps) end
    end
    gfx.fillPolygon(table.unpack(pts))
end

-- image:draw(x, y, flip, sx, sy, w, h): the source rect copied out once (into
-- a clear image of its own) and drawn.
do
    local probe = gfx.image.new(1, 1)
    local Image = getmetatable(probe).__index
    local plain = Image.draw
    Image.draw = function(self, x, y, flip, sx, sy, w, h)
        if flip and flip ~= 0 then error('not in the shim: image:draw with a flip', 2) end
        if type(sx) == 'table' then sx, sy, w, h = sx.x, sx.y, sx.width, sx.height end
        if sx == nil then return plain(self, x, y) end
        sx, sy = math.floor(sx), math.floor(sy)
        local key = sx .. ',' .. sy .. ',' .. w .. ',' .. h
        rawset(self, 'crops', rawget(self, 'crops') or {})
        local crop = self.crops[key]
        if not crop then
            crop = gfx.image.new(w, h)
            gfx.pushContext(crop)
            plain(self, -sx, -sy)
            gfx.popContext()
            self.crops[key] = crop
        end
        return plain(crop, x, y)
    end
end

-- Text: a font draws its own; U+FE0F (emoji presentation) is not a glyph.
local function plainText(s) return (tostring(s):gsub('\239\184\143', '')) end
local currentFont
gfx.setFont = function(f) currentFont = f; __pd_setFont(f.id) end
gfx.getFont = function() return currentFont end
local systemFont
gfx.getSystemFont = function()
    -- The device's system font, for its ➡️ (the d-pad, its right arm lit): of
    -- the SDK's fonts, Asheville Sans 14 Light draws it at the device's size
    -- (Roobert 11's tables have no picture for it).
    systemFont = systemFont or gfx.font.new('/System/Fonts/Asheville-Sans-14-Light.pft')
    return systemFont
end
local function drawWith(font, s, x, y, align)
    font = font or currentFont or gfx.getSystemFont()
    __pd_setFont(font.id)
    __pd_drawText(plainText(s), x, y, align or 0)
    if currentFont then __pd_setFont(currentFont.id) end
end
gfx.drawText = function(s, x, y, font) drawWith(font, s, x, y, 0) end
gfx.drawTextInRect = function(s, x, y, w, h, leading, truncator, align, font)
    align = align or 0
    local ax = align == 2 and x + w / 2 or align == 1 and x + w or x
    drawWith(font, s, ax, y, align)
end

-- ---- Noble Engine, as much as a shift needs ------------------------------------

local function nobleStandIn()
    import 'CoreLibs/graphics'
    Graphics, Display, Datastore = gfx, playdate.display, playdate.datastore
    Ease = playdate.easingFunctions
    Timer = {new = function() return {} end, updateTimers = function() end}
    Noble = {isTransitioning = false, showFPS = false}
    Utilities = {} -- Noble's; the game adds to it
    import 'libraries/noble/libraries/Sequence'

    Noble.TransitionType = setmetatable({}, {__index = function(_, k) return k end})
    Noble.transition = function() end

    Noble.Text = {ALIGN_LEFT = 0, ALIGN_RIGHT = 1, ALIGN_CENTER = 2}
    Noble.Text.FONT_SYSTEM = gfx.getSystemFont()
    Noble.Text.draw = function(s, x, y, align, _, font) drawWith(font, s, x, y, align) end

    local function store()
        local values, defaults = {}, {}
        return {
            setup = function(d) for k, v in pairs(d) do defaults[k] = v; values[k] = v end end,
            resetAll = function() for k, v in pairs(defaults) do values[k] = v end end,
            set = function(k, v) values[k] = v end,
            get = function(k) return values[k] end,
            save = function() end,
        }
    end
    Noble.Settings, Noble.GameData = store(), store()

    local handler
    Noble.Input = {
        setHandler = function(h)
            if handler then playdate.inputHandlers.pop() end
            handler = h or {}
            playdate.inputHandlers.push(handler)
        end,
        setCrankIndicatorStatus = function() end,
    }

    NobleScene = {}
    class('NobleScene').extends(Object)
    NobleScene.backgroundColor = gfx.kColorWhite
    NobleScene.inputHandler = {}
    function NobleScene:init() self.name = self.className end
    function NobleScene:enter() end
    function NobleScene:start() Noble.Input.setHandler(self.inputHandler) end
    function NobleScene:update() end
    function NobleScene:drawBackground()
        gfx.setColor(self.backgroundColor)
        gfx.fillRect(0, 0, 400, 240)
        gfx.setColor(gfx.kColorBlack)
    end
    function NobleScene:exit() end
    function NobleScene:finish() end
    function NobleScene:pause() end
    function NobleScene:resume() end

    local scene
    Noble.currentScene = function() return scene end
    -- The shift, at once: no title, no tutorial, no transition.
    Noble.new = function()
        math.randomseed(SHOT.seed)
        scene = ShotScene()
        scene:enter()
        scene:start()
        playdate.update = function()
            pilot(scene)
            Sequence.update()
            scene:drawBackground()
            scene:update()
        end
    end
end

-- ---- the services: nothing kept ------------------------------------------------

local function services()
    local profile = {hardened = false, preferences = {reducedEffects = false}}
    local nothing = function() end
    PlayerProfileStore = {new = function() return {} end, MAX_COUNT = 1e9}
    ProgressService = {new = function()
        return {
            profile = profile,
            startRun = function(_, mode) return {id = 'run-1', mode = mode} end,
            handle = nothing, export = nothing, checkpoint = nothing,
        }
    end}
    DailyService = {new = function() return {refresh = nothing} end}
    AchievementBridge = {new = function() return {sync = nothing} end}
    LeaderboardService = {new = function() return {refreshCapabilities = nothing, submit = nothing} end}
end

-- ---- import: the game's own files, but for the stand-ins ------------------------

local FAKE = {
    ['libraries/noble/Noble'] = nobleStandIn,
    ['game/PlayerProfileStore'] = services,
}
local SKIP = {
    'libraries/pd%-achievements/', 'game/ProgressService', 'game/Certifications', 'game/AchievementBridge',
    'game/DailyService', 'game/LeaderboardService', 'game/CertificationViewer', 'utilities/navigator/',
}
-- The scenes a shift never reaches: names only.
local SCENES = {'TitleScene', 'HardPlayScene', 'GameOverScene', 'ExpressScene', 'DailyScene', 'PersonnelScene',
                'TutorialScene', 'CreditScene', 'ScoreScene', 'HardModeUnlockedScene'}
for _, name in ipairs(SCENES) do SKIP[#SKIP + 1] = '^scenes/' .. name .. '$' end

-- Playdate Lua's `x += y` (and -=, *=, /=), as plain Lua.
local function compound(src)
    return (src:gsub('([%w_%.%[%]"\']+)%s*([%+%-%*/])=%s*([^\n]+)', function(lhs, op, rhs)
        local expr, comment = rhs:match('^(.-)%s*(%-%-.*)$')
        expr, comment = expr or rhs, comment or ''
        return lhs .. ' = ' .. lhs .. ' ' .. op .. ' (' .. expr .. ') ' .. comment
    end))
end

local plainImport, done = import, {}
function import(path)
    path = path:gsub('%.lua$', '')
    if path:match('^CoreLibs/') then return plainImport(path) end
    if done[path] then return end
    done[path] = true
    if FAKE[path] then return FAKE[path]() end
    for _, pattern in ipairs(SKIP) do
        if path:match(pattern) then
            local name = path:match('^scenes/(.+)$')
            if name then _G[name] = {} end
            return
        end
    end
    local src = __pd_source(path)
    if not src then error('import: no ' .. path .. '.lua in the Source folder', 2) end
    assert(load(compound(src), '@' .. path .. '.lua'))()
end

-- ---- the shift, mid-way --------------------------------------------------------

-- A classic shift with SHOT.correct orders already shipped, all first time:
-- the rules, belt length and score they would have reached.
local function shotScene()
    ShotScene = {}
    class('ShotScene').extends(PlayScene)
    function ShotScene:init()
        ShotScene.super.init(self)
        local c, score = SHOT.correct, 0
        for k = 0, c - 1 do score = score + 5 + self.mode.initial_deck_size + 2 * k end
        local s = self.session
        s.correct, s.resolved, s.ordersStarted, s.score = c, c, c, score
        self.correct_rounds, self.score, self.rounds = c, score, c
        self.size = self.mode.initial_deck_size + 2 * c
        local best = -1
        for k, p in pairs(self.mode.progression) do
            if k <= c and k > best then
                best = k
                self.available_shapes, self.available_colors, self.available_tests = p.shapes, p.colors, p.tests
            end
        end
        GetScoreMessageManager():clear() -- no "Good Luck!": the shift is under way
    end
end

-- ---- the player ------------------------------------------------------------------

local STEP = 40 -- crank degrees a card
local frame, read, settle, v, goal, order = 0, 0, 0, 0, nil, nil

-- The crank tick that centres the nearest card that follows the rules.
local function nearestMatch(scene)
    local tick, deck = scene.crank_state.tick, scene.deck
    local n, best, bestCards = #deck, nil, nil
    for i, card in ipairs(deck) do
        if Rules.matches(scene.target, card) then
            local base = STEP * (i - 1) + STEP / 2
            local k = math.floor((tick - base) / (STEP * n) + 0.5)
            for _, kk in ipairs({k - 1, k, k + 1}) do
                local t = base + STEP * n * kk
                if not best or math.abs(t - tick) < math.abs(best - tick) then best = t end
            end
        end
    end
    return best
end

function pilot(scene)
    frame = frame + 1
    if not scene.started or scene.session.status ~= 'running' then return end
    if scene.is_after_round then
        goal, read, settle = nil, SHOT.read, 0
        if not order or order.n ~= scene.rounds then
            order = {n = scene.rounds, start = frame, target = scene.target.shape .. '/' .. scene.target.color,
                     rule = scene.target.shape_test .. scene.target.color_test, deck = #scene.deck}
            SHOT_LOG[#SHOT_LOG + 1] = order
        end
        return
    end
    if read > 0 then read = read - 1; return end
    if not goal then
        goal = nearestMatch(scene)
        order.cards = math.floor(math.abs(goal - scene.crank_state.tick) / STEP + 0.5)
    end
    local d = goal - scene.crank_state.tick
    if math.abs(d) < 1e-6 then
        settle = settle + 1
        v = 0
        if settle > SHOT.settle then
            order.ship, order.score = frame, scene.score
            __button('right', 'Down')
            __button('right', 'Up')
            order.after = scene.score
        end
        return
    end
    local speed = math.min(math.abs(d), SHOT.vmax, v + SHOT.accel, math.sqrt(2 * SHOT.accel * math.abs(d)) + 0.5)
    v = speed
    __cranked(d > 0 and speed or -speed)
end

-- PlayScene is the last scene main.lua imports before it launches.
local afterPlay = import
function import(path)
    afterPlay(path)
    if path == 'scenes/PlayScene' and not ShotScene then shotScene() end
end

-- What SHOT_LOG says, for --eval.
function shotLog()
    local out = {}
    for _, o in ipairs(SHOT_LOG) do
        out[#out + 1] = string.format('%d %d %s %s deck=%d cards=%s ship=%s score=%s->%s', o.n, o.start, o.rule,
            o.target, o.deck, tostring(o.cards), tostring(o.ship), tostring(o.score), tostring(o.after))
    end
    return table.concat(out, '\n')
end
