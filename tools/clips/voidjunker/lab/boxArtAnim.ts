import * as THREE from 'three'
import { buildPlayerShip } from '../render/models/playerShip'
import { createCargo } from '../sim/cargo'
import { createRng } from '../sim/rng'
import { CAMERA_HEIGHT, CAMERA_BEHIND, CAMERA_LOOK_AHEAD } from '../render/scene'
import { createLightUniforms } from './boxArt/glsl'
import { paintShip, buildRock, buildStreaks, buildFlare, type Streak } from './boxArt/materials'
import { buildSky, createSkyUniforms } from './boxArt/sky'
import { createPainter, POST_DEFAULTS, type Painter, type PostSettings } from './boxArt/post'
import {
  ART, BOX_W, BOX_H, BOX_DEFAULTS, drawBox, drawFramed, markConflict,
  type BoxSettings, type Rect, type Title,
} from './boxArt/box'
import {
  FORMATS, HEROIC_SHOT, SCENE_DEFAULTS, artSize, formatById,
  type Format, type Logo, type SceneParams, type Shot, type Site,
} from './boxArt/formats'
import { bakeWordmark, drawWordmark, wordmarkAspect } from './boxArt/wordmark'
import { glyph, GLYPH_WIDTH, GLYPH_HEIGHT } from '../render/cockpit/font'

/**
 * Box art: the hauler, the rock and the sky as a painter of the late eighties
 * would have done them for the front of a cartridge box -- and every store
 * capsule, banner and web card cut from the same painting.
 *
 * The models are the game's own -- the same hull the ship yard builds, loaded
 * with ore -- repainted (see boxArt/materials.ts), lit like a poster, and run
 * through a painting filter (boxArt/post.ts). The rock is not the game's
 * eighty facets but a painter's version of it: cratered, veined with cobalt,
 * glowing where the drill has it.
 *
 * Each format (boxArt/formats.ts) has its own shot, its own moves to the scene
 * and its own wordmark position, which can be dragged on the picture. Three
 * rules hold for all of them:
 *
 * - The wordmark is never blurry. It is baked as pixel art at the size asked
 *   for and drawn at a whole zoom on whole pixels (boxArt/wordmark.ts).
 * - The wordmark never touches the hull, and the hull never runs off an edge.
 *   Measured, not eyeballed: the hull is drawn alone into a mask through the
 *   same camera and the wordmark's box tested against it. A format that fails
 *   reports an error, and `scripts/render-box-art.mjs` refuses to export it.
 * - The hull is never dark by default. The light follows the camera, and the
 *   hull's brightness is measured through the same mask.
 *
 * Settings for every format can be copied or saved as one JSON file, loaded
 * back, and handed to the export script; the lab also keeps them across
 * reloads. Every dial is a query parameter of the same name too.
 */

// ---------------------------------------------------------------------------
// ANIMATION (hover clip for the HIGH homepage card; scratch copy of the lab).
//
// `animT` is the loop's phase, 0..1. Every motion below is periodic in it with
// a whole number of cycles, so t = 1 is t = 0 and the loop is seamless; and at
// t = 0 every value equals the lab's own (each modulation is a sum of sines,
// zero at t = 0, and every original spark and chip sits at full strength where
// the lab put it), so frame 0 is the lab's still.
let animT = 0
const TAU = Math.PI * 2
/** Flicker: a few incommensurate-looking whole-cycle sines, 0 at t = 0, about -1..1. */
function flicker(t: number, a: number, b: number, c: number, seed = 0): number {
  return 0.55 * Math.sin(TAU * a * t + 0) + 0.3 * Math.sin(TAU * b * t) * Math.cos(seed) + 0.25 * Math.sin(TAU * c * t)
}
/** Fraction part, for things that travel and wrap. */
const frac = (x: number): number => x - Math.floor(x)
const smooth = (e0: number, e1: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return k * k * (3 - 2 * k)
}
/** Life envelope of a travelling particle at phase p: in over [0, IN], out over [OUT, END], 0 after. */
const envelope = (p: number, IN = 0.1, OUT = 0.7, END = 0.95): number => smooth(0, IN, p) * (1 - smooth(OUT, END, p))
let rockUniforms: Record<string, THREE.IUniform> | null = null
/** Laps a loop for each spark: whole numbers, so they all come round at t = 1. */
const SPARK_LAPS = [9, 11, 10, 12, 8, 13, 10, 11, 9, 12]
const EXTRA_SPARKS = 22

/** The game's own camera axis, as the key-art lab and the ship yard use it. */
const GAME_ELEVATION = Math.round(THREE.MathUtils.radToDeg(Math.atan2(CAMERA_HEIGHT, CAMERA_LOOK_AHEAD + CAMERA_BEHIND)))
const GAME_SCENE: Partial<SceneParams> = { bank: 0, pitch: 0, rx: 4.6, ry: 0, rz: 8, rsize: 2.6 }
const GAME_SHOT: Partial<Shot> = { az: 180, el: GAME_ELEVATION, dist: 24, fov: 40, roll: 0, tx: 1.2, ty: 0.4, tz: 3.4 }

/** The wordmark's chunkiness everywhere: output pixels per art pixel. */
interface MarkSettings { lpx: number }
const MARK_DEFAULTS: MarkSettings = { lpx: 2 }

// ---------------------------------------------------------------------------
// Settings: defaults, then saved settings, then the query string.

/** Everything the lab can be told, for every format at once. */
interface Settings {
  version: 1
  post: PostSettings
  box: BoxSettings
  mark: MarkSettings
  formats: Record<string, { shot: Shot; scene: SceneParams; logo: Logo | null }>
}

const STORAGE_KEY = 'void-junker.box-art.settings.v1'
const query = new URLSearchParams(location.search)
const bare = query.has('bare')

declare global {
  interface Window {
    /** Settings handed in before the page loads, by the export script. */
    boxArtSettings?: Partial<Settings>
    boxArt?: {
      ready: boolean
      error?: string
      png(): string
      /** Paints the loop at phase t (0..1) and returns it as a PNG data URL. */
      frame?(t: number): string
      formats: { id: string; file: string; layers?: { bg: string; fg: string } }[]
      /** The hull's bounds and the wordmark's box, as fractions, and the hull's
       *  brightness, for checking a framing from a script. */
      layout(): { hull: Bounds | null; logo: Bounds | null; hullLight: number | null }
    }
  }
}

/** What was saved: handed in by a script, or kept from this browser's last
 *  visit. A script's export must not depend on whatever a browser kept, so a
 *  bare page reads only what it is handed. */
function stored(): Partial<Settings> | null {
  if (window.boxArtSettings !== undefined) return window.boxArtSettings
  if (bare) return null
  try {
    const text = localStorage.getItem(STORAGE_KEY)
    return text === null ? null : (JSON.parse(text) as Partial<Settings>)
  } catch {
    return null
  }
}
let saved = stored()

/** Copies `source`'s numbers and strings onto `target`, keys `target` knows only. */
function merge<T extends object>(target: T, source: unknown): T {
  if (source === null || typeof source !== 'object') return target
  const into = target as Record<string, unknown>
  for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
    if (!(key in into)) continue
    if (typeof value === typeof into[key] && (typeof value === 'number' || typeof value === 'string')) into[key] = value
  }
  return target
}

const fromQuery = <T extends object>(target: T): T => {
  const out = target as Record<string, unknown>
  for (const [key, fallback] of Object.entries(target)) {
    if (!query.has(key)) continue
    if (typeof fallback === 'number') {
      const value = Number(query.get(key))
      if (Number.isFinite(value)) out[key] = value
    } else if (typeof fallback === 'string') {
      out[key] = query.get(key)
    }
  }
  return target
}

const gamePreset = query.get('preset') === 'game'
const post: PostSettings = fromQuery(merge({ ...POST_DEFAULTS }, saved?.post))
const box: BoxSettings = fromQuery(merge({ ...BOX_DEFAULTS }, saved?.box))
const mark: MarkSettings = fromQuery(merge({ ...MARK_DEFAULTS }, saved?.mark))
let format: Format = formatById(query.get('format'))
const firstFormat = format
/** 'bg' or 'fg' renders one layer of a layered format; the export uses it. */
const layerQuery = query.get('layer')

/** Each format's own shot, scene and wordmark, made on first use. The query
 *  string speaks for the format the page opened on. */
