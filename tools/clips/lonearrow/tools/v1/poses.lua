-- Draws a list of poses (POSES, set before this) with the game's own Render,
-- one to a 50 x 50 cell, eight to a row: bows (nocked or not, drawn, twanging),
-- arrows in flight and birds, at fractional positions as the game has them.
-- As tools/itch-sprites.lua: "ink" on white, "halo" on black.
(function(pass)
    local gfx = playdate.graphics
    gfx.clear(pass == "ink" and gfx.kColorWhite or gfx.kColorBlack)
    for n, p in ipairs(POSES) do
        local cx, cy = ((n - 1) % 8) * 50 + 25 + p.fx, ((n - 1) // 8) * 50 + 25 + p.fy
        if p.t == "bow" then
            local kx, ky = Render.bow({x = cx, y = cy, kind = p.kind}, 0, p.deg, p.draw, p.twang, 1)
            if p.nocked then
                local c, s = math.cos(math.rad(p.deg)), math.sin(math.rad(p.deg))
                Render.arrow(kx + c * Physics.ARROW_LEN, ky + s * Physics.ARROW_LEN, p.deg)
            end
        elseif p.t == "arrow" then
            -- its tip at (fx, fy) from the middle: ahead of it, so the shaft fits
            Render.arrow(cx, cy, p.deg)
        elseif p.t == "bird" then
            Render.bird(cx, cy, p.flap)
        end
    end
    return "ok"
end)
