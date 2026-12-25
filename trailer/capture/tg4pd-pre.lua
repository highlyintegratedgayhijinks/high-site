-- TG4PD for the HIGH trailer: the C side (the `tg` module: MTProto, the
-- network, downloads) faked in Lua, serving a made-up account. Nothing here
-- talks to Telegram or to anything else: every chat, name and message is
-- invented. Plus the few Playdate calls pdpreview's shim lacks.
--
-- Run before main.lua by pdpreview (--pre). The scripted beats (the reply's
-- tick, Ada typing, her answer) are timed in frames from the first one.

local gfx = playdate.graphics

-- ---- what the shim lacks -------------------------------------------------

-- A fixed moment: Tuesday 22 Dec 2026, 16:42 (seconds since 2000, the
-- Playdate's epoch), so every "16:39" and "Today" reads the same each run.
local NOW2000 = 851272920
playdate.getSecondsSinceEpoch = function() return NOW2000, 0 end
playdate.shouldDisplay24HourTime = function() return true end
-- Seconds since 2000 as a date (UTC as the zone).
playdate.timeFromEpoch = function(sec, ms)
    local days, rem = sec // 86400, sec % 86400
    local z = days + 10957 + 719468 -- days from 0000-03-01
    local era = z // 146097
    local doe = z - era * 146097
    local yoe = (doe - doe // 1460 + doe // 36524 - doe // 146096) // 365
    local doy = doe - (365 * yoe + yoe // 4 - yoe // 100)
    local mp = (5 * doy + 2) // 153
    local day = doy - (153 * mp + 2) // 5 + 1
    local month = mp < 10 and mp + 3 or mp - 9
    local year = yoe + era * 400 + (month <= 2 and 1 or 0)
    local wd = (days + 5) % 7 + 1 -- 1 Jan 2000 was a Saturday; 1 = Monday
    return {year = year, month = month, day = day, weekday = wd, hour = rem // 3600,
            minute = (rem % 3600) // 60, second = rem % 60, millisecond = ms or 0}
end
playdate.display.setInverted = function() end
-- The system keyboard is never shown here (replies come from the panel).
playdate.keyboard = {isVisible = function() return false end, hide = function() end,
                     show = function() end, left = function() return 400 end, text = ''}

gfx.drawCircleInRect = function(x, y, w, h)
    gfx.drawCircleAtPoint(x + w / 2 - 0.5, y + h / 2 - 0.5, w / 2 - 0.5)
end
gfx.fillCircleInRect = function(x, y, w, h)
    gfx.fillCircleAtPoint(x + w / 2 - 0.5, y + h / 2 - 0.5, w / 2)
end
local clip
local setClip, clearClip = gfx.setClipRect, gfx.clearClipRect
gfx.setClipRect = function(x, y, w, h) clip = {x, y, w, h}; setClip(x, y, w, h) end
gfx.clearClipRect = function() clip = nil; clearClip() end
gfx.getClipRect = function()
    if clip then return table.unpack(clip) end
    return 0, 0, 400, 240
end
-- Fill-black draws a font's glyphs as copy does (they are black already).
gfx.kDrawModeFillBlack = 4
local setMode = gfx.setImageDrawMode
gfx.setImageDrawMode = function(m) setMode(m == 4 and 0 or m) end

-- A font draws its own text.
do
    local font = gfx.font.new('fonts/pixeloperator8')
    local Font = getmetatable(font).__index
    Font.drawText = function(self, s, x, y)
        __pd_setFont(self.id)
        __pd_drawText(tostring(s), x, y, 0)
    end
end

-- ---- a made-up account ---------------------------------------------------

local NOW = NOW2000 + 946684800 -- unix
local function ago(min) return NOW - min * 60 end
local RS, US, GS = '\30', '\31', '\29'

local function rec(t)
    local keys, parts = {}, {}
    for k in pairs(t) do keys[#keys + 1] = k end
    table.sort(keys)
    for _, k in ipairs(keys) do parts[#parts + 1] = k .. '=' .. tostring(t[k]) end
    return table.concat(parts, US)
end
local function ev(kind, fields, items)
    local f = {type = kind}
    for k, v in pairs(fields or {}) do f[k] = v end
    local recs = {rec(f)}
    for _, it in ipairs(items or {}) do recs[#recs + 1] = rec(it) end
    return table.concat(recs, RS)
end

local DIALOGS = {
    {peer = 2, kind = 'user', title = 'Ada', unread = 0, top = 40, key = 'u2', readout = 40,
     preview = 'That crank game is SO good', date = ago(1)},
    {peer = 3, kind = 'user', title = 'Marco', unread = 1, top = 30, key = 'u3', preview = '▶ 0:14', date = ago(2)},
    {peer = 1, kind = 'chat', title = 'Lake Day Crew', unread = 3, top = 120, key = 'g1', preview = 'Bea: Bring the kite!',
     date = ago(3)},
    {peer = 4, kind = 'chat', title = 'Book club', unread = 0, top = 70, key = 'g4', preview = 'Lena: Piranesi it is!',
     date = ago(84)},
    {peer = 5, kind = 'user', title = 'Saved Messages', unread = 0, top = 5, key = 'u5', self = 1,
     preview = 'oats, figs, batteries', date = ago(190)},
    {peer = 6, kind = 'user', title = 'Grandma Rosa', unread = 0, top = 80, key = 'u6', readout = 80,
     preview = 'Call me on Sunday ❤', date = ago(320)},
    {peer = 7, kind = 'user', title = 'Weather Bot', unread = 0, top = 90, key = 'u7', bot = 1,
     preview = 'Sunny, 19°', date = ago(600)},
    {peer = 8, kind = 'chat', title = 'Pixel Pals', unread = 0, top = 60, key = 'g8', preview = 'Jun: new sprite!',
     date = ago(1440)},
}

local function m(t) return t end
local REACT = GS
-- Lake Day Crew, newest first.
local HISTORY = {
    [1] = {
        m{peer = 1, id = 120, out = 0, kind = 'text', sender = 'Bea', text = 'Bring the kite!', date = ago(3)},
        m{peer = 1, id = 119, out = 0, kind = 'text', sender = 'Ada', text = 'Where are you? We got the good table 🎉',
          date = ago(4)},
        m{peer = 1, id = 118, out = 0, kind = 'photo', sender = 'Ada', photo = 50, pw = 640, ph = 427,
          text = 'The view from the pier', date = ago(5), react = '❤:4:1' .. REACT .. '😍:2:0'},
        m{peer = 1, id = 117, out = 0, kind = 'text', sender = 'Theo', text = 'Snacks are on me 🍉', date = ago(8),
          react = '👍:3:0'},
        m{peer = 1, id = 116, out = 1, kind = 'text', text = 'I can bring the speaker', date = ago(11)},
        m{peer = 1, id = 115, out = 0, kind = 'text', sender = 'Bea', text = 'Lake at 5? The sun sets at 6:20',
          date = ago(12)},
        m{peer = 1, id = 114, out = 0, kind = 'text', sender = 'Theo', text = 'Who is free this afternoon?',
          date = ago(14)},
        m{peer = 1, id = 113, out = 1, kind = 'text', text = 'Finished the puzzle game. Ten out of ten', date = ago(70)},
        m{peer = 1, id = 112, out = 0, kind = 'text', sender = 'Ada', text = 'Morning, crew! ☀', date = ago(260)},
    },
    -- Ada: open when the clip starts, behind the list.
    [2] = {
        m{peer = 2, id = 40, out = 0, kind = 'text', text = 'That crank game is SO good', date = ago(1)},
        m{peer = 2, id = 39, out = 1, kind = 'text', text = 'Told you! Turn it slowly on the last level', date = ago(2)},
        m{peer = 2, id = 38, out = 0, kind = 'text', text = 'Level 12 done 🎉', date = ago(3), react = '👍:1:1'},
        m{peer = 2, id = 37, out = 1, kind = 'text', text = 'Did you try the one I sent you?', date = ago(40)},
        m{peer = 2, id = 36, out = 0, kind = 'text', text = 'Coffee tomorrow?', date = ago(300)},
    },
}

-- Ada's photo: the lake at sunset, drawn once, at the size the bubble asks.
local photos = {}
local function lakePhoto(w, h)
    local img = gfx.image.new(w, h, gfx.kColorWhite)
    gfx.pushContext(img)
    local horizon = math.floor(h * 0.58)
    -- the sun, half set
    gfx.setColor(gfx.kColorBlack)
    gfx.setDitherPattern(0.25, gfx.image.kDitherTypeBayer4x4)
    gfx.fillRect(0, 0, w, horizon)
    gfx.setColor(gfx.kColorWhite)
    gfx.fillCircleAtPoint(w * 0.68, horizon - 30, 11)
    -- far hills, then near ones
    gfx.setColor(gfx.kColorBlack)
    gfx.setDitherPattern(0.5, gfx.image.kDitherTypeBayer4x4)
    gfx.fillPolygon(0, horizon, 0, horizon - 16, w * 0.18, horizon - 28, w * 0.36, horizon - 14, w * 0.5, horizon - 22,
                    w * 0.62, horizon - 10, w, horizon - 20, w, horizon)
    gfx.setColor(gfx.kColorBlack)
    gfx.fillPolygon(0, horizon, 0, horizon - 6, w * 0.12, horizon - 12, w * 0.28, horizon - 4, w * 0.42, horizon,
                    w, horizon)
    -- the water: the sky again, in stripes, the sun's path down it
    for y = horizon + 1, h - 1, 3 do
        gfx.setColor(gfx.kColorBlack)
        gfx.setDitherPattern(0.35 + 0.4 * (y - horizon) / (h - horizon), gfx.image.kDitherTypeBayer4x4)
        gfx.fillRect(0, y, w, 2)
        gfx.setColor(gfx.kColorWhite)
        local half = math.max(2, 14 - (y - horizon) // 3)
        gfx.fillRect(math.floor(w * 0.68 - half), y, 2 * half, 1)
    end
    -- the pier
    gfx.setColor(gfx.kColorBlack)
    gfx.fillRect(8, h - 30, math.floor(w * 0.4), 3)
    for x = 12, math.floor(w * 0.4), 14 do gfx.fillRect(x, h - 27, 2, 12) end
    gfx.setColor(gfx.kColorBlack) -- no dither left behind
    gfx.popContext()
    return img
end

-- ---- the fake `tg` ---------------------------------------------------------

local queue, later, frame = {}, {}, 0
local function push(s) queue[#queue + 1] = s end
local function after(frames, s) later[#later + 1] = {at = frame + frames, s = s} end

local localId, sentId = 900, 121

local function noop() end
tg = {
    update = function()
        frame = frame + 1
        if frame == 1 then
            -- the photo, drawn now: not in the middle of the app's drawing
            photos[50] = lakePhoto(Layout.PIC_W, math.floor(Layout.PIC_W * 427 / 640 + 0.5))
            push(ev('ready'))
        end
        for i = #later, 1, -1 do
            if later[i].at <= frame then
                push(later[i].s)
                table.remove(later, i)
            end
        end
    end,
    pollRaw = function() return table.remove(queue, 1) end,
    state = function() return 'ready', 'online', 100 end,
    qr = function() return 0, '' end,
    voiceState = function() return 'idle', 0, 0, 0, 0, 1000 end,
    songState = function() return 'idle', 0, 0, 0, 0, 0 end,
    log = function() return '' end,
    lastRun = function() return '' end,
    fileText = function() return nil end,
    stickerImage = function() return nil end,
    stickerFrames = function() return nil end,
    stickerFrame = function() return nil end,
    photoImage = function(h)
        return photos[h] -- the lake; avatars: their initials
    end,
    dialogs = function(after_peer, top, date, folder)
        folder = folder or 0
        if after_peer then -- the page after the last: nothing more
            push(ev('dialogs', {folder = folder}, {}))
        elseif folder == 0 then
            local items = {}
            for i, d in ipairs(DIALOGS) do
                local t = {type = 'item'}
                for k, v in pairs(d) do t[k] = v end
                items[i] = t
            end
            push(ev('dialogs', {folder = 0}, items))
        else
            push(ev('dialogs', {folder = folder}, {}))
        end
    end,
    history = function(peer, older)
        if older then return after(1, ev('history', {peer = peer}, {})) end
        local items = {}
        for i, x in ipairs(HISTORY[peer] or {}) do
            local t = {type = 'item'}
            for k, v in pairs(x) do t[k] = v end
            items[i] = t
        end
        after(2, ev('history', {peer = peer}, items)) -- a moment's load
    end,
    sendText = function(peer, text, top)
        localId = localId + 1
        local id, l = sentId, localId
        sentId = sentId + 1
        after(8, ev('sent', {['local'] = l, id = id}))
        after(18, ev('read', {peer = peer, id = id}))
        after(22, ev('typing', {peer = peer, what = 'text', sender = 'Ada'}))
        after(43, ev('typing', {peer = peer, what = 'stop', sender = 'Ada'}))
        after(44, ev('message', {peer = peer, id = sentId, out = 0, kind = 'text', sender = 'Ada',
                                 text = 'Yay! Saved you a seat 🎉', date = NOW}))
        sentId = sentId + 1
        return l
    end,
}
for _, n in ipairs({'loginQr', 'setCode', 'setPassword', 'setPhone', 'react', 'markRead', 'recordStart',
                    'recordStop', 'play', 'stopPlay', 'resume', 'logout', 'seek', 'setSpeed', 'photo', 'folders',
                    'peerDialogs', 'discussion', 'replies', 'toggleTodo', 'photoDrop', 'stopSticker', 'stickerSets',
                    'stickers', 'sendSticker', 'messages', 'chatInfo', 'members', 'readBy', 'reactors', 'sponsored',
                    'viewSponsored', 'readContents', 'readThread', 'viewPosts', 'typing', 'playFile', 'stopSong',
                    'topics', 'vote', 'pressButton', 'editText', 'deleteMessages', 'forward', 'pin', 'search',
                    'setMuted', 'setArchived', 'saveDraft', 'sendScheduled', 'setPinnedChat', 'resolve', 'join'}) do
    tg[n] = noop
end
