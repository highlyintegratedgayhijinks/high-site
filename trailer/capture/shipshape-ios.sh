#!/bin/sh
# Ship Shape iOS: a shift played on the iOS Simulator, the phone's screen
# rounded and centred on a soft backdrop, 3840 x 2160.
#
# The simulator has no way to inject touches, so the shift is played by an
# XCUITest with real drags and swipes: it drags the belt to an item the TV's
# rule accepts and swipes it up into the hatch. It knows which items fit from
# a state file the app writes. Neither the test nor that file exist in the
# repo: both are added to a copy of it in /tmp (the repo is never touched):
#   - the copy's RoomController gets a DEBUG-only extension that writes the
#     belt's state to $TRAILER_STATE every fourth frame (only when it is set);
#   - project.yml gets a UI-testing target, ShipShapeTrailer;
#   - the copy is silent: its .wav files are removed and the ident video's
#     audio track stripped (a simulator plays out loud on the Mac's speakers,
#     and the trailer has its own soundtrack; Feedback skips missing sounds).
# The app is launched with its own `-autoplay` (taps PLAY two seconds in).
#
#   sh trailer/capture/shipshape-ios.sh            # build, film, compose
#   sh trailer/capture/shipshape-ios.sh compose    # compose only, from $TAKE at $IN
# A new take needs a new IN (look at a sheet of the take: the game is random).
# -> trailer/out/captures/shipshape-ios.mp4 and shipshape-ios-preview.mp4
set -eu
here=$(cd "$(dirname "$0")" && pwd)
out="$here/../out/captures"
repo="$HOME/htdocs/ship-shape-ios"
work=/tmp/high-trailer/shipshape-ios
TAKE=${TAKE:-$work/take1.mp4}
IN=${IN:-474.0}          # seconds into the take (its timestamps start late: see the sheet)
DUR=${DUR:-8}
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
mkdir -p "$out" "$work"

