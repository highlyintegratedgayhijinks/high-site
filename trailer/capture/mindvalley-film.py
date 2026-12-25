# Record the Mind Valley window while cycling variants. Usage: film.py OUT.mov
import sys, time, subprocess, json
js = 'ObjC.import("CoreGraphics"); const a = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1|16, 0))); const w=a.filter(x => x.kCGWindowOwnerName==="MindValley2" && x.kCGWindowLayer===0)[0]; JSON.stringify(w.kCGWindowBounds)'
subprocess.run(['open', '-a', '/Applications/MindValley2.app']); time.sleep(0.6)
b = json.loads(subprocess.check_output(['osascript', '-l', 'JavaScript', '-e', js]))
X, Y, W, H = b['X'], b['Y'], b['Width'], b['Height']
OUT = sys.argv[1]
import ctypes
CG = ctypes.cdll.LoadLibrary('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics')
CF = ctypes.cdll.LoadLibrary('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation')
vp = ctypes.c_void_p
class P(ctypes.Structure): _fields_ = [('x', ctypes.c_double), ('y', ctypes.c_double)]
CG.CGEventCreateMouseEvent.restype = vp; CG.CGEventCreateMouseEvent.argtypes = [vp, ctypes.c_uint32, P, ctypes.c_uint32]
CG.CGEventPost.argtypes = [ctypes.c_uint32, vp]; CF.CFRelease.argtypes = [vp]
def mouse(t, x, y):
    e = CG.CGEventCreateMouseEvent(None, t, P(X + x, Y + y), 0); CG.CGEventPost(0, e); CF.CFRelease(e)
def click(x, y):
    mouse(5, x, y); time.sleep(0.08); mouse(1, x, y); time.sleep(0.1); mouse(2, x, y)
import math
cur = [W + 40, 330]
def glide(x, y, secs=0.35):
    x0, y0 = cur; n = max(2, int(secs * 60))
    for k in range(1, n + 1):
        f = k / n; e = 0.5 - 0.5 * math.cos(math.pi * f)
        mouse(5, x0 + (x - x0) * e, y0 + (y - y0) * e); time.sleep(secs / n)
    cur[:] = [x, y]
def press():
    x, y = cur; mouse(1, x, y); time.sleep(0.09); mouse(2, x, y)
mouse(5, *cur)
rec = subprocess.Popen(['screencapture', '-x', '-C', '-v', '-V', '5', '-R', f'{X},{Y},{W},{H}', OUT])
t0 = time.time()
def at(t): time.sleep(max(0, t0 + t - time.time()))
at(0.3); glide(150, 495, 0.45)
for k in range(7):
    at(0.95 + 0.45 * k); press(); glide(150 + (3 if k % 2 == 0 else -3), 494, 0.12)
at(4.4); glide(W + 40, 420, 0.4)
rec.wait()
print(json.dumps(b))