const shots = new Map<string, Shot>()
const scenes = new Map<string, SceneParams>()
const logos = new Map<string, Logo | null>()
function shotOf(f: Format): Shot {
  let shot = shots.get(f.id)
  if (shot === undefined) {
    shot = merge({ ...HEROIC_SHOT, ...f.shot, ...(gamePreset ? GAME_SHOT : {}) }, saved?.formats?.[f.id]?.shot)
    if (f === firstFormat) fromQuery(shot)
    shots.set(f.id, shot)
  }
  return shot
}
function sceneOf(f: Format): SceneParams {
  let scene = scenes.get(f.id)
  if (scene === undefined) {
    scene = merge({ ...SCENE_DEFAULTS, ...f.scene, ...(gamePreset ? GAME_SCENE : {}) }, saved?.formats?.[f.id]?.scene)
    if (f === firstFormat) fromQuery(scene)
    scenes.set(f.id, scene)
  }
  return scene
}
function logoOf(f: Format): Logo | null {
  if (!logos.has(f.id)) {
    let logo: Logo | null = null
    if (f.logo !== null) {
      logo = merge({ ...f.logo }, saved?.formats?.[f.id]?.logo)
      if (f === firstFormat) fromQuery(logo)
    }
    logos.set(f.id, logo)
  }
  return logos.get(f.id)!
}

function collectSettings(): Settings {
  const formats: Settings['formats'] = {}
  for (const f of FORMATS) formats[f.id] = { shot: { ...shotOf(f) }, scene: { ...sceneOf(f) }, logo: logoOf(f) === null ? null : { ...logoOf(f)! } }
  return { version: 1, post: { ...post }, box: { ...box }, mark: { ...mark }, formats }
}

function applySettings(settings: Partial<Settings>): void {
  merge(post, settings.post)
  merge(box, settings.box)
  merge(mark, settings.mark)
  for (const f of FORMATS) {
    const given = settings.formats?.[f.id]
    if (given === undefined) continue
    merge(shotOf(f), given.shot)
    merge(sceneOf(f), given.scene)
    const logo = logoOf(f)
    if (logo !== null) merge(logo, given.logo)
  }
}

let saveTimer = 0
/** Keeps the settings across reloads, in this browser only. */
function saveSoon(): void {
  if (bare) return
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(collectSettings()))
    } catch {
      // Private windows and blocked storage: the lab still works, it just
      // forgets on reload.
    }
  }, 300)
}

// ---------------------------------------------------------------------------
// The scene.

const light = createLightUniforms()
const skyUniforms = createSkyUniforms()

const paintScene = new THREE.Scene()
const lightScene = new THREE.Scene()
const sky = buildSky(skyUniforms)
paintScene.add(sky)

const ship = buildPlayerShip()
const hold = createCargo(150, 0)
hold.units.ferrite = 70
hold.units.cobalt = 45
ship.setLoad(hold)
const shipPaint = paintShip(ship.group, light)
paintScene.add(ship.group)

/**
 * The drill, split so it can aim UP. The game's mount only turns -- the field
 * is flat -- so its barrel stays level and a beam to a rock above it would
 * leave the muzzle at an angle. Here the base keeps turning and everything
 * from the collar out tilts on its own pivot, so the beam runs straight down
 * the barrel. The first child of the mount is its base block.
 */
const barrel = new THREE.Group()
for (const part of ship.turret.children.slice(1)) barrel.add(part)
ship.turret.add(barrel)

let rock: THREE.Mesh | null = null
let rockKey = ''
let effects: THREE.Object3D[] = []

const camera = new THREE.PerspectiveCamera(34, 2 / 3, 0.1, 500)

function direction(azDeg: number, elDeg: number): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(azDeg)
  const el = THREE.MathUtils.degToRad(elDeg)
  return new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az))
}

/** A point in the hull's own build coordinates (playerShip.ts's numbers, before
 *  `fitToHull` scales the group), to world. */
function onHull(x: number, y: number, z: number): THREE.Vector3 {
  return ship.group.localToWorld(new THREE.Vector3(x, y, z))
}

/** The hull's scale after `fitToHull`, for sizing things fixed to it. */
const hull = ship.group.scale.x

function clearEffects(): void {
  for (const object of effects) {
    object.parent?.remove(object)
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose()
      ;(object.material as THREE.Material).dispose()
    }
  }
  effects = []
}

function place(scene: SceneParams): void {
  ship.group.position.set(0, 0, 0)
  ship.group.rotation.set(
    THREE.MathUtils.degToRad(-scene.pitch),
    THREE.MathUtils.degToRad(scene.yaw),
    THREE.MathUtils.degToRad(scene.bank),
    'YXZ',
  )
  ship.group.updateMatrixWorld(true)

  // Turn the mount, then tilt the barrel, at the rock's centre: the muzzle
  // sits on the barrel's axis, so the beam from it leaves straight along it.
  const rockAt = new THREE.Vector3(scene.rx, scene.ry, scene.rz)
  const aim = ship.group.worldToLocal(rockAt.clone()).sub(ship.turret.position)
  ship.turret.rotation.set(0, Math.atan2(aim.x, aim.z), 0)
  barrel.rotation.set(-Math.atan2(aim.y, Math.hypot(aim.x, aim.z)), 0, 0)
  ship.group.updateMatrixWorld(true)
  const muzzle = new THREE.Vector3()
  ship.muzzle.getWorldPosition(muzzle)

  // The rock is rebuilt only when its shape could change: it is the one
  // expensive thing in the scene.
  const key = [scene.rx, scene.ry, scene.rz, scene.rsize, scene.rseed, scene.yaw, scene.bank, scene.pitch].join(',')
  const rockRotation = new THREE.Euler(0.4, 0.9, 0.2)
  if (key !== rockKey) {
    if (rock !== null) {
      paintScene.remove(rock)
      rock.geometry.dispose()
      ;(rock.material as THREE.Material).dispose()
    }
    const toMuzzle = muzzle.clone().sub(rockAt)
    const cut = toMuzzle.applyQuaternion(new THREE.Quaternion().setFromEuler(rockRotation).invert()).normalize()
    const built = buildRock(
      { seed: scene.rseed, radius: scene.rsize, cut, detail: 56, rough: 0.16, stretch: [1.18, 0.86, 1.0] },
      light,
    )
    rock = built.mesh
    rockUniforms = built.uniforms
    rock.position.copy(rockAt)
    rock.rotation.copy(rockRotation)
    paintScene.add(rock)
    rockKey = key
  }
  rock!.updateMatrixWorld(true)
  // The cut's glow breathes with the beam.
  if (rockUniforms !== null) rockUniforms.uHeat!.value = 1 + 0.18 * flicker(animT, 16, 27, 43)

  // Where the beam lands: on the rock's real surface, along the barrel.
  const ray = new THREE.Raycaster(muzzle, rockAt.clone().sub(muzzle).normalize())
  const hit = ray.intersectObject(rock!)[0]
  const impact = hit?.point ?? rockAt.clone()
  const normal = impact.clone().sub(rockAt).normalize()
  light.uBeamPos!.value.copy(impact).addScaledVector(normal, 0.6)

  clearEffects()
  buildEffects(scene, muzzle, impact, normal)
}

