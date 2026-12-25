-- Hidden Maze for the HIGH trailer: the game's own main.lua, maze generator
-- and physics, run headless by pdpreview with this file before main.lua
-- (--pre). Nothing of the game is stood in for; this only pins what a Random
-- game takes from the clock and from math.random, and adds a planner.
--
--  * Random's seed is the clock (seconds * 1000 + ms): the clock here reads
--    SHOT.seed seconds and 0 ms, so the maze is always the same one.
--  * Random's scene is math.random(#Scenes): the first such call answers
--    SHOT.scene.
--  * planMaze() (for --eval, after a frame) finds a way out for that maze
--    with the game's own physics (HiddenMaze.start / HiddenMaze.step, the
--    hooks main.lua keeps for tests/): a beam search over the crank's speed,
--    which changes a little at a time as a hand on a crank does, scored by
--    how far the marble still is from the slot along the maze. It returns
--    one crank change a frame, which the capture script then plays into the
--    game through pdpreview's --keys, from the title's Ⓐ on.
--
-- SHOT (seed, scene, ...) is set before this file runs.

SHOT = SHOT or {}
SHOT.seed = SHOT.seed or 1
SHOT.scene = SHOT.scene or 1
SHOT.chunk = SHOT.chunk or 3       -- frames a crank speed is held, in the plan
SHOT.width = SHOT.width or 260     -- the beam
SHOT.vmax = SHOT.vmax or 16        -- crank degrees a frame, at most
SHOT.accel = SHOT.accel or 2       -- crank degrees a frame, gained or lost a frame
SHOT.limit = SHOT.limit or 900     -- frames before the planner gives up

rawset(playdate, 'getSecondsSinceEpoch', function() return SHOT.seed, 0 end)
rawset(playdate, 'getCurrentTimeMilliseconds', function() return 0 end)
do
    local random, picked = math.random, false
    math.random = function(n, ...)
        if not picked and Scenes and n == #Scenes then
            picked = true
            return SHOT.scene
        end
        return random(n, ...)
    end
end

-- ---- the planner -------------------------------------------------------------

-- Every cell's distance, in cells, to the exit's cell along the maze, and
-- the way on from each (toward the exit; out through the slot from the
-- exit's own).
local function distances(m)
    local LANE, WOOD = Maze.LANE, Maze.WOOD
    local pitch = LANE + WOOD
    local function cellOf(x, y)
        local c = math.floor((x + m.GW / 2 - WOOD / 2) / pitch)
        local r = math.floor((y + m.GH / 2 - WOOD / 2) / pitch)
        return math.max(0, math.min(m.cols - 1, c)), math.max(0, math.min(m.rows - 1, r))
    end
    local function center(c, r)
        return -m.GW / 2 + WOOD + c * pitch + LANE / 2, -m.GH / 2 + WOOD + r * pitch + LANE / 2
    end
    local e = m.exit
    local ec, er = cellOf(e.x - e.nx * 4, e.y - e.ny * 4)
    local D, way = {}, {}
    for r = 0, m.rows - 1 do D[r] = {}; way[r] = {} end
    D[er][ec], way[er][ec] = 0, {e.nx, e.ny}
    local queue, head = {{ec, er}}, 1
    while head <= #queue do
        local c, r = queue[head][1], queue[head][2]
        head = head + 1
        for _, n in ipairs(Maze.neighbours(m, c, r)) do
            if not D[n[2]][n[1]] then
                D[n[2]][n[1]] = D[r][c] + 1
                way[n[2]][n[1]] = {c - n[1], r - n[2]}
                queue[#queue + 1] = n
            end
        end
    end
    -- How far a point is from the slot's mouth, in pixels along the maze.
    return function(x, y)
        local c, r = cellOf(x, y)
        local d = D[r][c] or 99
        local cx, cy = center(c, r)
        local w = way[r][c] or {0, 0}
        return d * pitch - ((x - cx) * w[1] + (y - cy) * w[2]) + (d == 0 and pitch / 2 or 0)
    end, m.length
end

function planMaze()
    HiddenMaze.start('Random', 11, 7, SHOT.seed * 1000, SHOT.scene)
    local g = HiddenMaze.game()
    local m, e = g.maze, g.maze.exit
    local far = distances(m)
    local function out(s) return (s.x - e.x) * e.nx + (s.y - e.y) * e.ny > 0 end

    local beam = {{x = g.x, y = g.y, vx = g.vx, vy = g.vy, angle = 0, w = 0, n = 0, turns = nil}}
    local won
    while not won and beam[1].n < SHOT.limit do
        local next, seen = {}, {}
        for _, s in ipairs(beam) do
            for dw = -2, 2 do
                local w = math.max(-SHOT.vmax, math.min(SHOT.vmax, s.w + dw * SHOT.accel))
                g.x, g.y, g.vx, g.vy, g.angle = s.x, s.y, s.vx, s.vy, s.angle
                local turns, ok = {parent = s.turns}, true
                for i = 1, SHOT.chunk do
                    turns[i] = w
                    HiddenMaze.step(w)
                    if out(g) then
                        won = {turns = turns, n = s.n + i, upto = i}
                        break
                    end
                end
                if won then break end
                local t = {x = g.x, y = g.y, vx = g.vx, vy = g.vy, angle = g.angle, w = w, n = s.n + SHOT.chunk,
                           turns = turns}
                t.score = far(g.x, g.y)
                local key = string.format('%d,%d,%d,%d', math.floor(g.x / 3), math.floor(g.y / 3),
                    math.floor((g.angle % 360) / 12), w)
                if not seen[key] or seen[key].score > t.score then
                    if not seen[key] then next[#next + 1] = t end
                    seen[key] = t
                end
            end
            if won then break end
        end
        if won then break end
        -- the kept duplicate is the best of its key
        local kept = {}
        for _, t in ipairs(next) do
            local key = string.format('%d,%d,%d,%d', math.floor(t.x / 3), math.floor(t.y / 3),
                math.floor((t.angle % 360) / 12), t.w)
            if seen[key] == t then kept[#kept + 1] = t end
        end
        table.sort(kept, function(a, b) return a.score < b.score end)
        beam = {}
        for i = 1, math.min(SHOT.width, #kept) do beam[i] = kept[i] end
    end
    if not won then return 'none ' .. string.format('%.1f', beam[1].score) end
    -- The turns, first to last.
    local chunks, c = {}, won.turns
    while c do table.insert(chunks, 1, c); c = c.parent end
    local list = {}
    for k, ch in ipairs(chunks) do
        local upto = (k == #chunks) and won.upto or SHOT.chunk
        for i = 1, upto do list[#list + 1] = ch[i] end
    end
    return string.format('frames=%d length=%d turns=%s', #list, m.length, table.concat(list, ' '))
end

-- Where the game is, for --eval after the replay.
function shotState()
    local g = HiddenMaze.game()
    return string.format('screen=%s frames=%d angle=%.1f', HiddenMaze.screen(), g and g.frames or -1,
        g and g.angle or 0)
end
