
-- ---- Appended for the hijinks.uno hover clip (tools/layers.mjs) ----
-- The card's still: the cover's art at 500 x 220 with no badge, the machine
-- at row 100, the backdrop keeping clear of where the wordmark goes, but no
-- wordmark, no pieces and no eyes (the clip draws the eyes itself).
Clip = {}
local MASKS2 <const> = {
    art = function()
        local img = Title.parts.backdrop(W, H, logoX(), logoY(), nil, {}, function(x, y, m)
            return (x + 0.5 - CX) ^ 2 + (y + 0.5 - CY) ^ 2 < (Machine.RACE + m) ^ 2
        end)
        img:draw(0, 0)
        Machine.draw(CX, CY, PORTHOLES)
    end,
    face = function() gfx.setColor(WHITE); gfx.fillCircleAtPoint(CX, CY, Machine.FACE - 0.4) end,
    disc = function() gfx.setColor(WHITE); gfx.fillCircleAtPoint(CX, CY, Machine.RING - 0.4) end,
}
function Clip.draw(top, what, left)
    local img = gfx.image.new(W, H, BLACK)
    gfx.pushContext(img)
    MASKS2[what]()
    gfx.popContext()
    img:draw(-(left or 0), -top)
end
function Clip.eyes()
    local out = {}
    for _, p in ipairs(PORTHOLES) do out[#out + 1] = string.format('[%d,%d,%d,%d,%d,%d]', p[1], p[2], p[3], p[4], p[5], p[6]) end
    return '{"cx":' .. CX .. ',"cy":' .. CY .. ',"portholes":[' .. table.concat(out, ',') .. ']}'
end