function buildEffects(scene: SceneParams, muzzle: THREE.Vector3, impact: THREE.Vector3, normal: THREE.Vector3): void {
  const red = new THREE.Color(1.5, 0.16, 0.08)
  const beamPulse = flicker(animT, 16, 27, 43)
  const glowStreaks: Streak[] = [
    {
      from: muzzle, to: impact, widthFrom: 0.22 * (1 + 0.12 * beamPulse), widthTo: 0.42 * (1 + 0.16 * beamPulse),
      colourFrom: red, colourTo: red, core: 0, intensity: 1.1 * (1 + 0.14 * beamPulse), fadeIn: 0.02, fadeOut: 0.0,
    },
  ]
  const lightStreaks: Streak[] = [
    {
      from: muzzle, to: impact, widthFrom: 0.07, widthTo: 0.1,
      colourFrom: new THREE.Color(1.4, 0.3, 0.25), colourTo: new THREE.Color(1.4, 0.3, 0.25),
      core: 1, intensity: 1.2 * (1 + 0.12 * flicker(animT, 24, 37, 53, 1)), fadeIn: 0.02, fadeOut: 0.0,
    },
  ]

  // Engine flames, out of the two bells at the tail.
  if (scene.flames > 0) {
    for (const x of [-0.45, 0.45]) {
      const from = onHull(x, 0.08, -3.28)
      const burn = flicker(animT, x < 0 ? 20 : 22, x < 0 ? 33 : 31, x < 0 ? 47 : 51, x)
      const to = onHull(x, 0.08, -3.28 - 2.6 * scene.flames * (1 + 0.07 * burn))
      glowStreaks.push({
        from, to, widthFrom: 0.3 * hull * (1 + 0.04 * burn), widthTo: 0.06 * hull,
        colourFrom: new THREE.Color(1.6, 0.8, 0.25), colourTo: new THREE.Color(0.8, 0.12, 0.05),
        core: 0.6, intensity: 1.3 * (1 + 0.08 * burn), fadeIn: 0.0, fadeOut: 0.7,
      })
    }
  }

  // Sparks off the cut, thrown out round the surface normal.
  const rng = createRng(scene.rseed + 17)
  const sparkCount = Math.round(26 * scene.sparks)
  // Each spark flies out along its own line and is reborn at the cut: its
  // distance runs from SPARK_MIN over SPARK_SPAN and wraps, `laps` times a
  // loop. The lab's own 26 sit, at t = 0, at the distance the lab gave them and
  // at full strength (their phase is inside the envelope's flat top).
  const SPARK_MIN = -0.15
  const SPARK_SPAN = 2.6
  const sparkAt = (d0: number, laps: number, length: number, intensity: number, dir: THREE.Vector3): void => {
    const p = frac((d0 - SPARK_MIN) / SPARK_SPAN + laps * animT)
    const d = SPARK_MIN + p * SPARK_SPAN
    const start = impact.clone().addScaledVector(dir, d)
    const strength = envelope(p)
    if (strength <= 0) return
    lightStreaks.push({
      from: start, to: start.clone().addScaledVector(dir, length),
      widthFrom: 0.025, widthTo: 0.0,
      colourFrom: new THREE.Color(1.6, 1.2, 0.5), colourTo: new THREE.Color(1.2, 0.35, 0.08),
      core: 0.8, intensity: intensity * strength, fadeIn: 0.0, fadeOut: 0.4,
    })
  }
  for (let i = 0; i < sparkCount; i++) {
    const spray = new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize()
    const dir = normal.clone().multiplyScalar(1.3).add(spray).normalize()
    const d0 = rng.range(0.15, 1.6)
    const length = rng.range(0.25, 0.9)
    sparkAt(d0, SPARK_LAPS[i % SPARK_LAPS.length]!, length, rng.range(0.6, 1.3), dir)
  }
  // More sparks, unseen at t = 0 (phase in the envelope's dead tail), so the
  // spray is fuller in motion without touching the still.
  const extra = createRng(scene.rseed + 4242)
  for (let i = 0; i < EXTRA_SPARKS; i++) {
    const spray = new THREE.Vector3(extra.range(-1, 1), extra.range(-1, 1), extra.range(-1, 1)).normalize()
    const dir = normal.clone().multiplyScalar(1.3).add(spray).normalize()
    const p0 = 0.955 + extra.range(0, 0.04)
    sparkAt(SPARK_MIN + p0 * SPARK_SPAN, SPARK_LAPS[(i + 3) % SPARK_LAPS.length]!, extra.range(0.25, 0.9), extra.range(0.6, 1.3), dir)
  }

  // Chips of rock knocked loose, some still glowing.
  const chips = Math.round(9 * scene.sparks)
  for (let i = 0; i < chips; i++) {
    const spray = new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize()
    const dir = normal.clone().multiplyScalar(1.1).add(spray).normalize()
    const hot = i % 3 === 0
    const chip = buildRock(
      {
        seed: scene.rseed + 100 + i, radius: rng.range(0.07, 0.24), cut: hot ? dir : null,
        detail: 3, rough: 0.35, stretch: [rng.range(0.7, 1.3), rng.range(0.5, 0.9), 1],
      },
      light,
    )
    if (hot) chip.uniforms.uCutSize!.value = 2.5
    // Drifts out from the cut and wraps, once a loop, shrinking to nothing at
    // the end of its run and growing from nothing at the start; tumbles a whole
    // number of turns a loop.
    const d0 = rng.range(0.6, 2.8)
    const CHIP_MIN = 0.25
    const CHIP_SPAN = 3.6
    const p = frac((d0 - CHIP_MIN) / CHIP_SPAN + animT)
    chip.mesh.position.copy(impact).addScaledVector(dir, CHIP_MIN + p * CHIP_SPAN)
    chip.mesh.scale.setScalar(Math.max(1e-3, envelope(p, 0.08, 0.72, 0.97)))
    const spin = [(i % 3) - 1 || 1, ((i + 1) % 3) - 1 || -1, i % 2 === 0 ? 1 : -1]
    chip.mesh.rotation.set(rng.range(0, 6) + TAU * spin[0]! * animT, rng.range(0, 6) + TAU * spin[1]! * animT, rng.range(0, 6) + TAU * spin[2]! * animT)
    paintScene.add(chip.mesh)
    effects.push(chip.mesh)
  }

  const glow = buildStreaks(glowStreaks)
  paintScene.add(glow)
  effects.push(glow)
  const sharp = buildStreaks(lightStreaks, 1.6)
  lightScene.add(sharp)
  effects.push(sharp)

  // Flares: the cut, the muzzle, the engines, and a couple of twinkles where
  // a painter would catch the hull with the airbrush.
  const flare = (at: THREE.Vector3, colour: THREE.Color, size: number, intensity: number, angle: number): void => {
    const mesh = buildFlare(colour, size)
    const material = mesh.material as THREE.ShaderMaterial
    material.uniforms.uCentre!.value.copy(at)
    material.uniforms.uIntensity!.value = intensity
    material.uniforms.uAngle!.value = angle
    lightScene.add(mesh)
    effects.push(mesh)
  }
  const hit = flicker(animT, 16, 29, 41, 2)
  flare(impact.clone().addScaledVector(normal, 0.15), new THREE.Color(1.3, 0.55, 0.3), 3.6 * (1 + 0.1 * hit), 1.2 * (1 + 0.22 * hit), 0.25 + 0.04 * Math.sin(TAU * 3 * animT))
  flare(muzzle, new THREE.Color(1.2, 0.35, 0.3), 1.1, 0.9 * (1 + 0.2 * beamPulse), 0.6)
  if (scene.flames > 0) {
    for (const x of [-0.45, 0.45]) flare(onHull(x, 0.08, -3.3), new THREE.Color(1.2, 0.7, 0.35), 1.4, 0.8 * (1 + 0.1 * flicker(animT, 20, 33, 47, x)), 0.1)
  }
  // The airbrush glints on the hull twinkle, slowly.
  flare(onHull(0.67, 0.72, 1.75), new THREE.Color(0.9, 0.95, 1.2), 1.3, 0.8 * (1 + 0.35 * Math.sin(TAU * 2 * animT)), 0.0 + 0.15 * Math.sin(TAU * animT))
  flare(onHull(-1.38, 0.55, -2.1), new THREE.Color(0.8, 0.9, 1.2), 0.9, 0.6 * (1 - 0.35 * Math.sin(TAU * 3 * animT)), 0.4)
}

function aimCamera(shot: Shot, aspect: number): void {
  const target = new THREE.Vector3(shot.tx, shot.ty, shot.tz)
  camera.position.copy(target).addScaledVector(direction(shot.az, shot.el), shot.dist)
  camera.up.set(0, 1, 0)
  camera.lookAt(target)
  camera.rotateZ(THREE.MathUtils.degToRad(shot.roll))
  camera.fov = shot.fov
  camera.aspect = aspect
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
}

