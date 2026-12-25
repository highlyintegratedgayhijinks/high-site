-- Pizza Spin for the HIGH trailer: the game's own GameScene, slices, orders,
-- dish, cooking, streak and pay, run headless by pdpreview with this file
-- before main.lua (--pre). What pdpreview's shim lacks is stood in for here:
--
--  * Sprites: a display list drawn every gfx.sprite.update(), in z order
--    (ties in the order they were added), each sprite's update() called
--    first, as the device's sprite library does. Flipped both ways is drawn
--    as half a turn. Scale is not drawn (only the streak badge's 0.2 s pop
--    uses it).
--  * Image tables: one image a cell, cut by pizzaspin.mjs into __cells/.
--  * image:rotatedImage (quarter turns), fadedImage (an ordered dither, as
--    the device's), invertedImage (copies pizzaspin.mjs inverted, in __inv/).
--  * The SDK's own CoreLibs timer, animator and easing, from __sdk/; the
--    geometry point they need.
--  * Sound: nothing plays (the trailer has its own music); samples say they
--    last a second, so the voices queue as they do.
--  * The game's Lua uses Playdate's += and -=; import rewrites them.
--
-- The title is skipped: once main.lua has run, a GameScene starts at shift
-- SHOT.stage with SHOT.score in the register, SHOT.serves towards the streak
-- and the counter full, math.random seeded with SHOT.seed. A cook plays it
-- (pilot, below) through the same input handlers pdpreview's --keys reach.
-- SHOT_LOG holds every move, for the capture script.

local pd = playdate
local gfx = pd.graphics
SHOT = SHOT or {}
SHOT.seed = SHOT.seed or 1
SHOT.stage = SHOT.stage or 4
SHOT.score = SHOT.score or 0
SHOT.serves = SHOT.serves or 0
SHOT_LOG = {}
SHEETS = SHEETS or {}

-- ---- Lua the device's runtime has ----------------------------------------------

table.indexOfElement = table.indexOfElement or function(t, v)
    for i, x in ipairs(t) do if x == v then return i end end
end

do
    local seed = math.randomseed
    math.randomseed = function() seed(SHOT.seed) end
end

-- ---- what the shim lacks: system --------------------------------------------------

rawset(pd, 'simulator', false)
rawset(pd, 'isSimulator', false)
rawset(pd, 'argv', {})
rawset(pd, 'setMenuImage', function() end)
rawset(pd, 'ui', {crankIndicator = {draw = function() end, getBounds = function() return 0, 0, 0, 0 end}})
rawset(pd.display, 'getWidth', function() return 400 end)
rawset(pd.display, 'getHeight', function() return 240 end)
rawset(pd.display, 'getSize', function() return 400, 240 end)

-- Sound: every object answers every call with nothing, but its length and
-- whether it plays.
do
    local mt = {}
    local function obj() return setmetatable({}, mt) end
    mt.__index = function(_, k)
        if k == 'getLength' then return function() return 1 end end
        if k == 'isPlaying' then return function() return false end end
        return function() return obj() end
    end
    local function maker() return {new = function() return obj() end} end
    rawset(pd, 'sound', setmetatable({
        sample = maker(), sampleplayer = maker(), fileplayer = maker(), synth = maker(),
        getCurrentTime = function() return pd.getCurrentTimeMilliseconds() / 1000 end,
        kWaveSine = 0, kWaveSquare = 1, kWaveSawtooth = 2, kWaveTriangle = 3, kWaveNoise = 4,
    }, {__index = function() return maker() end}))
end

-- ---- geometry: the point the animator and the slices' jumps use --------------------

do
    local point = {}
    point.__index = point
    local function P(x, y) return setmetatable({x = x, y = y}, point) end
    point.new = P
    function point:copy() return P(self.x, self.y) end
    function point:offset(dx, dy) self.x = self.x + dx; self.y = self.y + dy end
    function point:unpack() return self.x, self.y end
    point.__add = function(a, b) return P(a.x + b.x, a.y + b.y) end
    point.__sub = function(a, b) return P(a.x - b.x, a.y - b.y) end
    point.__mul = function(a, b) if type(a) == 'number' then a, b = b, a end return P(a.x * b, a.y * b) end
    rawset(pd, 'geometry', {point = point, rect = {}, lineSegment = {}, arc = {}, polygon = {}, vector2D = {}})
end

-- ---- images ------------------------------------------------------------------------

gfx.kImageUnflipped, gfx.kImageFlippedX, gfx.kImageFlippedY, gfx.kImageFlippedXY = 0, 1, 2, 3
gfx.kDrawModeInverted = 7

local Image
do
    local probe = gfx.image.new(1, 1)
    Image = getmetatable(probe).__index
    local plainNew = gfx.image.new
    -- an image from a file remembers its path, for invertedImage
    gfx.image.new = function(a, b, c)
        if type(a) == 'string' then
            local path = a:gsub('%.png$', '')
            local img, err = plainNew(path)
            if img then img.path = path end
            return img, err
        end
        return plainNew(a, b, c)
    end
    rawset(Image, 'rotatedImage', function(self, angle)
        if angle % 90 ~= 0 then error('not in the pre: rotatedImage by ' .. angle, 2) end
        local quarter = (angle // 90) % 2 == 1
        local w, h = self.w, self.h
        if quarter then w, h = h, w end
        local out = plainNew(w, h)
        gfx.pushContext(out)
        __pd_imageDrawRotated(self.id, w / 2, h / 2, angle)
        gfx.popContext()
        return out
    end)
    rawset(Image, 'invertedImage', function(self)
        local inv = self.path and plainNew('__inv/' .. self.path)
        if not inv then error('not in the pre: invertedImage of ' .. tostring(self.path), 2) end
        return inv
    end)
    rawset(Image, 'fadedImage', function(self, alpha, dither)
        local out = plainNew(self.w, self.h)
        gfx.pushContext(out)
        self:drawFaded(0, 0, alpha, dither)
        gfx.popContext()
        return out
    end)
    rawset(Image, 'copy', function(self)
        local out = plainNew(self.w, self.h)
        gfx.pushContext(out)
        __pd_imageDraw(self.id, 0, 0)
        gfx.popContext()
        out.path = self.path
        return out
    end)
end

-- Image tables: the cells pizzaspin.mjs cut, loaded as they're asked for.
do
    local Table = {}
    Table.__index = Table
    function Table:getImage(i)
        i = math.floor(i)
        if i < 1 or i > self.n then error(('frame %d of %s, which has %d'):format(i, self.path, self.n), 2) end
        local img = self.cells[i]
        if not img then
            img = gfx.image.new('__cells/' .. self.path .. '/' .. i)
            self.cells[i] = img
        end
        return img
    end
    function Table:getLength() return self.n end
    function Table:drawImage(i, x, y) __pd_imageDraw(self:getImage(i).id, x, y) end
    rawset(gfx, 'imagetable', {new = function(path)
        path = path:gsub('%.png$', '')
        local n = SHEETS[path]
        if not n then return nil end
        return setmetatable({path = path, n = n, cells = {}}, Table)
    end})
end

-- ---- sprites -----------------------------------------------------------------------

do
    local list, added = {}, setmetatable({}, {__mode = 'k'})
    local Sprite = {className = 'Sprite'}
    Sprite.__index = Sprite
    Sprite.super = Object
    setmetatable(Sprite, {__index = Object, __call = function(cls, ...)
        local o = setmetatable({}, cls)
        o:init(...)
        return o
    end})

    function Sprite:init(image) if image then self:setImage(image) end end
    function Sprite.new(image) return Sprite(image) end
    function Sprite:setImage(img, flip, scale)
        self._img, self._flip = img, flip or 0
        if scale then self._scale = scale end
    end
    function Sprite:getImage() return self._img end
    function Sprite:moveTo(x, y)
        if type(x) == 'table' then x, y = x.x, x.y end
        self.x, self.y = x, y
    end
    function Sprite:moveBy(dx, dy) self:moveTo((self.x or 0) + dx, (self.y or 0) + dy) end
    function Sprite:getPosition() return self.x or 0, self.y or 0 end
    function Sprite:setZIndex(z) self._z = z end
    function Sprite:getZIndex() return self._z or 0 end
    function Sprite:setVisible(v) self._hidden = not v end
    function Sprite:isVisible() return not self._hidden end
    function Sprite:setCenter(cx, cy) self._cx, self._cy = cx, cy end
    function Sprite:setScale(s) self._scale = s end
    function Sprite:getScale() return self._scale or 1 end
    function Sprite:setUpdatesEnabled(on) self._frozen = not on end
    function Sprite:setIgnoresDrawOffset() end
    function Sprite:setOpaque() end
    function Sprite:markDirty() end
    function Sprite:setSize(w, h) self._w, self._h = w, h end
    function Sprite:getSize()
        if self._img then return self._img.w, self._img.h end
        return self._w or 0, self._h or 0
    end
    function Sprite:add()
        if not added[self] then
            added[self] = true
            list[#list + 1] = self
        end
    end
    function Sprite:remove()
        if not added[self] then return end
        added[self] = nil
        for i = #list, 1, -1 do if list[i] == self then table.remove(list, i) end end
    end
    Sprite.removeSprite = Sprite.remove
    -- A copy, in the display list if the original is, as the device's is.
    function Sprite:copy()
        local c = {}
        for k, v in pairs(self) do c[k] = v end
        setmetatable(c, getmetatable(self))
        if added[self] then Sprite.add(c) end
        return c
    end
    function Sprite.getAllSprites()
        local out = {}
        for i, s in ipairs(list) do out[i] = s end
        return out
    end
    function Sprite.spriteCount() return #list end
    function Sprite.removeAll()
        for _, s in ipairs(list) do added[s] = nil end
        list = {}
    end
    function Sprite.performOnAllSprites(f) for _, s in ipairs(Sprite.getAllSprites()) do f(s) end end
    function Sprite.addDirtyRect() end
    function Sprite.setBackgroundDrawingCallback() end
    function Sprite.redrawBackground() end

    local function draw(s)
        local img = s._img
        if not img or s._hidden then return end
        local left = math.floor((s.x or 0) - img.w * (s._cx or 0.5))
        local top = math.floor((s.y or 0) - img.h * (s._cy or 0.5))
        local flip = s._flip or 0
        if flip == 0 then
            __pd_imageDraw(img.id, left, top)
        elseif flip == 3 then
            __pd_imageDrawRotated(img.id, left + img.w / 2, top + img.h / 2, 180)
        else
            error('not in the pre: a sprite flipped one way', 2)
        end
    end

    -- Every sprite's update, then the screen: white, and every sprite, in z order.
    -- gfx.sprite.update() draws; a sprite's own update() (sprite:update()) does nothing
    function Sprite.update(self)
        if self then return end
        for _, s in ipairs(Sprite.getAllSprites()) do
            if added[s] and not s._frozen then s:update() end
        end
        local order = {}
        for i, s in ipairs(list) do order[i] = {s = s, i = i, z = s._z or 0} end
        table.sort(order, function(a, b) if a.z ~= b.z then return a.z < b.z end return a.i < b.i end)
        gfx.clear(gfx.kColorWhite)
        for _, o in ipairs(order) do draw(o.s) end
    end

    rawset(gfx, 'sprite', Sprite)
end

-- ---- import: the SDK's timer, animator and easing; += made plain Lua --------------------

local function compound(src)
    return (src:gsub('([%w_%.%[%]]+)%s*([%+%-%*/%%|&])=%s*([^\n]+)', function(lhs, op, rhs)
        local expr, comment = rhs:match('^(.-)%s*(%-%-.*)$')
        expr, comment = expr or rhs, comment or ''
        return lhs .. ' = ' .. lhs .. ' ' .. op .. ' (' .. expr .. ') ' .. comment
    end))
end

-- As pdc finds them: from the Source folder, or beside the file importing.
local REAL = {timer = true, animator = true, easing = true}
local plainImport, done, dirs = import, {}, {''}
function import(path)
    path = path:gsub('%.lua$', '')
    local core = path:match('^CoreLibs/(.+)$')
    if core and not REAL[core] then return plainImport(path) end
    local file = core and ('__sdk/' .. path) or path
    local src = __pd_source(file)
    if not src and not core then
        file = dirs[#dirs] .. path
        src = __pd_source(file)
    end
    if done[file] then return end
    if not src then error('import: no ' .. path .. '.lua in the Source folder', 2) end
    done[file] = true
    dirs[#dirs + 1] = file:match('^(.*/)') or ''
    assert(load(compound(src), '@' .. file .. '.lua'))()
    table.remove(dirs)
    if path == 'main' then afterMain() end
end

-- ---- the shift -----------------------------------------------------------------------

local function scene() return sceneManager._scenes[#sceneManager._scenes] end
local frame = 0
local function log(fmt, ...) SHOT_LOG[#SHOT_LOG + 1] = frame .. ' ' .. fmt:format(...) end

function afterMain()
    -- A run starts at the shift filmed
    local newRun = Run.new
    Run.new = function(...)
        local r = newRun(...)
        r.stage = SHOT.stage
        r.streak.serves = SHOT.serves
        return r
    end
    sceneManager:enter(GameScene())
    local s = scene()
    s:incrementScore(SHOT.score)
    s:updateStreak()
    while #s:getActiveOrders() < s:getMaxOrders() do s:addOrder() end
    -- the dish, dealt again from the orders now up
    for i = #s.incomingIngredients, 1, -1 do s.incomingIngredients[i]:remove() end
    s.incomingIngredients = {}
    for i = 1, 4 do s.incomingIngredients[i] = s:generateIncomingIngredient(i) end

    -- What the game does, logged
    local wrapLog = function(owner, name, say)
        local f = owner[name]
        owner[name] = function(self, ...)
            local a, b = f(self, ...)
            say(self, ...)
            return a, b
        end
    end
    wrapLog(GameScene, 'addOrder', function(g)
        local o = g:getActiveOrders()
        log('order up: %d on the counter', #o)
    end)
    wrapLog(GameScene, 'incrementStrikes', function(g) log('STRIKE %d', g.strikes) end)
    wrapLog(GameScene, 'startClosing', function() log('closing time') end)

    local update = pd.update
    pd.update = function()
        frame = frame + 1
        pilot(scene())
        update()
    end
end

-- ---- the cook ----------------------------------------------------------------------------

-- It plays the pizza as a wheel, a quarter turn at a time: toppings go on the
-- left slice, the fire cooks the top one once it's a whole order, the right
-- one is served, the bottom one is thrown away only if no order can use it.
-- A topping the left slice can't use is not thrown away if the slice coming
-- round next can: the pizza turns instead, half-dressed slices riding round
-- to pick up what they lack.

-- A quarter turn of the crank, degrees a frame: it speeds up and settles.
local TURN = {8, 16, 22, 20, 14, 10}
SHOT.act = SHOT.act or 4      -- frames between moves
SHOT.settle = SHOT.settle or 2 -- frames after a turn before the next move

local wait, turning, fire = 0, nil, false

local function bits(slice) return slice and slice.ingredients.binary or 0 end
local function orders(s)
    local out = {}
    for _, o in ipairs(s:getActiveOrders()) do
        if not o.isExpired then out[#out + 1] = o end
    end
    table.sort(out, function(a, b) return a.expirationTimer.timeLeft < b.expirationTimer.timeLeft end)
    return out
end
-- Is there an order of exactly these toppings?
local function whole(s, b)
    if b == 0 then return false end
    for _, o in ipairs(orders(s)) do if o.ingredients.binary == b then return true end end
    return false
end
-- Could a slice with these toppings still become an order?
local function wanted(s, b)
    for _, o in ipairs(orders(s)) do if o.ingredients.binary & b == b then return true end end
    return false
end
local function servable(s, slice)
    return slice and slice.isCooked and not slice.isCharred and whole(s, bits(slice))
end
-- Can topping t go on a slice with toppings b, for some order?
local function fits(s, b, t) return b & t == 0 and wanted(s, b | t) end

local NAMES = {}
local function name(t) return Ingredient.names[Ingredient.ingredientIndexes[t]] or '?' end

local function press(key, what, ...)
    __button(key, 'Down')
    if key ~= 'up' then __button(key, 'Up') end
    log(what, ...)
end

function pilot(s)
    if not s or not s.slices or s.isGameOver then return end
    if turning then
        __cranked(TURN[turning])
        turning = turning + 1
        if turning > #TURN then turning, wait = nil, SHOT.settle end
        return
    end
    local up = s:getSliceFacing(Orientation.UP)
    local raw = up and not up.isCooked and whole(s, bits(up))
    if fire and not raw then
        fire = false
        Capture.held.up = false
        __button('up', 'Up')
        log('fire off')
    end
    if wait > 0 then wait = wait - 1; return end
    if s.turnAnimator then return end

    local left, right, down = s:getSliceFacing(Orientation.LEFT), s:getSliceFacing(Orientation.RIGHT), s:getSliceFacing(Orientation.DOWN)
    if servable(s, right) then
        press('right', 'serve %d toppings', #right.ingredients.list)
        wait = SHOT.act
        return
    end
    if down and bits(down) ~= 0 and (down.isCooked or not wanted(s, bits(down))) and not servable(s, down) then
        press('down', 'trash')
        wait = SHOT.act
        return
    end
    if raw and not fire then
        fire = true
        Capture.held.up = true
        press('up', 'fire on')
        return
    end

    -- the left slice, from the dish
    local front = s.incomingIngredients[#s.incomingIngredients]
    local t = front and front:isVisible() and front.ingredient.binary
    local leftDone = not left or left.isCooked or whole(s, bits(left))
    if t and left and not leftDone then
        if fits(s, bits(left), t) then
            press('left', 'add %s', name(t))
            wait = SHOT.act
            return
        end
        -- of no use here: wanted by the slice coming round next, or by none
        local next = down
        local nextUses = next and not next.isCooked and fits(s, bits(next), t)
        if not nextUses then
            press('b', 'throw away %s', name(t))
            wait = SHOT.act
            return
        end
    end
    -- turn, unless the top slice is still cooking
    if not raw and not fire and (bits(left) ~= 0 or bits(up) ~= 0 or bits(right) ~= 0 or bits(down) ~= 0 or t) then
        turning = 1
        log('turn')
    end
end

-- What SHOT_LOG says, for --eval.
function shotLog() return table.concat(SHOT_LOG, '\n') end
