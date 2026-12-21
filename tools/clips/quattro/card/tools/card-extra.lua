
-- ---- Appended for the hijinks.uno wordmark card loop (logo-card/tools/card.mjs) ----
-- The launcher card's 5 s loop (source/title.lua, Title.card), its Q's pupil
-- and O's blink only: the pupil simulated exactly as Title.card does it
-- (constants copied from title.lua, swing() from title.lua:478-481), and the
-- wordmark's mask drawn as the cover draws it.
CardLoop = {}
local C_FPS, C_LOOP = 20, 5                                        -- title.lua:38
local C_ROCKS = {{at = 0.1, deg = -35}, {at = 2.8, deg = 30}}      -- title.lua:39
local C_ROCK_S = 0.5                                               -- title.lua:40
local C_O_BLINK = 2.1                                              -- title.lua:41
local C_DAMP, C_STEP = 5, 0.011                                    -- title.lua:16, 18
local function cswing(eye, len, damp, fx, fy, h)                   -- title.lua:478-481
    eye.w = eye.w + ((-math.sin(eye.th) * fx + math.cos(eye.th) * fy) / len - damp * eye.w) * h
    eye.th = eye.th + eye.w * h
end

-- Every frame's pupil top-left (as drawLogo works it out, title.lua:215-217)
-- and the O's lid, as JSON; and what the JS needs to draw them.
function CardLoop.frames()
    local q = {th = math.pi / 2, w = 0}                            -- title.lua:522
    local n = math.ceil(1 / C_FPS / C_STEP)                        -- title.lua:524
    local h = 1 / C_FPS / n
    local x, y = logoX(), logoY()
    local half = Logo.pupil.size / 2
    local out, i = {}, 0
    for frame = 0, C_FPS * C_LOOP - 1 do
        for _ = i + 1, frame * n do                                -- title.lua:526-536
            i = i + 1
            local a = 0
            for _, r in ipairs(C_ROCKS) do
                local u = (i * h - r.at) / C_ROCK_S
                if u > 0 and u < 1 then a = a + math.rad(r.deg) * math.sin(math.pi * u) end
            end
            cswing(q, Logo.q.reach, C_DAMP, Eyes.G * math.sin(a), Eyes.G * math.cos(a), h)
        end
        local t = frame / C_FPS
        local px = math.floor(x + Logo.q.x + Logo.q.reach * math.cos(q.th) - half + 0.5)
        local py = math.floor(y + Logo.q.y + Logo.q.reach * math.sin(q.th) - half + 0.5)
        local lid = View.blinking((t - C_O_BLINK) * 1000)          -- title.lua:547
        out[#out + 1] = string.format('{"th":%.6f,"px":%d,"py":%d,"lid":"%s"}', q.th, px, py, lid or 'open')
    end
    local rows = {}
    for _, r in ipairs(Logo.pupil.rows) do rows[#rows + 1] = '"' .. r .. '"' end
    return string.format('{"logoX":%d,"logoY":%d,"pupil":[%s],"frames":[%s]}', x, y, table.concat(rows, ','), table.concat(out, ','))
end

-- Masks, white on black: 'base' the letters alone (no pupil, no lid);
-- 'open'/'half'/'shut' the whole wordmark with the pupil at rest and that
-- lid; 'full:<th>:<lid>' the whole wordmark with the pupil toward th, to check.
function CardLoop.draw(top, what, left)
    local img = gfx.image.new(W, H, BLACK)
    gfx.pushContext(img)
    if what == 'base' then
        Pixels.sprite(Logo.w, Logo.h, {{WHITE, Logo.rows, 0, 0}}):draw(logoX(), logoY())
    elseif what:sub(1, 5) == 'full:' then
        local th, lid = what:match('^full:([^:]+):(%a+)$')
        Title.parts.drawLogo(logoX(), logoY(), tonumber(th), lid ~= 'open' and lid or nil)
    else
        Title.parts.drawLogo(logoX(), logoY(), LOOK, what ~= 'open' and what or nil)
    end
    gfx.popContext()
    img:draw(-(left or 0), -top)
end