function applyUniforms(shot: Shot, scene: SceneParams): void {
  // Both lights hang off the camera's azimuth, so whatever the framing, the
  // key comes from over the camera's shoulder and the rim from behind.
  light.uKeyDir!.value.copy(direction(shot.az + scene.keyAz, scene.keyEl))
  light.uKeyColour!.value.setRGB(1.25, 0.97, 0.76).multiplyScalar(scene.key)
  light.uRimDir!.value.copy(direction(shot.az + scene.rimAz, scene.rimEl))
  light.uRimColour!.value.setRGB(0.35, 0.85, 1.2).multiplyScalar(scene.rim)
  light.uSpec!.value = scene.spec
  light.uBands!.value = scene.bands
  light.uBeamColour!.value.setRGB(1.6, 0.3, 0.15).multiplyScalar(scene.bounce * (1 + 0.15 * flicker(animT, 16, 27, 43)))
  shipPaint.uniforms.uEdgeGlint!.value = scene.edge

  skyUniforms.uNebula!.value = scene.nebula
  skyUniforms.uStars!.value = scene.stars
  skyUniforms.uRing!.value = scene.ring
  skyUniforms.uPlanet!.value.set(shot.px, shot.py, shot.pr)
  skyUniforms.uSun!.value.set(shot.sx, shot.sy, scene.sun)
  // The planet is lit from the sun's side of the frame.
  skyUniforms.uPlanetLight!.value.set(shot.sx - shot.px, shot.sy - shot.py, 0.45).normalize()
}

// ---------------------------------------------------------------------------
// Rendering.

const glCanvas = document.createElement('canvas')
// Alpha, for the layered formats: the ship's layer is painted on transparency.
const renderer = new THREE.WebGLRenderer({
  canvas: glCanvas, antialias: false, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true,
})
renderer.setPixelRatio(1)
renderer.autoClear = false

/** Painters are big -- a dozen full-frame targets -- so only the last two
 *  sizes are kept. */
const painters = new Map<string, Painter>()
function painterFor(w: number, h: number): Painter {
  const key = `${w}x${h}`
  let painter = painters.get(key)
  if (painter === undefined) {
    painter = createPainter(w, h)
    painters.set(key, painter)
    while (painters.size > 2) {
      const [oldest, stale] = painters.entries().next().value!
      stale.dispose()
      painters.delete(oldest)
    }
  }
  return painter
}

/** The last painting, kept so the wordmark can be moved without repainting. */
const painting = document.createElement('canvas')
const paintingContext = painting.getContext('2d', { willReadFrequently: true })!

const display = document.createElement('canvas')
const displayContext = display.getContext('2d')!

// The hull mask: the ship group alone, flat white, through the same camera.
const maskScene = new THREE.Scene()
maskScene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff })
let maskTarget: THREE.WebGLRenderTarget | null = null

type Bounds = { x0: number; y0: number; x1: number; y1: number }

interface HullMask {
  w: number
  h: number
  /** One byte per pixel, top row first: 1 where the hull is. */
  bits: Uint8Array
  /** Summed-area table of `bits`, (w + 1) x (h + 1), so any box can be tested
   *  for hull in four reads. */
  sums: Uint32Array
  /** The hull's bounds as fractions of the frame, or null if it is not in
   *  shot at all. */
  bounds: Bounds | null
}
let mask: HullMask | null = null
/** The hull's mean brightness in the last painting, 0 to 1. */
let hullLight: number | null = null

function measureHull(w: number, h: number): HullMask {
  const mw = Math.max(64, Math.round(w / 3))
  const mh = Math.max(32, Math.round(h / 3))
  if (maskTarget === null || maskTarget.width !== mw || maskTarget.height !== mh) {
    maskTarget?.dispose()
    maskTarget = new THREE.WebGLRenderTarget(mw, mh)
  }
  maskScene.add(ship.group)
  renderer.setRenderTarget(maskTarget)
  renderer.setClearColor(0x000000, 0)
  renderer.clear(true, true, true)
  renderer.render(maskScene, camera)
  paintScene.add(ship.group)

  const pixels = new Uint8Array(mw * mh * 4)
  renderer.readRenderTargetPixels(maskTarget, 0, 0, mw, mh, pixels)
  const bits = new Uint8Array(mw * mh)
  const sums = new Uint32Array((mw + 1) * (mh + 1))
  let x0 = mw
  let y0 = mh
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < mh; y++) {
    // GL rows run bottom up; the mask runs top down, like the canvas.
    const row = (mh - 1 - y) * mw
    let run = 0
    for (let x = 0; x < mw; x++) {
      const on = pixels[(row + x) * 4]! > 127 ? 1 : 0
      bits[y * mw + x] = on
      run += on
      sums[(y + 1) * (mw + 1) + x + 1] = sums[y * (mw + 1) + x + 1]! + run
      if (on === 1) {
        x0 = Math.min(x0, x)
        y0 = Math.min(y0, y)
        x1 = Math.max(x1, x)
        y1 = Math.max(y1, y)
      }
    }
  }
  return {
    w: mw, h: mh, bits, sums,
    bounds: x1 < 0 ? null : { x0: x0 / mw, y0: y0 / mh, x1: (x1 + 1) / mw, y1: (y1 + 1) / mh },
  }
}

/** The hull's mean brightness in the painting, through its mask. */
function measureHullLight(m: HullMask): number | null {
  const small = document.createElement('canvas')
  small.width = m.w
  small.height = m.h
  const ctx = small.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(painting, 0, 0, m.w, m.h)
  const data = ctx.getImageData(0, 0, m.w, m.h).data
  let sum = 0
  let count = 0
  for (let i = 0; i < m.bits.length; i++) {
    if (m.bits[i] === 0) continue
    sum += (0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!) / 255
    count++
  }
  return count === 0 ? null : sum / count
}

/**
 * Below this the hull reads as a dark lump rather than an amber hauler.
 * Measured on 2026-10-19: every format's default lands between 0.30 (the
 * header, a small hull seen from behind) and 0.47; the key swung round behind
 * the ship, or turned down to 0.7, gives 0.20 to 0.26.
 */
const HULL_TOO_DARK = 0.28

/** Hull pixels inside a box given in frame fractions. */
function hullIn(m: HullMask, x0: number, y0: number, x1: number, y1: number): number {
  const ax = Math.max(0, Math.min(m.w, Math.floor(x0 * m.w)))
  const ay = Math.max(0, Math.min(m.h, Math.floor(y0 * m.h)))
  const bx = Math.max(0, Math.min(m.w, Math.ceil(x1 * m.w)))
  const by = Math.max(0, Math.min(m.h, Math.ceil(y1 * m.h)))
  const at = (x: number, y: number): number => m.sums[y * (m.w + 1) + x]!
  return at(bx, by) - at(ax, by) - at(bx, ay) + at(ax, ay)
}

/** The frame a format's wordmark is placed in, in output pixels: the art
 *  window on the box, the whole picture otherwise. */
function frameOf(f: Format): Rect {
  return f.kind === 'box' ? ART : { x: 0, y: 0, w: f.w, h: f.h }
}

// ---------------------------------------------------------------------------
// The wordmark.

/** The wordmark's height over its width, from the baked masters. */
let markAspect = 0.46

/** Bakes finished, by width in art pixels; a bake still running is null. */
const markArt = new Map<number, HTMLCanvasElement | null>()
function markArtFor(n: number): HTMLCanvasElement | null {
  if (!markArt.has(n)) {
    markArt.set(n, null)
    void bakeWordmark(n).then((art) => {
      markArt.set(n, art)
      compose()
    })
  }
  return markArt.get(n)!
}

/**
 * A format's tagline (`Format.tagline`) under the wordmark: the cockpit's
 * dot-matrix font in its amber, as wide as most of the wordmark, every dot on
 * whole pixels.
 */
const TAGLINE_WIDTH = 0.85
const TAGLINE_COLOUR = '#ffb347'

function layoutTagline(text: string, markW: number): { pitch: number; dot: number; w: number; h: number; gap: number } {
  const columns = text.length * (GLYPH_WIDTH + 1) - 1
  const pitch = Math.max(2, Math.floor((TAGLINE_WIDTH * markW) / columns))
  const dot = Math.max(1, Math.round(pitch * 0.75))
  return { pitch, dot, w: columns * pitch - (pitch - dot), h: (GLYPH_HEIGHT - 1) * pitch + dot, gap: 2 * pitch }
}

function drawTagline(ctx: CanvasRenderingContext2D, text: string, x0: number, y0: number, pitch: number, dot: number): void {
  const advance = (GLYPH_WIDTH + 1) * pitch
  const shadow = Math.max(1, Math.round(dot / 4))
  for (const [ink, off] of [['rgba(0, 0, 0, 0.85)', shadow], [TAGLINE_COLOUR, 0]] as const) {
    ctx.fillStyle = ink
    ;[...text].forEach((ch, i) => {
      for (const [x, y] of glyph(ch)) ctx.fillRect(x0 + i * advance + x * pitch + off, y0 + y * pitch + off, dot, dot)
    })
  }
}

