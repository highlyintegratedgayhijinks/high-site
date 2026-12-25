#!/bin/sh
# WinLight: the installed app (/Applications/WinLight.app), filmed on screen.
#
# It opens a folder holding one clean image (the WinLight site's hero,
# rendered headless) in WinLight's sequential image-folder mode, then draws
# with the mouse: a yellow stroke over "Highlight anything.", a second yellow
# pass over the same words (no build-up: the non-additive ink), a switch to
# pink (key 2) that replaces the yellow where it crosses, then cyan (key 3)
# under "Zero muddy overlaps.". Nothing is saved (no Enter, no Cmd+Shift+S):
# it clears (C) and quits WinLight if it was not running, and puts its
# preferences back as they were.
#
# Only WinLight's window rectangle is recorded (screencapture -R), then
# placed at its native Retina pixels on a soft gradient, 3840 x 2160.
#
#   sh trailer/capture/winlight.sh
# -> trailer/out/captures/winlight.mp4 and winlight-preview.mp4
#
# Needs, for the app that runs this shell (Orca, Terminal, ...), in System
# Settings > Privacy & Security:
#   - Screen & System Audio Recording (to film the window)
#   - Accessibility (to post the mouse strokes and keys)
# It checks both first and stops if either is missing.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
out="$here/../out/captures"
work=/tmp/high-trailer/wl
mkdir -p "$out" "$work/images"
APP=/Applications/WinLight.app
BID=uno.hijinks.winlight

# --- permissions (preflight only: never prompts, never bypasses)
python3 -I - <<'PY'
import ctypes, sys
AS = ctypes.cdll.LoadLibrary('/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices')
CG = ctypes.cdll.LoadLibrary('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics')
AS.AXIsProcessTrusted.restype = ctypes.c_bool
CG.CGPreflightScreenCaptureAccess.restype = ctypes.c_bool
miss = []
if not CG.CGPreflightScreenCaptureAccess(): miss.append('Screen & System Audio Recording')
if not AS.AXIsProcessTrusted(): miss.append('Accessibility')
if miss:
    print('winlight: missing permission for the app running this shell:', ', '.join(miss), file=sys.stderr)
    print('  System Settings > Privacy & Security > ' + ' and '.join(miss), file=sys.stderr)
    sys.exit(3)
PY

# --- the image to highlight
# (the site's hero, cropped close: the headline is what gets highlighted)
if [ ! -f "$work/images/01-winlight.png" ]; then
  shot https://winlight.hijinks.uno "$work/site.png" --size 1440x900 --wait 1200 >/dev/null
  magick "$work/site.png" -crop 2000x1190+290+150 +repage "$work/images/01-winlight.png"
fi

# --- leave things as found
was_running=0; pgrep -xq WinLight && was_running=1
defaults export $BID "$work/defaults-before.plist" 2>/dev/null || true
ls -1 "$HOME/Documents/WinLight" > "$work/docs-before.txt" 2>/dev/null || true

open -a "$APP" "$work/images"
sleep 2
pid=$(pgrep -x WinLight | head -1)
[ -n "$pid" ] || { echo "winlight: WinLight did not start" >&2; exit 1; }
# as big as the screen allows (1440 x 900 points here), below WinLight's
# floating toolbar, so the words are big
python3 -I "$here/winlight-drive.py" fit "$pid" 0 90 1440 810
sleep 1.2

# --- WinLight's frontmost normal window: id and bounds, in global points
geom=$(osascript -l JavaScript -e '
ObjC.import("CoreGraphics");
const a = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1|16, 0)));
const w = a.filter(x => x.kCGWindowOwnerName === "WinLight" && x.kCGWindowLayer === 0)
           .sort((p, q) => q.kCGWindowBounds.Width * q.kCGWindowBounds.Height - p.kCGWindowBounds.Width * p.kCGWindowBounds.Height)[0];
