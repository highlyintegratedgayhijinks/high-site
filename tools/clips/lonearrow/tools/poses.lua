-- Draws a list of poses (POSES, and CELL, their cells' size, set before
-- this) with the game's own Render, one to a cell: bows (nocked or not,
-- drawn, twanging, at any size z), arrows in flight (any size) and birds, at
-- fractional positions as the game has them. As tools/itch-sprites.lua:
-- "ink" on white, "halo" on black.
(function(pass)
    local gfx = playdate.graphics
    gfx.clear(pass == "ink" and gfx.kColorWhite or gfx.kColorBlack)
    local cols = 400 // CELL
    for n, p in ipairs(POSES) do
        local cx = ((n - 1) % cols) * CELL + CELL // 2 + p.fx
        local cy = ((n - 1) // cols) * CELL + CELL // 2 + p.fy
        local z = p.z or 1
        if p.t == "bow" then
            local kx, ky = Render.bow({x = cx, y = cy, kind = p.kind}, 0, p.deg, p.draw, p.twang, z)
            if p.nocked then
                -- as tools/itch-sprites.lua's nocked()
                local c, s = math.cos(math.rad(p.deg)), math.sin(math.rad(p.deg))
                Render.arrow(kx + c * Physics.ARROW_LEN * z, ky + s * Physics.ARROW_LEN * z, p.deg, z)
            end
        elseif p.t == "arrow" then
            Render.arrow(cx, cy, p.deg, z)
        elseif p.t == "bird" then
            Render.bird(cx, cy, p.flap)
        end
    end
    return "ok"
end)
