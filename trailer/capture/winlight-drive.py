# WinLight's window, driven through Accessibility alone (no Apple Events, so
# no Automation prompts): `fit PID X Y W H` moves and sizes its window;
# `draw X Y W H STILL.gray GW GH` finds the hero's two white headline lines in
# a still of the window and highlights them.
import ctypes, ctypes.util, sys, time
CG = ctypes.cdll.LoadLibrary('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics')
AS = ctypes.cdll.LoadLibrary('/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices')
CF = ctypes.cdll.LoadLibrary('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation')
vp = ctypes.c_void_p
class P(ctypes.Structure): _fields_ = [('x', ctypes.c_double), ('y', ctypes.c_double)]
class S(ctypes.Structure): _fields_ = [('w', ctypes.c_double), ('h', ctypes.c_double)]
CF.CFStringCreateWithCString.restype = vp; CF.CFStringCreateWithCString.argtypes = [vp, ctypes.c_char_p, ctypes.c_uint32]
CF.CFArrayGetCount.restype = ctypes.c_long; CF.CFArrayGetCount.argtypes = [vp]
CF.CFArrayGetValueAtIndex.restype = vp; CF.CFArrayGetValueAtIndex.argtypes = [vp, ctypes.c_long]
AS.AXUIElementCreateApplication.restype = vp; AS.AXUIElementCreateApplication.argtypes = [ctypes.c_int]
AS.AXUIElementCopyAttributeValue.argtypes = [vp, vp, ctypes.POINTER(vp)]
AS.AXUIElementSetAttributeValue.argtypes = [vp, vp, vp]
AS.AXValueCreate.restype = vp; AS.AXValueCreate.argtypes = [ctypes.c_uint32, vp]
cfs = lambda s: CF.CFStringCreateWithCString(None, s.encode(), 0x08000100)

def fit(pid, x, y, w, h):
    app = AS.AXUIElementCreateApplication(pid)
    wins = vp()
    for _ in range(40):
        if AS.AXUIElementCopyAttributeValue(app, cfs('AXWindows'), ctypes.byref(wins)) == 0 and wins.value and CF.CFArrayGetCount(wins): break
        time.sleep(0.25)
    else: sys.exit('winlight: no window to fit')
    # the main (standard) window; WinLight also has a floating toolbar
    CF.CFEqual.argtypes = [vp, vp]
    win = None
    for i in range(CF.CFArrayGetCount(wins)):
        w, sub = CF.CFArrayGetValueAtIndex(wins, i), vp()
        if AS.AXUIElementCopyAttributeValue(w, cfs('AXSubrole'), ctypes.byref(sub)) == 0 and CF.CFEqual(sub, cfs('AXStandardWindow')): win = w; break
    if win is None: sys.exit('winlight: no standard window to fit')
    p, s = P(x, y), S(w, h)
    e1 = AS.AXUIElementSetAttributeValue(win, cfs('AXPosition'), AS.AXValueCreate(1, ctypes.byref(p)))
    e2 = AS.AXUIElementSetAttributeValue(win, cfs('AXSize'), AS.AXValueCreate(2, ctypes.byref(s)))
    if e1 or e2: print('winlight: could not fit the window (AX errors %d, %d)' % (e1, e2), file=sys.stderr)

CG.CGEventCreateMouseEvent.restype = vp; CG.CGEventCreateMouseEvent.argtypes = [vp, ctypes.c_uint32, P, ctypes.c_uint32]
CG.CGEventCreateKeyboardEvent.restype = vp; CG.CGEventCreateKeyboardEvent.argtypes = [vp, ctypes.c_uint16, ctypes.c_bool]
CG.CGEventPost.argtypes = [ctypes.c_uint32, vp]; CF.CFRelease.argtypes = [vp]
DOWN, UP, DRAG, MOVE = 1, 2, 6, 5
def post(e): CG.CGEventPost(0, e); CF.CFRelease(e)
def mouse(t, x, y): post(CG.CGEventCreateMouseEvent(None, t, P(x, y), 0))
def key(code):
    for d in (True, False): post(CG.CGEventCreateKeyboardEvent(None, code, d))
    time.sleep(0.12)
ease = lambda u: 4*u*u*u if u < .5 else 1 - (-2*u + 2)**3 / 2

def lines(path, gw, gh):
    # rows of the still where the bright (headline) pixels are; the two
    # biggest bands are the two headline lines. Returns them in still pixels.
    g = open(path, 'rb').read()
    rows = []
    for y in range(gh):
        r = g[y * gw:(y + 1) * gw]
        xs = [x for x in range(int(gw * 0.6)) if r[x] > 225]
        rows.append(xs)
    bands, cur = [], None
    for y, xs in enumerate(rows):
        if len(xs) > 6:
            if cur is None: cur = [y, y, 0, gw, 0]
            cur[1] = y; cur[2] += len(xs); cur[3] = min(cur[3], xs[0]); cur[4] = max(cur[4], xs[-1])
        elif cur is not None:
            bands.append(cur); cur = None
    if cur: bands.append(cur)
    bands = sorted(bands, key=lambda b: -b[2])[:2]
    return sorted(bands)

def draw(X, Y, W, H, path, gw, gh):
    b = lines(path, gw, gh)
    if len(b) < 2: sys.exit('winlight: no headline found in the still')
    k = W / gw   # still pixels to points
    L = [dict(y=Y + (a[0] + a[1]) / 2 * k, x0=X + a[3] * k, x1=X + a[4] * k) for a in b]
    print('winlight: headline lines at', [(round(l['x0']), round(l['y']), round(l['x1'])) for l in L])
    cur = [X + W * 0.55, Y + H * 0.9]
    def glide(x1, y1, s, t=MOVE):
        x0, y0 = cur; n = max(1, int(s * 120))
        for i in range(1, n + 1):
            e = ease(i / n); cur[:] = [x0 + (x1 - x0) * e, y0 + (y1 - y0) * e]; mouse(t, *cur); time.sleep(s / n)
    def stroke(pts, s):
        glide(*pts[0], 0.22); mouse(DOWN, *cur); time.sleep(0.03)
        for p in pts[1:]: glide(*p, s / (len(pts) - 1), DRAG)
        mouse(UP, *cur); time.sleep(0.08)
    a, c = L
    mouse(MOVE, *cur)
    for _ in range(6): key(30)                                                   # ]: a brush as tall as the words
    key(18)                                                                      # 1: the first colour
    time.sleep(0.6)
    # quick, for a trailer: yellow, a crossing stroke in the next colour (it
    # replaces, no mud), then cyan, all in about 2.5 s
    stroke([(a['x0'] - 6, a['y']), (a['x1'] + 6, a['y'])], 0.55)                # line one
    key(19)                                                                      # 2: the next colour
    mx = a['x0'] + (a['x1'] - a['x0']) * 0.62
    stroke([(mx - 20, a['y'] - 40), (mx + 20, c['y'] + 40)], 0.3)                # crosses both
    key(20)                                                                      # 3
    stroke([(c['x0'] - 6, c['y']), (c['x1'] + 6, c['y'])], 0.55)                # line two
    glide(X + W * 0.75, Y + H * 0.75, 0.5)
    time.sleep(1.2)

if sys.argv[1] == 'fit': fit(int(sys.argv[2]), *map(float, sys.argv[3:7]))
elif sys.argv[1] == 'draw': draw(*map(float, sys.argv[2:6]), sys.argv[6], int(sys.argv[7]), int(sys.argv[8]))