w ? [w.kCGWindowNumber, w.kCGWindowBounds.X, w.kCGWindowBounds.Y, w.kCGWindowBounds.Width, w.kCGWindowBounds.Height].map(Math.round).join(" ") : ""')
[ -n "$geom" ] || { echo "winlight: no WinLight window found" >&2; exit 1; }
set -- $geom; WID=$1 X=$2 Y=$3 W=$4 H=$5
echo "winlight: window $WID at $X,$Y ${W}x$H"

# --- a still of the window, to find where the headline landed
screencapture -x -R "$X,$Y,$W,$H" "$work/still.png"
GW=720; GH=$(( H * GW / W ))
ffmpeg -loglevel error -y -i "$work/still.png" -vf "scale=$GW:$GH,format=gray" -f rawvideo "$work/still.gray"

# --- film the rectangle while the strokes are drawn
rm -f "$work/raw.mov"
screencapture -x -C -v -V 9 -R "$X,$Y,$W,$H" "$work/raw.mov" &
rec=$!
sleep 0.8
python3 -I "$here/winlight-drive.py" draw "$X" "$Y" "$W" "$H" "$work/still.gray" "$GW" "$GH"

wait $rec || true

# --- put things back
python3 -I - <<'PY'
import ctypes, time
CG = ctypes.cdll.LoadLibrary('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics')
CG.CGEventCreateKeyboardEvent.restype = ctypes.c_void_p
CG.CGEventCreateKeyboardEvent.argtypes = [ctypes.c_void_p, ctypes.c_uint16, ctypes.c_bool]
CG.CGEventPost.argtypes = [ctypes.c_uint32, ctypes.c_void_p]
for d in (True, False): CG.CGEventPost(0, CG.CGEventCreateKeyboardEvent(None, 8, d))  # C: clear highlights
time.sleep(0.3)
PY
if [ $was_running = 0 ]; then
  pkill -TERM -x WinLight || true
  for i in 1 2 3 4 5 6 7 8 9 10; do pgrep -xq WinLight || break; sleep 0.5; done
  pgrep -xq WinLight && echo "winlight: WinLight still running (a dialog?); check it" >&2
  [ -f "$work/defaults-before.plist" ] && defaults import $BID "$work/defaults-before.plist"
fi
ls -1 "$HOME/Documents/WinLight" 2>/dev/null | diff "$work/docs-before.txt" - >/dev/null || echo "winlight: ~/Documents/WinLight changed; check it" >&2

# --- compose: the window, as big as the frame allows, centred on a soft gradient
[ -s "$work/raw.mov" ] || { echo "winlight: nothing recorded" >&2; exit 1; }
# trim the 0.6 s before the first move; keep the strokes
bg="gradients=s=3840x2160:c0=0xdfe6f4:c1=0xf1e4ef:c2=0xe2eef0:x0=0:y0=0:x1=3840:y1=2160:nb_colors=3:speed=0,format=rgba"
ffmpeg -loglevel error -y -ss 0.6 -t 8 -i "$work/raw.mov" -f lavfi -i "$bg" -filter_complex "
 [0:v]fps=30,scale=3400:1900:force_original_aspect_ratio=decrease:flags=lanczos,format=rgba,
  pad=iw+160:ih+160:80:80:color=black@0,split[w][s];
 [s]geq=r=0:g=0:b=0:a='0.35*alpha(X,Y)',boxblur=40:2[sh];
 [1:v][sh]overlay=(W-w)/2:(H-h)/2+24:shortest=1[b];
 [b][w]overlay=(W-w)/2:(H-h)/2:shortest=1,format=yuv420p" \
 -t 8 -an -c:v libx264 -preset slow -crf 12 -pix_fmt yuv420p -movflags +faststart "$out/winlight.mp4"
ffmpeg -loglevel error -y -i "$out/winlight.mp4" -vf scale=1920:-2 -c:v libx264 -crf 20 -pix_fmt yuv420p -movflags +faststart "$out/winlight-preview.mp4"
ffprobe -v error -show_entries format=duration:stream=width,height -of compact "$out/winlight.mp4"