/**
 * Where the wordmark goes, in output pixels: a whole number of art pixels at a
 * whole zoom, its top left on a whole pixel. Size and place are rounded HERE,
 * once, so the check and the drawing agree to the pixel.
 *
 * `rect` is the whole title -- the wordmark and any tagline under it, centred
 * together on the logo's point -- so the shade, the hull check and the frame
 * check all cover the tagline too. `mark` is the wordmark alone.
 */
function layoutMark(f: Format, logo: Logo): { rect: Rect; mark: Rect; n: number; zoom: number } {
  const frame = frameOf(f)
  const zoom = Math.max(1, Math.round(mark.lpx))
  const n = Math.max(24, Math.round((logo.lsize * frame.w) / zoom))
  const w = n * zoom
  const h = Math.max(1, Math.round(n * markAspect)) * zoom
  const line = f.tagline === undefined ? null : layoutTagline(f.tagline, w)
  const total = line === null ? h : h + line.gap + line.h
  const x = Math.round(frame.x + logo.lx * frame.w - w / 2)
  const y = Math.round(frame.y + logo.ly * frame.h - total / 2)
  return { rect: { x, y, w, h: total }, mark: { x, y, w, h }, n, zoom }
}

function titleOf(f: Format, logo: Logo | null): Title | null {
  if (logo === null) return null
  const { rect, mark: at, n, zoom } = layoutMark(f, logo)
  const tagline = f.tagline
  return {
    rect,
    draw: (ctx) => {
      const art = markArtFor(n)
      if (art !== null) drawWordmark(ctx, art, at.x, at.y, zoom)
      if (tagline !== undefined) {
        const line = layoutTagline(tagline, at.w)
        drawTagline(ctx, tagline, Math.round(at.x + (at.w - line.w) / 2), at.y + at.h + line.gap, line.pitch, line.dot)
      }
    },
  }
}

/** The wordmark's box in frame fractions. */
function logoBox(f: Format, logo: Logo): Bounds {
  const frame = frameOf(f)
  const { rect } = layoutMark(f, logo)
  return {
    x0: (rect.x - frame.x) / frame.w, y0: (rect.y - frame.y) / frame.h,
    x1: (rect.x + rect.w - frame.x) / frame.w, y1: (rect.y + rect.h - frame.y) / frame.h,
  }
}

/** Clearance kept round the wordmark, past its shadow, in frame heights. */
const LOGO_CLEARANCE = 0.02
/** How close the wordmark may come to the frame's edge. */
const LOGO_INSET = 0.02

function logoTouchesHull(f: Format, logo: Logo, m: HullMask): boolean {
  const b = logoBox(f, logo)
  const frame = frameOf(f)
  const padY = LOGO_CLEARANCE
  const padX = (LOGO_CLEARANCE * frame.h) / frame.w
  return hullIn(m, b.x0 - padX, b.y0 - padY, b.x1 + padX, b.y1 + padY) > 0
}

// ---------------------------------------------------------------------------
// Checks.

/** The part of the painting a web card shows at a given width: all of its
 *  height, and the middle of its width. */
function siteCrop(site: Site, cardW: number): Bounds {
  const inset = (site.width - cardW) / 2 / site.width
  return { x0: inset, y0: 0, x1: 1 - inset, y1: 1 }
}

/** The page's own wordmark and badges on a card of a given width, as
 *  fractions of the painting. */
function siteMarks(site: Site, cardW: number): { name: string; box: Bounds }[] {
  const offset = (site.width - cardW) / 2
  const fx = (x: number): number => (x + offset) / site.width
  const fy = (y: number): number => y / site.height
  const { logo, badges } = site
  const badgeX = cardW - badges.right - badges.w
  const badgeY = site.height - badges.bottom - badges.h
  return [
    { name: 'wordmark', box: { x0: fx(logo.x), y0: fy(logo.y), x1: fx(logo.x + logo.w), y1: fy(logo.y + logo.h) } },
    { name: 'store badges', box: { x0: fx(badgeX), y0: fy(badgeY), x1: fx(badgeX + badges.w), y1: fy(badgeY + badges.h) } },
  ]
}

/** Is a layer of a layered format being rendered on its own, and which. */
function activeLayer(): 'bg' | 'fg' | null {
  if (format.layers === undefined) return null
  return layerQuery === 'bg' || layerQuery === 'fg' ? layerQuery : layerOverride
}
let layerOverride: 'bg' | 'fg' | null = null

/** Everything wrong with the current format, in words. Empty means it may be
 *  exported. */
function check(): string[] {
  const problems: string[] = []
  if (format.kind === 'wordmark') return problems
  if (format.kind === 'plate' || activeLayer() === 'bg' || mask === null) return problemsWithLogoBounds(problems)
  const b = mask.bounds
  if (b === null) {
    problems.push('the hull is out of shot')
    return problems
  }
  const edge = 1 / Math.min(mask.w, mask.h)
  // On a web card the edge that matters is the narrowest crop's.
  const view = format.site !== undefined ? siteCrop(format.site, format.site.minW) : { x0: 0, y0: 0, x1: 1, y1: 1 }
  if (b.x0 <= view.x0 + edge || b.y0 <= view.y0 + edge || b.x1 >= view.x1 - edge || b.y1 >= view.y1 - edge) {
    problems.push(format.site !== undefined ? `the hull runs off a ${format.site.minW}px card` : 'the hull runs off the edge')
  }
  if (format.safe !== undefined) {
    const sx = (1 - format.safe.w) / 2
    const sy = (1 - format.safe.h) / 2
    if (b.x0 < sx || b.y0 < sy || b.x1 > 1 - sx || b.y1 > 1 - sy) {
      problems.push("the hull leaves the hero's safe area")
    }
  }
  if (format.site !== undefined) {
    const site = format.site
    const padY = LOGO_CLEARANCE
    const padX = (LOGO_CLEARANCE * format.h) / format.w
    const hit = new Map<string, number>()
    for (let cardW = site.minW; cardW <= site.maxW; cardW += 2) {
      for (const { name, box: m } of siteMarks(site, cardW)) {
        if (hit.has(name)) continue
        if (hullIn(mask, m.x0 - padX, m.y0 - padY, m.x1 + padX, m.y1 + padY) > 0) hit.set(name, cardW)
      }
    }
    for (const [name, cardW] of hit) problems.push(`the hull is under the page's ${name} on a ${cardW}px card`)
  }
  const logo = logoOf(format)
  if (logo !== null && logoTouchesHull(format, logo, mask)) problems.push('the wordmark is over the hull')
  return problemsWithLogoBounds(problems)
}

function problemsWithLogoBounds(problems: string[]): string[] {
  const logo = logoOf(format)
  if (logo === null) return problems
  const b = logoBox(format, logo)
  if (b.x0 < LOGO_INSET || b.y0 < LOGO_INSET || b.x1 > 1 - LOGO_INSET || b.y1 > 1 - LOGO_INSET) {
    problems.push('the wordmark runs off the frame')
  }
  return problems
}

/** Things worth knowing that do not stop an export. */
function warnings(): string[] {
  const out: string[] = []
  if (hullLight !== null && hullLight < HULL_TOO_DARK && format.kind !== 'plate' && activeLayer() !== 'bg') {
    out.push(`the hull is dark (${hullLight.toFixed(2)}): raise "key" or "exposure"`)
  }
  return out
}

/**
 * Moves the wordmark to the nearest place it fits clear of the hull, shrinking
 * it only if it fits nowhere at its size. False if it fits nowhere at all.
 */
function findRoom(): boolean {
  const logo = logoOf(format)
  if (logo === null) return true
  const m = mask
  const best = { cost: Infinity, lx: logo.lx, ly: logo.ly, lsize: logo.lsize }
  for (let shrink = 1; shrink >= 0.6; shrink -= 0.05) {
    const lsize = logo.lsize * shrink
    for (let ly = 0; ly <= 1; ly += 0.01) {
      for (let lx = 0; lx <= 1; lx += 0.01) {
        const candidate = { lx, ly, lsize }
        const b = logoBox(format, candidate)
        if (b.x0 < LOGO_INSET || b.y0 < LOGO_INSET || b.x1 > 1 - LOGO_INSET || b.y1 > 1 - LOGO_INSET) continue
        if (m !== null && format.kind !== 'plate' && logoTouchesHull(format, candidate, m)) continue
        const cost = Math.hypot(lx - logo.lx, ly - logo.ly) + (1 - shrink) * 2
        if (cost < best.cost) Object.assign(best, { cost, lx, ly, lsize })
      }
    }
    if (best.cost < Infinity) break
  }
  if (best.cost === Infinity) return false
  logo.lx = Number(best.lx.toFixed(3))
  logo.ly = Number(best.ly.toFixed(3))
  logo.lsize = Number(best.lsize.toFixed(3))
  return true
}