build() {
  rm -rf "$work/src"; mkdir -p "$work/src"
  rsync -a --exclude .git --exclude .build --exclude .swiftpm --exclude ShipShape.xcodeproj --exclude .superpowers "$repo/" "$work/src/"
  cd "$work/src"
  rm -f ShipShape/Resources/Sounds/*.wav
  ffmpeg -loglevel error -y -i ShipShape/Resources/Video/high-ident-vertical.mp4 -an -c:v copy "$work/ident-na.mp4"
  mv "$work/ident-na.mp4" ShipShape/Resources/Video/high-ident-vertical.mp4
  python3 - <<'EOF'
p = 'ShipShape/Room/RoomController.swift'
s = open(p).read()
old = '        if last == nil && !loggedFirstFrame { loggedFirstFrame = true; StartLog.mark("first room frame") }'
assert old in s
s = s.replace(old, old + '\n        #if DEBUG\n        trailerProbe()\n        #endif', 1)
s += '''

#if DEBUG
// TRAILER CAPTURE ONLY (a /tmp copy, never the repo): tells the UI test that films the game
// where the belt is and which items the rule accepts, through a file.
extension RoomController {
    private static let trailerPath = ProcessInfo.processInfo.environment["TRAILER_STATE"]
    private static var trailerFrame = 0
    fileprivate func trailerProbe() {
        guard let path = Self.trailerPath else { return }
        Self.trailerFrame += 1
        guard Self.trailerFrame % 4 == 0 else { return }
        let good = game.target.map { t in game.deck.indices.filter { t.accepts(game.deck[$0]) } } ?? []
        let line = "state=\\(shift.state) sel=\\(game.selectedIndex) n=\\(game.deck.count) good=\\(good.map(String.init).joined(separator: ",")) after=\\(game.isAfterRound ? 1 : 0) spacing=\\(belt.tuning.spacing) top=\\(beltTouchTop) w=\\(view.bounds.width) h=\\(view.bounds.height) score=\\(game.score) strikes=\\(game.strikes) left=\\(game.remainingFrames)\\n"
        try? line.write(toFile: path, atomically: true, encoding: .utf8)
    }
}
#endif
'''
open(p, 'w').write(s)
p = 'project.yml'
s = open(p).read()
s = s.replace('    scheme: {}', '''    scheme:
      testTargets: [ShipShapeTrailer]
  ShipShapeTrailer:
    type: bundle.ui-testing
    platform: iOS
    sources:
      - path: TrailerUITests
    dependencies:
      - target: ShipShape
    settings:
      base:
        GENERATE_INFOPLIST_FILE: YES
        TARGETED_DEVICE_FAMILY: "1"
        SWIFT_VERSION: "5.0"
        CODE_SIGN_STYLE: Automatic''')
open(p, 'w').write(s)
EOF
  mkdir -p TrailerUITests
  cat > TrailerUITests/TrailerPlay.swift <<'EOF'
import XCTest

/// Plays a shift for the trailer camera with real touches: drags the belt to an item the rule accepts,
/// then swipes it up. It knows which items fit from the DEBUG state file the app copy writes.
final class TrailerPlay: XCTestCase {
    let statePath = "/tmp/high-trailer/shipshape-ios/state.txt"
    let logPath = "/tmp/high-trailer/shipshape-ios/test.log"
    var t0 = Date()

    func log(_ s: String) {
        let line = String(format: "%.2f ", Date().timeIntervalSince(t0)) + s + "\n"
        if let h = FileHandle(forWritingAtPath: logPath) { h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); h.closeFile() }
        else { try? line.write(toFile: logPath, atomically: true, encoding: .utf8) }
    }

    func read() -> [String: String] {
        guard let s = try? String(contentsOfFile: statePath, encoding: .utf8) else { return [:] }
        var out: [String: String] = [:]
        for part in s.trimmingCharacters(in: .whitespacesAndNewlines).split(separator: " ") {
            let kv = part.split(separator: "=", maxSplits: 1)
            if kv.count == 2 { out[String(kv[0])] = String(kv[1]) }
        }
        return out
    }

    func testPlay() throws {
        try? FileManager.default.removeItem(atPath: statePath)
        let app = XCUIApplication()
        app.launchArguments = ["-autoplay"]
        app.launchEnvironment = ["TRAILER_STATE": statePath]
        t0 = Date()
        app.launch()
        log("launched")
        var s = read()
        let ready = Date().addingTimeInterval(240)
        while Date() < ready { s = read(); if s["state"] == "playing" { break }; usleep(100_000) }
        log("playing: \(s)")
        let origin = app.windows.firstMatch.coordinate(withNormalizedOffset: .zero)
        func pt(_ x: Double, _ y: Double) -> XCUICoordinate { origin.withOffset(CGVector(dx: x, dy: y)) }

        let stop = Date().addingTimeInterval(50)
        while Date() < stop {
            s = read()
            guard s["state"] == "playing" else { if s["state"] == "shiftEnded" { break }; usleep(100_000); continue }
            if s["after"] == "1" { usleep(60_000); continue }
            let n = Int(s["n"] ?? "0") ?? 0, sel = Int(s["sel"] ?? "0") ?? 0
            let w = Double(s["w"] ?? "402") ?? 402, h = Double(s["h"] ?? "874") ?? 874
            let spacing = Double(s["spacing"] ?? "129") ?? 129, top = Double(s["top"] ?? "600") ?? 600
            let good = (s["good"] ?? "").split(separator: ",").compactMap { Int($0) }
            guard n > 0 else { usleep(100_000); continue }
            let y = min(top + 0.4 * (h - top), h - 60)
            // the nearest item that fits, either way round the belt
            var best: Int? = nil
            for g in good {
                var d = ((g - sel) % n + n) % n
                if d > n / 2 { d -= n }
                if best == nil || abs(d) < abs(best!) { best = d }
            }
            var d = best ?? (Bool.random() ? 2 : -2)
            log("sel \(sel) n \(n) good \(good) -> move \(d)")
            // belt drags of at most two items each; the finger rests before lifting, so the belt doesn't fling
            while d != 0 {
                let step = max(-2, min(2, d))
                let dx = -Double(step) * spacing
                pt(w / 2 - dx / 2, y).press(forDuration: 0.03, thenDragTo: pt(w / 2 + dx / 2, y), withVelocity: XCUIGestureVelocity(900), thenHoldForDuration: 0.08)
                d -= step
            }
            if best == nil { continue }
            usleep(150_000)
            let before = read()
            pt(w / 2, y).press(forDuration: 0.03, thenDragTo: pt(w / 2, y - 160), withVelocity: .fast, thenHoldForDuration: 0)
            let after = read()
            log("shipped: score \(before["score"] ?? "?") -> \(after["score"] ?? "?"), strikes \(after["strikes"] ?? "?")")
        }
        log("done")
    }
}
EOF
  xcodegen generate -q
}

film() {
  udid=$(xcrun simctl create high-trailer-shipshape com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro com.apple.CoreSimulator.SimRuntime.iOS-26-5)
  trap 'xcrun simctl shutdown "$udid" 2>/dev/null; xcrun simctl delete "$udid"' EXIT
  xcrun simctl boot "$udid"            # headless: Simulator.app is never opened
  xcrun simctl bootstatus "$udid" -b >/dev/null
  cd "$work/src"
  xcodebuild -project ShipShape.xcodeproj -scheme ShipShape -configuration Debug -destination "id=$udid" \
    -derivedDataPath "$work/dd2" -clonedSourcePackagesDirPath "$work/spm" build-for-testing -quiet
  rm -f "$TAKE" "$work/test.log"
  xcrun simctl io "$udid" recordVideo --codec=h264 --force "$TAKE" &
  rec=$!
  sleep 2
  xcodebuild -project ShipShape.xcodeproj -scheme ShipShape -destination "id=$udid" -derivedDataPath "$work/dd2" \
    -clonedSourcePackagesDirPath "$work/spm" test-without-building -only-testing:ShipShapeTrailer/TrailerPlay/testPlay -quiet || true
  kill -INT $rec; wait $rec || true
  xcrun simctl terminate "$udid" ch.high.shipshape 2>/dev/null || true
  cat "$work/test.log"
  ffmpeg -loglevel error -y -i "$TAKE" -vf "fps=1,scale=200:-2,tile=15x8" -frames:v 1 "$work/take-sheet.jpg"
  echo "take: $TAKE; its sheet: $work/take-sheet.jpg (pick IN from it)"
}

compose() {
  # the recording: 1206 x 2622 (iPhone 17 Pro), its screen corners about 165 px
  PW=1206 PH=2622 R=165
  ph=1880; pw=864                              # the screen at 71.7%, in a 3840 x 2160 frame
  x0=$(( (3840 - pw) / 2 )); y0=$(( (2160 - ph) / 2 ))
  b=22; rb=$(( R * ph / PH + b ))              # a slim black bezel round the screen
  magick -size ${PW}x${PH} xc:black -fill white -draw "roundrectangle 0,0 $((PW-1)),$((PH-1)) $R $R" "$work/mask.png"
  magick -size $((pw+2*b))x$((ph+2*b)) xc:none -fill '#111' -draw "roundrectangle 0,0 $((pw+2*b-1)),$((ph+2*b-1)) $rb $rb" "$work/bezel.png"
  # the backdrop: warm cream to the pale teal of the game's neon, a soft light behind the phone
  magick -size 3840x2160 -define gradient:direction=east gradient:'#fbe7dc-#dcefed' \
    \( -size 3840x2160 radial-gradient:'#ffffff-#ffffff00' -channel A -evaluate multiply 0.55 +channel \) -composite "$work/backdrop.png"
  ffmpeg -loglevel error -y -ss "$IN" -i "$TAKE" -loop 1 -i "$work/mask.png" -loop 1 -i "$work/bezel.png" -loop 1 -framerate 30 -i "$work/backdrop.png" -filter_complex "
   [0:v]fps=30,trim=duration=$DUR,setpts=PTS-STARTPTS,format=rgba[s];
   [1:v]format=gray[m];
   [s][m]alphamerge,scale=$pw:$ph:flags=lanczos[p];
   [2:v]format=rgba,split[bz][bq];
   [bq]geq=r=0:g=0:b=0:a='0.32*alpha(X,Y)',pad=iw+240:ih+240:120:120:color=black@0,boxblur=60:2[sh];
   [3:v]format=rgba,trim=duration=$DUR[bg];
   [bg][sh]overlay=$((x0-b-120)):$((y0-b-120+36)):shortest=1[b1];
   [b1][bz]overlay=$((x0-b)):$((y0-b))[b2];
   [b2][p]overlay=$x0:$y0,format=yuv420p[v]" \
   -map "[v]" -t "$DUR" -an -c:v libx264 -preset slow -crf 12 -pix_fmt yuv420p -movflags +faststart "$out/shipshape-ios.mp4"
  ffmpeg -loglevel error -y -i "$out/shipshape-ios.mp4" -vf scale=1920:1080:flags=lanczos -an -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -movflags +faststart "$out/shipshape-ios-preview.mp4"
  ffprobe -v error -show_entries format=duration:stream=width,height -of compact "$out/shipshape-ios.mp4"
}

case "${1:-all}" in
  build) build ;;
  film) film ;;
  compose) compose ;;
  all) build; film; compose ;;
esac
