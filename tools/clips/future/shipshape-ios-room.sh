#!/bin/sh
# The Ship Shape for iPhone card, rendered by the game's own 3D room: close on
# the machine (the SHAPE and COLOR signs, the TV, the chute), the frame's top
# at the TV's, the belt across the whole card, and, live, the game playing
# itself: the belt dragged to a shape that fits, the pusher shipping it.
#
# A copy of ~/htdocs/ship-shape-ios goes to /tmp (the repo is never touched)
# and is changed for the picture only:
# - the wall and the belt run further right (WallBuilder.right 11; the belt
#   26 long, centred on -2), so a view off the machine never meets the void;
# - the score and strikes plates on the floor are left out;
# - the frame loop's body becomes `tick(t)`, so it can be stepped on a clock;
# - shipshape-ios-card.swift is added: a DEBUG-only probe that, once a shift
#   has been playing a moment, hides the title menu and the scores wall,
#   stops the display link, renders stills from VIEWS (eye x,y,z, target
#   x,y,z, vertical fov) and then CLIP frames at 30 fps from the first view,
#   stepping the game itself with a player, all offscreen (SCNRenderer).
# The app is launched with its own `-autoplay` (taps PLAY two seconds in), on
# a simulator booted headless (Simulator.app is never opened). The clip's
# last half second is crossfaded into its first, so it loops; the still is
# the loop's first frame.
#
#   sh tools/clips/future/shipshape-ios-room.sh
# -> public/img/shipshape-ios/room.webp, belt.webm, belt.mp4
set -eu
repo="$HOME/htdocs/ship-shape-ios"
here=$(cd "$(dirname "$0")" && pwd)
out="$here/../../../public/img/shipshape-ios"
work=/tmp/high-card/shipshape-ios
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
# Machine at about 60% across, its piston clear of the card's corner button
# at every width that has one; the frame's top at the TV's.
VIEWS=${VIEWS:-"-0.9,3.6,9.5,-0.9,1.6,0,25"}
SIZE=${SIZE:-2088x880}
CLIP=${CLIP:-240}            # 8 s at 30 fps; the loop is 15 frames shorter
CLIP_SIZE=${CLIP_SIZE:-1044x440}
mkdir -p "$work"

rm -rf "$work/src"; mkdir -p "$work/src"
rsync -a --exclude .git --exclude .build --exclude .swiftpm --exclude ShipShape.xcodeproj --exclude .superpowers "$repo/" "$work/src/"
cd "$work/src"
rm -f ShipShape/Resources/Sounds/*.wav          # a simulator plays out loud on the Mac's speakers
ffmpeg -loglevel error -y -i ShipShape/Resources/Video/high-ident-vertical.mp4 -an -c:v copy "$work/ident-na.mp4"
mv "$work/ident-na.mp4" ShipShape/Resources/Video/high-ident-vertical.mp4
CARD_SWIFT="$here/shipshape-ios-card.swift" python3 - <<'EOF'
import os
def patch(p, old, new):
    s = open(p).read()
    assert old in s, (p, old)
    open(p, 'w').write(s.replace(old, new, 1))
patch('ShipShape/Room/WallBuilder.swift', 'right: Float = 2.6', 'right: Float = 11.0')
patch('Packages/ShipShapeCore/Sources/ShipShapeControls/Room.swift', 'beltLength = 19.0', 'beltLength = 26.0')
patch('Packages/ShipShapeCore/Sources/ShipShapeControls/Room.swift', 'beltCentreX = -5.5', 'beltCentreX = -2.0')
patch('ShipShape/Room/MachineBuilder.swift', '''            group.addChildNode(foot)
            root.addChildNode(group)''', '''            group.addChildNode(foot)
            // CARD PICTURE ONLY: the card leaves the plates out.
            if ProcessInfo.processInfo.environment["CARD_SHOT"] == nil { root.addChildNode(group) }''')
p = 'ShipShape/Room/RoomController.swift'
patch(p, '''    @objc private func frame(_ link: CADisplayLink) {
        let t = link.timestamp
''', '''    @objc private func frame(_ link: CADisplayLink) { tick(link.timestamp) }

    fileprivate func tick(_ t: Double) {
''')
old = '        if last == nil && !loggedFirstFrame { loggedFirstFrame = true; StartLog.mark("first room frame") }'
patch(p, old, old + '\n        #if DEBUG\n        cardShotProbe()\n        #endif')
open(p, 'a').write('\n\n' + open(os.environ['CARD_SWIFT']).read())
EOF
xcodegen generate -q

udid=$(xcrun simctl create high-card-shipshape com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro com.apple.CoreSimulator.SimRuntime.iOS-26-5)
trap 'xcrun simctl shutdown "$udid" 2>/dev/null; xcrun simctl delete "$udid"' EXIT
xcrun simctl boot "$udid"
xcrun simctl bootstatus "$udid" -b >/dev/null
xcodebuild -project ShipShape.xcodeproj -scheme ShipShape -configuration Debug -destination "id=$udid" \
  -derivedDataPath "$work/dd" -clonedSourcePackagesDirPath /tmp/high-trailer/shipshape-ios/spm build -quiet
app=$(find "$work/dd/Build/Products/Debug-iphonesimulator" -maxdepth 1 -name '*.app' | head -1)
xcrun simctl install "$udid" "$app"
bundle=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Info.plist")
rm -rf "$work"/shot-*.png "$work/done" "$work/clip"
SIMCTL_CHILD_CARD_SHOT="$work" SIMCTL_CHILD_CARD_VIEWS="$VIEWS" SIMCTL_CHILD_CARD_SIZE="$SIZE" \
  SIMCTL_CHILD_CARD_CLIP="$CLIP" SIMCTL_CHILD_CARD_CLIP_SIZE="$CLIP_SIZE" \
  xcrun simctl launch "$udid" "$bundle" -autoplay
i=0; while [ ! -f "$work/done" ] && [ $i -lt 900 ]; do sleep 1; i=$((i+1)); done
ls "$work"/shot-*.png

[ "$CLIP" -gt 0 ] || exit 0
# The loop: frames X..N-1, the last X of them blended into frames 0..X-1.
cd "$work"; rm -rf loop; mkdir loop
N=$CLIP; X=15
i=0; while [ $i -lt $((N - X)) ]; do
  src=$((i + X)); dst=$(printf loop/g%04d.png $i)
  if [ $src -ge $((N - X)) ]; then
    k=$((src - (N - X)))
    magick "$(printf clip/f%04d.png $src)" "$(printf clip/f%04d.png $k)" -compose blend -define compose:args=$(( (k + 1) * 100 / (X + 1) )) -composite "$dst"
  else cp "$(printf clip/f%04d.png $src)" "$dst"; fi
  i=$((i + 1))
done
mkdir -p "$out"
ffmpeg -v error -y -framerate 30 -i loop/g%04d.png -c:v libvpx-vp9 -pix_fmt yuv420p -crf 30 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -an "$out/belt.webm"
ffmpeg -v error -y -framerate 30 -i loop/g%04d.png -c:v libx264 -pix_fmt yuv420p -crf 22 -preset slow -tune animation -movflags +faststart -an "$out/belt.mp4"
magick loop/g0000.png -quality 86 "$out/room.webp"
ls -la "$out"