// ---------------------------------------------------------------------------
// Painting and composing.

function renderPainting(scale: number): void {
  if (format.kind === 'wordmark') {
    mask = null
    hullLight = null
    compose()
    return
  }
  const art = artSize(format, ART)
  const w = Math.round(art.w * scale)
  const h = Math.round(art.h * scale)
  const shot = shotOf(format)
  const scene = sceneOf(format)
  renderer.setSize(w, h, false)
  skyUniforms.uRes!.value.set(w, h)
  skyUniforms.uPixel!.value = 1 / (format.kind === 'box' ? ART.h : format.h)
  applyUniforms(shot, scene)
  place(scene)
  aimCamera(shot, w / h)

  const layer = activeLayer()
  const skyOnly = format.kind === 'plate' || layer === 'bg'
  ship.group.visible = !skyOnly
  rock!.visible = !skyOnly
  for (const object of effects) object.visible = !skyOnly
  sky.visible = layer !== 'fg'

  const painter = painterFor(w, h)
  renderer.setRenderTarget(painter.scene)
  renderer.setClearColor(0x000000, 0)
  renderer.clear(true, true, true)
  renderer.render(paintScene, camera)
  renderer.setRenderTarget(painter.light)
  renderer.clear(true, true, true)
  renderer.render(lightScene, camera)
  // Brush size follows the frame's height, with a floor so the strip formats
  // are still painted rather than merely filtered.
  painter.render(renderer, post, Math.max(h, 1100 * scale) / 1800, skyUniforms, layer === 'fg')

  painting.width = w
  painting.height = h
  paintingContext.clearRect(0, 0, w, h)
  paintingContext.drawImage(glCanvas, 0, 0)
  mask = skyOnly ? null : measureHull(w, h)
  hullLight = mask === null ? null : measureHullLight(mask)
  sky.visible = true
  compose()
}

/** The format's picture from the last painting: cheap, so a wordmark drag
 *  recomposes without repainting. */
function compose(): void {
  const logo = logoOf(format)
  const title = titleOf(format, logo)
  if (format.kind === 'wordmark') {
    const zoom = format.zoom ?? 1
    const n = Math.round(format.w / zoom)
    const art = markArtFor(n)
    display.width = format.w
    display.height = Math.max(1, Math.round(n * markAspect)) * zoom
    displayContext.clearRect(0, 0, display.width, display.height)
    if (art !== null) {
      displayContext.imageSmoothingEnabled = false
      displayContext.drawImage(art, 0, 0, art.width * zoom, art.height * zoom)
    }
  } else if (format.kind === 'box') {
    display.width = BOX_W
    display.height = BOX_H
    drawBox(displayContext, painting, title, box)
  } else {
    display.width = format.w
    display.height = format.h
    displayContext.clearRect(0, 0, format.w, format.h)
    drawFramed(displayContext, painting, format.w, format.h, title, box.titleShade)
  }
  const problems = check()
  if (title !== null && problems.some((p) => p.startsWith('the wordmark'))) markConflict(displayContext, title.rect)
  // A web card shows how the page will sit on it -- never in an export.
  if (format.site !== undefined && !bare && activeLayer() === null) {
    drawSite(displayContext, format.site, format.w / format.site.width)
  }
  report(problems, warnings())
  fit()
}

/**
 * The page's own furniture over a card painting, for the lab only: the
 * wordmark and badge placeholders as the widest card has them, the narrowest
 * card's crop as dashed lines, and its wordmark and badges as outlines.
 */
function drawSite(ctx: CanvasRenderingContext2D, site: Site, k: number): void {
  const toPx = (b: Bounds): Rect => ({
    x: Math.round(b.x0 * site.width * k), y: Math.round(b.y0 * site.height * k),
    w: (b.x1 - b.x0) * site.width * k, h: (b.y1 - b.y0) * site.height * k,
  })
  ctx.save()
  const widest = siteMarks(site, site.maxW)
  // The page's wordmark: 240 art pixels at one per CSS pixel, so `k` device
  // pixels each here.
  const logoAt = toPx(widest[0]!.box)
  const art = markArtFor(site.logo.w)
  if (art !== null) drawWordmark(ctx, art, logoAt.x, logoAt.y, k)
  const badges = toPx(widest[1]!.box)
  const badgeW = (badges.w - 12 * k) / 2
  ctx.fillStyle = 'rgba(0, 0, 0, 0.75)'
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'
  ctx.lineWidth = 2
  ctx.font = `600 ${Math.round(14 * k)}px ui-monospace, Menlo, monospace`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [i, label] of ['itch.io', 'Steam'].entries()) {
    const x = badges.x + i * (badgeW + 12 * k)
    ctx.beginPath()
    ctx.roundRect(x, badges.y, badgeW, badges.h, 8 * k)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, x + badgeW / 2, badges.y + badges.h / 2)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)'
  }
  ctx.setLineDash([10 * k, 8 * k])
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.9)'
  const crop = toPx(siteCrop(site, site.minW))
  for (const x of [crop.x, crop.x + crop.w]) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, site.height * k)
    ctx.stroke()
  }
  for (const { box: b } of siteMarks(site, site.minW)) {
    const r = toPx(b)
    ctx.strokeRect(r.x, r.y, r.w, r.h)
  }
  ctx.restore()
}

/**
 * Fits the display to the window at a whole number of screen pixels per
 * picture pixel, drawn without smoothing, so the wordmark looks on screen the
 * way it is in the file. A picture too big to fit at one-to-one is shown at a
 * whole fraction instead; only then does the browser shrink it.
 */
function fit(): void {
  const panel = bare ? 0 : PANEL_W
  const dpr = window.devicePixelRatio || 1
  const room = { w: (window.innerWidth - panel - 48) * dpr, h: (window.innerHeight - 48) * dpr }
  const most = Math.min(room.w / display.width, room.h / display.height)
  const k = most >= 1 ? Math.min(4, Math.floor(most)) : 1 / Math.ceil(1 / most)
  display.style.width = `${(display.width * k) / dpr}px`
  display.style.height = `${(display.height * k) / dpr}px`
  display.style.imageRendering = k >= 1 ? 'pixelated' : 'auto'
  scaleNote.textContent = k >= 1 ? `shown at ${k}:1` : `shown at 1:${Math.round(1 / k)} -- save png for the real pixels`
}

const status = document.createElement('div')
const scaleNote = document.createElement('div')

function report(problems: string[], warns: string[]): void {
  if (window.boxArt !== undefined) window.boxArt.error = problems.length > 0 ? problems.join('; ') : undefined
  status.className = problems.length > 0 ? 'status bad' : warns.length > 0 ? 'status warn' : 'status'
  const ok = format.kind === 'wordmark' ? 'Wordmark only: baked at its own pixels.'
    : format.kind === 'plate' || activeLayer() === 'bg' ? 'Sky only: no hull to check.'
    : format.site !== undefined
      ? `Hull whole and clear of the page's wordmark and badges on every card from ${format.site.minW} to ${format.site.maxW}px.`
      : format.logo === null ? 'Hull whole and in frame.' : 'Hull whole and clear of the wordmark.'
  const lines = problems.length > 0 ? [`Not exportable: ${problems.join('; ')}.`] : [ok]
  for (const w of warns) lines.push(`Note: ${w}.`)
  status.textContent = lines.join(' ')
}

let previewTimer = 0
let fullTimer = 0

function schedule(): void {
  saveSoon()
  window.clearTimeout(previewTimer)
  window.clearTimeout(fullTimer)
  status.className = 'status'
  status.textContent = 'painting…'
  previewTimer = window.setTimeout(() => {
    renderPainting(0.5)
    fullTimer = window.setTimeout(() => renderPainting(1), 450)
  }, 16)
}

function recompose(): void {
  saveSoon()
  compose()
}

// ---------------------------------------------------------------------------
// Dragging the wordmark.

