#if DEBUG
// CARD PICTURE ONLY (a /tmp copy, never the repo): renders the room offscreen for hijinks.uno's card.
// CARD_VIEWS: stills, "eye x,y,z,target x,y,z,fov;...". CARD_CLIP: frames of a clip at 30 fps from the
// first view, the game stepped on that clock by a player who drags the belt to a shape that fits and ships it.
import Metal
extension RoomController {
    private static let cardShot = ProcessInfo.processInfo.environment["CARD_SHOT"]
    private static var cardPlayingSince: Double? = nil
    private static var cardDone = false
    // The player: 0 waiting, 1 dragging, 2 holding still, 3 letting the belt settle.
    private static var bot = (phase: 0, since: 0.0, k: 0)

    fileprivate func cardShotProbe() {
        guard let dir = Self.cardShot, !Self.cardDone else { return }
        guard shift.state == .playing, game.target != nil, !game.isAfterRound else { Self.cardPlayingSince = nil; return }
        if Self.cardPlayingSince == nil { Self.cardPlayingSince = roomTime }
        guard roomTime - Self.cardPlayingSince! > 0.6 else { return }
        Self.cardDone = true
        let env = ProcessInfo.processInfo.environment
        let views = (env["CARD_VIEWS"] ?? "-0.5,3.3,4.3,0,1.5,0,30").split(separator: ";").map { $0.split(separator: ",").compactMap { Double($0) } }
        let size = (env["CARD_SIZE"] ?? "2600x1000").split(separator: "x").compactMap { Double($0) }
        let clipFrames = Int(env["CARD_CLIP"] ?? "0") ?? 0
        let clipSize = (env["CARD_CLIP_SIZE"] ?? "1044x440").split(separator: "x").compactMap { Double($0) }
        let scene = parts.scene
        // The card shows the machine alone on its wall: no title menu, no scores wall.
        parts.title.root.isHidden = true
        parts.scores.root.isHidden = true
        link?.invalidate()
        let t0 = last ?? CACurrentMediaTime()
        DispatchQueue.main.async { [self] in
            let renderer = SCNRenderer(device: MTLCreateSystemDefaultDevice(), options: nil)
            renderer.scene = scene
            func camera(_ v: [Double]) -> SCNNode {
                let camera = SCNCamera()
                camera.fieldOfView = CGFloat(v[6]); camera.zNear = 0.1; camera.zFar = 60; camera.wantsHDR = false
                let node = SCNNode(); node.camera = camera
                node.simdPosition = SIMD3(Float(v[0]), Float(v[1]), Float(v[2]))
                node.simdLook(at: SIMD3(Float(v[3]), Float(v[4]), Float(v[5])))
                scene.rootNode.addChildNode(node)
                return node
            }
            for (i, v) in views.enumerated() where v.count == 7 {
                let node = camera(v); renderer.pointOfView = node
                let image = renderer.snapshot(atTime: t0, with: CGSize(width: size[0], height: size[1]), antialiasingMode: .multisampling4X)
                try? image.pngData()?.write(to: URL(fileURLWithPath: "\(dir)/shot-\(i + 1).png"))
                node.removeFromParentNode()
            }
            if clipFrames > 0, let v = views.first, v.count == 7 {
                try? FileManager.default.createDirectory(atPath: "\(dir)/clip", withIntermediateDirectories: true)
                let node = camera(v); renderer.pointOfView = node
                for f in 0..<clipFrames {
                    let t = t0 + Double(f + 1) / 30
                    cardPlayer(at: t)
                    tick(t)
                    let image = renderer.snapshot(atTime: t, with: CGSize(width: clipSize[0], height: clipSize[1]), antialiasingMode: .multisampling4X)
                    try? image.pngData()?.write(to: URL(fileURLWithPath: String(format: "%@/clip/f%04d.png", dir, f)))
                }
            }
            try? "done".write(toFile: "\(dir)/done", atomically: true, encoding: .utf8)
            exit(0)
        }
    }

    private func cardPlayer(at t: Double) {
        guard shift.state == .playing, let target = game.target else { return }
        let spacing = belt.tuning.spacing
        switch Self.bot.phase {
        case 0:
            // A beat to look at the TV, once the static has gone and the last pusher is back.
            guard !game.isAfterRound, !slotHidden, belt.gesture == .none else { Self.bot.since = t; return }
            guard t - Self.bot.since > 0.35 else { return }
            let slots = belt.slots(-8...8).enumerated().map { (k: $0.offset - 8, index: $0.element.index) }
            guard let pick = slots.filter({ target.accepts(game.deck[$0.index]) }).min(by: { abs($0.k) < abs($1.k) }) else { return }
            if pick.k == 0 {
                releasedPush = shownPush
                game.ship()
                Self.bot = (0, t, 0)
            } else {
                belt.touchBegan(x: 0, y: 0, time: t)
                Self.bot = (1, t, pick.k)
            }
        case 1:
            let duration = 0.22 + 0.1 * Double(abs(Self.bot.k))
            let p = min((t - Self.bot.since) / duration, 1)
            let eased = p < 0.5 ? 2 * p * p : 1 - pow(-2 * p + 2, 2) / 2
            belt.touchMoved(x: -Double(Self.bot.k) * spacing * eased, y: 0, time: t)
            if p >= 1 { Self.bot.phase = 2; Self.bot.since = t }
        case 2:
            if t - Self.bot.since > 0.08 {
                belt.touchEnded(x: -Double(Self.bot.k) * spacing, y: 0, time: t)
                Self.bot.phase = 3; Self.bot.since = t
            }
        default:
            if t - Self.bot.since > 0.22 {
                releasedPush = shownPush
                game.ship()
                Self.bot = (0, t, 0)
            }
        }
    }
}
#endif