/** A pointer's position in the format's wordmark frame, as fractions. */
function toFrame(event: PointerEvent | WheelEvent): { x: number; y: number } {
  const rect = display.getBoundingClientRect()
  const u = ((event.clientX - rect.left) / rect.width) * display.width
  const v = ((event.clientY - rect.top) / rect.height) * display.height
  const frame = frameOf(format)
  return { x: (u - frame.x) / frame.w, y: (v - frame.y) / frame.h }
}

function overLogo(at: { x: number; y: number }): boolean {
  const logo = logoOf(format)
  if (logo === null) return false
  const b = logoBox(format, logo)
  return at.x >= b.x0 && at.x <= b.x1 && at.y >= b.y0 && at.y <= b.y1
}

let drag: { dx: number; dy: number } | null = null
display.addEventListener('pointerdown', (event) => {
  const at = toFrame(event)
  const logo = logoOf(format)
  if (logo === null || !overLogo(at)) return
  drag = { dx: at.x - logo.lx, dy: at.y - logo.ly }
  display.setPointerCapture(event.pointerId)
})
display.addEventListener('pointermove', (event) => {
  const at = toFrame(event)
  display.style.cursor = drag !== null ? 'grabbing' : overLogo(at) ? 'grab' : 'default'
  const logo = logoOf(format)
  if (drag === null || logo === null) return
  logo.lx = Number((at.x - drag.dx).toFixed(3))
  logo.ly = Number((at.y - drag.dy).toFixed(3))
  syncInputs()
  recompose()
})
display.addEventListener('pointerup', () => { drag = null })
display.addEventListener('wheel', (event) => {
  const logo = logoOf(format)
  if (logo === null || !overLogo(toFrame(event))) return
  event.preventDefault()
  logo.lsize = Number(Math.min(1, Math.max(0.1, logo.lsize * Math.exp(-event.deltaY * 0.001))).toFixed(3))
  syncInputs()
  recompose()
}, { passive: false })

// ---------------------------------------------------------------------------
// The panel.

const PANEL_W = 320

interface Slider {
  group: string
  key: string
  label: string
  min: number
  max: number
  step: number
  target: () => Record<string, number> | null
  /** Moving it needs a repaint; the wordmark's dials only recompose. */
  repaint: boolean
}

const asRecord = <T>(value: T): Record<string, number> => value as unknown as Record<string, number>
const shotTarget = (): Record<string, number> => asRecord(shotOf(format))
const sceneTarget = (): Record<string, number> => asRecord(sceneOf(format))
const logoTarget = (): Record<string, number> | null => {
  const logo = logoOf(format)
  return logo === null ? null : asRecord(logo)
}
const postTarget = (): Record<string, number> => asRecord(post)
const boxTarget = (): Record<string, number> => asRecord(box)
const markTarget = (): Record<string, number> => asRecord(mark)

const s = (
  group: string, key: string, label: string, min: number, max: number, step: number,
  target: Slider['target'], repaint = true,
): Slider => ({ group, key, label, min, max, step, target, repaint })

const SLIDERS: Slider[] = [
  s('Wordmark', 'lx', 'across', 0, 1, 0.005, logoTarget, false),
  s('Wordmark', 'ly', 'down', 0, 1, 0.005, logoTarget, false),
  s('Wordmark', 'lsize', 'size', 0.1, 1, 0.005, logoTarget, false),
  s('Wordmark', 'lpx', 'pixel', 1, 6, 1, markTarget, false),
  s('Wordmark', 'titleShade', 'shade', 0, 1, 0.01, boxTarget, false),
  s('Camera', 'az', 'orbit', -180, 180, 1, shotTarget),
  s('Camera', 'el', 'height', -30, 85, 1, shotTarget),
  s('Camera', 'dist', 'distance', 6, 50, 0.1, shotTarget),
  s('Camera', 'fov', 'lens', 14, 80, 1, shotTarget),
  s('Camera', 'roll', 'tilt', -35, 35, 1, shotTarget),
  s('Camera', 'tx', 'aim x', -12, 12, 0.1, shotTarget),
  s('Camera', 'ty', 'aim y', -8, 10, 0.1, shotTarget),
  s('Camera', 'tz', 'aim z', -10, 16, 0.1, shotTarget),
  s('Ship', 'bank', 'bank', -45, 45, 1, sceneTarget),
  s('Ship', 'pitch', 'pitch', -30, 30, 1, sceneTarget),
  s('Ship', 'yaw', 'heading', -90, 90, 1, sceneTarget),
  s('Ship', 'flames', 'flames', 0, 2, 0.05, sceneTarget),
  s('Rock', 'rx', 'x', -14, 14, 0.1, sceneTarget),
  s('Rock', 'ry', 'y', -6, 10, 0.1, sceneTarget),
  s('Rock', 'rz', 'z', 2, 24, 0.1, sceneTarget),
  s('Rock', 'rsize', 'size', 1, 8, 0.1, sceneTarget),
  s('Rock', 'rseed', 'seed', 1, 9999, 1, sceneTarget),
  s('Rock', 'sparks', 'sparks', 0, 3, 0.05, sceneTarget),
  s('Light (follows the camera)', 'keyAz', 'key side', -180, 180, 1, sceneTarget),
  s('Light (follows the camera)', 'keyEl', 'key height', -20, 90, 1, sceneTarget),
  s('Light (follows the camera)', 'key', 'key', 0, 2, 0.01, sceneTarget),
  s('Light (follows the camera)', 'rimAz', 'rim side', -180, 180, 1, sceneTarget),
  s('Light (follows the camera)', 'rimEl', 'rim height', -40, 90, 1, sceneTarget),
  s('Light (follows the camera)', 'rim', 'rim', 0, 2.5, 0.01, sceneTarget),
  s('Light (follows the camera)', 'spec', 'gloss', 0, 4, 0.05, sceneTarget),
  s('Light (follows the camera)', 'edge', 'edge glint', 0, 3, 0.05, sceneTarget),
  s('Light (follows the camera)', 'bands', 'hard shade', 0, 1, 0.01, sceneTarget),
  s('Light (follows the camera)', 'bounce', 'beam light', 0, 3, 0.05, sceneTarget),
  s('Sky', 'nebula', 'nebula', 0, 2, 0.01, sceneTarget),
  s('Sky', 'stars', 'stars', 0, 2, 0.01, sceneTarget),
  s('Sky', 'sun', 'sun', 0, 2, 0.01, sceneTarget),
  s('Sky', 'ring', 'ring', 0, 1, 0.01, sceneTarget),
  s('Sky', 'sx', 'sun x', -2, 2, 0.005, shotTarget),
  s('Sky', 'sy', 'sun y', -0.5, 0.5, 0.005, shotTarget),
  s('Sky', 'px', 'planet x', -2, 2, 0.005, shotTarget),
  s('Sky', 'py', 'planet y', -1.5, 0.6, 0.005, shotTarget),
  s('Sky', 'pr', 'planet size', 0, 1, 0.005, shotTarget),
  s('Paint (all formats)', 'brush', 'brush', 0, 14, 0.5, postTarget),
  s('Paint (all formats)', 'sharpness', 'stroke edge', 1, 18, 0.5, postTarget),
  s('Paint (all formats)', 'bloom', 'glow', 0, 3, 0.05, postTarget),
  s('Paint (all formats)', 'exposure', 'exposure', 0.4, 2.5, 0.01, postTarget),
  s('Paint (all formats)', 'saturation', 'saturation', 0, 2, 0.01, postTarget),
  s('Paint (all formats)', 'contrast', 'contrast', 0.6, 1.6, 0.01, postTarget),
  s('Paint (all formats)', 'grain', 'grain', 0, 2, 0.05, postTarget),
  s('Paint (all formats)', 'canvas', 'canvas', 0, 2, 0.05, postTarget),
  s('Paint (all formats)', 'vignette', 'vignette', 0, 1, 0.01, postTarget),
  s('Paint (all formats)', 'age', 'shop window', 0, 1, 0.01, postTarget),
  s('Box', 'wear', 'wear', 0, 1, 0.01, boxTarget, false),
  s('Box', 'gloss', 'laminate', 0, 1, 0.01, boxTarget, false),
]

interface Row {
  row: HTMLElement
  input: HTMLInputElement
  value: HTMLSpanElement
  slider: Slider
}
const rows: Row[] = []
const groupHeadings = new Map<string, HTMLElement[]>()
let strapInput: HTMLInputElement | null = null

/** A slider's number as the panel shows it: no float noise past the step. */
const shown = (n: number): string => String(Number(n.toFixed(3)))

/** Which slider groups mean anything for the current format. */
function groupApplies(group: string): boolean {
  if (format.kind === 'wordmark') return false
  if (group === 'Wordmark') return logoOf(format) !== null
  if (group === 'Box') return format.kind === 'box'
  return true
}

/** Points every slider at the current format's numbers, and hides the ones
 *  that do not apply to it. */
function syncInputs(): void {
  for (const { row, input, value, slider } of rows) {
    const target = slider.target()
    row.style.display = target !== null && groupApplies(slider.group) ? '' : 'none'
    if (target === null) continue
    input.value = String(target[slider.key])
    value.textContent = shown(target[slider.key]!)
  }
  for (const [group, members] of groupHeadings) {
    for (const el of members) el.style.display = groupApplies(group) ? '' : 'none'
  }
  if (strapInput !== null) strapInput.value = box.strap
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const el = document.createElement('button')
  el.textContent = label
  el.addEventListener('click', onClick)
  return el
}

function download(name: string, href: string): void {
  const link = document.createElement('a')
  link.download = name
  link.href = href
  link.click()
}

function buildPanel(): HTMLElement {
  const panel = document.createElement('aside')
  panel.style.width = `${PANEL_W}px`

  const formatButtons: HTMLButtonElement[] = []
  for (const group of ['Box', 'Steam store', 'Steam library', 'itch.io', 'YouTube', 'HIGH homepage'] as const) {
    const heading = document.createElement('h2')
    heading.textContent = group
    const list = document.createElement('div')
    list.className = 'row'
    for (const f of FORMATS.filter((x) => x.group === group)) {
      const el = button(f.label, () => {
        format = f
        layerOverride = null
        for (const other of formatButtons) other.classList.toggle('on', other === el)
        syncInputs()
        schedule()
      })
      el.classList.toggle('on', f === format)
      formatButtons.push(el)
      list.append(el)
    }
    panel.append(heading, list)
  }

  const actions = document.createElement('div')
  actions.className = 'row'
  actions.style.marginTop = '14px'
  actions.append(
    button('heroic shot', () => {
      Object.assign(sceneOf(format), SCENE_DEFAULTS, format.scene)
      Object.assign(shotOf(format), HEROIC_SHOT, format.shot)
      syncInputs()
      schedule()
    }),
    button("game's camera", () => {
      Object.assign(sceneOf(format), GAME_SCENE)
      Object.assign(shotOf(format), GAME_SHOT)
      syncInputs()
      schedule()
    }),
    button('find room', () => {
      if (!findRoom()) {
        status.className = 'status bad'
        status.textContent = 'No room for the wordmark at any size: reframe the shot.'
        return
      }
      syncInputs()
      recompose()
    }),
    button('save png', () => download(format.file, display.toDataURL('image/png'))),
    button('save layers', () => {
      if (format.layers === undefined) {
        status.textContent = 'Only the HIGH card has layers.'
        return
      }
      for (const layer of ['bg', 'fg'] as const) {
        layerOverride = layer
        renderPainting(1)
        download(format.layers[layer], display.toDataURL('image/png'))
      }
      layerOverride = null
      renderPainting(1)
    }),
  )
  panel.append(actions)

  // Settings for every format at once, to hand over or keep.
  const settings = document.createElement('div')
  settings.className = 'row'
  const loader = document.createElement('input')
  loader.type = 'file'
  loader.accept = 'application/json,.json'
  loader.style.display = 'none'
  loader.addEventListener('change', () => {
    const file = loader.files?.[0]
    if (file === undefined) return
    void file.text().then((text) => {
      try {
        applySettings(JSON.parse(text) as Partial<Settings>)
        syncInputs()
        schedule()
        status.textContent = `Loaded ${file.name}.`
      } catch (error) {
        status.className = 'status bad'
        status.textContent = `Could not read ${file.name}: ${error instanceof Error ? error.message : String(error)}`
      }
    })
    loader.value = ''
  })
  settings.append(
    button('copy all settings', () => {
      void navigator.clipboard.writeText(JSON.stringify(collectSettings(), null, 2)).then(
        () => { status.textContent = 'Every format\'s settings are on the clipboard, as JSON.' },
        () => { status.textContent = 'The clipboard refused: use "save settings" instead.' },
      )
    }),
    button('save settings', () => {
      const blob = new Blob([JSON.stringify(collectSettings(), null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      download('box-art-settings.json', url)
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }),
    button('load settings', () => loader.click()),
    button('reset all', () => {
      if (!window.confirm('Reset every format to its defaults?')) return
      try { localStorage.removeItem(STORAGE_KEY) } catch { /* nothing kept */ }
      saved = null
      shots.clear()
      scenes.clear()
      logos.clear()
      Object.assign(post, POST_DEFAULTS)
      Object.assign(box, BOX_DEFAULTS)
      Object.assign(mark, MARK_DEFAULTS)
      syncInputs()
      schedule()
    }),
    loader,
  )
  panel.append(settings, status, scaleNote)
  status.className = 'status'
  scaleNote.className = 'help'

  const help = document.createElement('p')
  help.className = 'help'
  help.textContent = 'Drag the wordmark on the picture; scroll over it to resize. Settings are kept in this browser.'
  panel.append(help)

  let group = ''
  for (const slider of SLIDERS) {
    if (slider.group !== group) {
      group = slider.group
      const heading = document.createElement('h2')
      heading.textContent = group
      panel.append(heading)
      const members: HTMLElement[] = [heading]
      if (group === 'Box') {
        const strap = document.createElement('input')
        strap.type = 'text'
        strap.value = box.strap
        strap.addEventListener('input', () => { box.strap = strap.value; recompose() })
        panel.append(strap)
        members.push(strap)
        strapInput = strap
      }
      groupHeadings.set(group, members)
    }
    const row = document.createElement('label')
    const name = document.createElement('span')
    name.textContent = slider.label
    const input = document.createElement('input')
    input.type = 'range'
    input.min = String(slider.min)
    input.max = String(slider.max)
    input.step = String(slider.step)
    const value = document.createElement('span')
    value.className = 'value'
    input.addEventListener('input', () => {
      const target = slider.target()
      if (target === null) return
      target[slider.key] = Number(input.value)
      value.textContent = shown(Number(input.value))
      if (slider.repaint) schedule()
      else recompose()
    })
    row.append(name, input, value)
    panel.append(row)
    rows.push({ row, input, value, slider })
  }
  syncInputs()
  return panel
}

// ---------------------------------------------------------------------------

async function boot(): Promise<void> {
  window.boxArt = {
    ready: false,
    png: () => display.toDataURL('image/png'),
    frame: (t: number) => { animT = t; renderPainting(1); return display.toDataURL('image/png') },
    formats: FORMATS.map((f) => ({ id: f.id, file: f.file, ...(f.layers === undefined ? {} : { layers: f.layers }) })),
    layout: () => {
      const logo = logoOf(format)
      return { hull: mask?.bounds ?? null, logo: logo === null ? null : logoBox(format, logo), hullLight }
    },
  }
  const stage = document.createElement('main')
  stage.append(display)
  document.body.append(stage)
  if (!bare) document.body.append(buildPanel())
  window.addEventListener('resize', fit)
  markAspect = await wordmarkAspect()
  // The wordmark this format needs is baked before the first picture, so an
  // export never captures a frame drawn before its wordmark arrived.
  const logo = logoOf(format)
  if (logo !== null) markArt.set(layoutMark(format, logo).n, await bakeWordmark(layoutMark(format, logo).n))
  if (format.kind === 'wordmark') {
    const n = Math.round(format.w / (format.zoom ?? 1))
    markArt.set(n, await bakeWordmark(n))
  }
  if (format.site !== undefined) markArt.set(format.site.logo.w, await bakeWordmark(format.site.logo.w))
  renderPainting(1)
  // Ask for room only when told to: a script exporting a format checks its
  // saved placement, and must not quietly move it.
  if (query.has('findRoom')) {
    findRoom()
    compose()
  }
  window.boxArt.ready = true
}

boot().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  window.boxArt = {
    ready: true, error: message, png: () => '', formats: [], layout: () => ({ hull: null, logo: null, hullLight: null }),
  }
  document.body.append(Object.assign(document.createElement('pre'), { textContent: message }))
  throw error
})
