import {
  AlwaysDepth,
  AmbientLight,
  CanvasTexture,
  Color,
  Group,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  BufferGeometry,
  Float32BufferAttribute,
  PointsMaterial,
  Quaternion,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { type ProbeId, type Vector, kmPerAu } from '../ephemeris'
import { photoUrl } from './photos'
import { type PlanetName, NIGHT, type Stretch, launches, planetAt, planetNames, planetPath, planets, probeAt, probePath } from './paths'
import type { Point } from '../labels'
import { type Piece, loadVoyager } from '../voyager-model'
import { type Moment, type Stop, type Timeline, smooth } from './timeline'

const FOV = 24
const TAN = Math.tan((FOV * Math.PI) / 360)
const RINGS = { inner: 74658 / 60268, outer: 136775 / 60268 }
const PROBES: { id: ProbeId; flown: string; ahead: string }[] = [
  { id: 'voyager1', flown: '#ffd977', ahead: '#4f4428' },
  { id: 'voyager2', flown: '#a9d3c4', ahead: '#37423f' },
]
/** Nothing touches the very edge of the picture. */
const FILL = 0.92
/**
 * A probe has no name this close to a planet that is more than a dot, in pixels. The name fades by the place in
 * the journey, over the `fade` before that, so it is gone in time at any speed. It comes back a little further
 * out. Both are in hundredths of the screen height.
 */
const NAMELESS = { dot: 10, near: 170, light: 0.75, fade: 14, back: 4 }

export interface Label {
  id: ProbeId | PlanetName | 'Sun'
  x: number
  y: number
  visible: boolean
  /** How far the picture of it reaches around the point, in pixels. */
  reach?: number
  /** How much of the name shows, 0 to 1. Less than 1 near a planet, where it would only be in the way. */
  shown?: number
}

interface View {
  focus: Vector3
  distance: number
  azimuth: number
  elevation: number
}

const vector = (v: Vector) => new Vector3(...v)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const radians = (degrees: number) => (degrees * Math.PI) / 180
const towards = (azimuth: number, elevation: number) =>
  new Vector3(Math.cos(elevation) * Math.cos(azimuth), Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation))

/** From right ascension and declination to the ecliptic axes the positions use. */
function poleOf(name: PlanetName) {
  const [ra, dec] = planets[name].pole!.map(radians)
  const [x, y, z] = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
  const tilt = radians(23.4392911)
  return new Vector3(x, y * Math.cos(tilt) + z * Math.sin(tilt), z * Math.cos(tilt) - y * Math.sin(tilt))
}

/** Screen axes of a camera that looks from this side, with north up. */
function axes(azimuth: number, elevation: number) {
  const toCamera = towards(azimuth, elevation)
  const right = new Vector3(-Math.sin(azimuth), Math.cos(azimuth), 0)
  return { toCamera, right, up: toCamera.clone().cross(right) }
}

/** How far the photo's pole (or its Sun side) is turned on the screen of this camera. */
function rollOf(stop: Stop, azimuth: number, elevation: number) {
  const { right, up } = axes(azimuth, elevation)
  // The Sun sets the turn where the pole points at the camera.
  const mark = stop.photo.pole === undefined ? vector(planetAt(stop.planet, stop.ms)).negate() : poleOf(stop.planet)
  return Math.atan2(mark.dot(up), mark.dot(right)) - radians(stop.photo.pole ?? stop.photo.sun ?? 0)
}

/** The outline of the whole globe and its rings, in km from the planet's centre, turned like the photo. */
function outline({ photo, planet }: Stop) {
  const pole = radians(photo.pole ?? 0)
  const { radius } = planets[planet]
  const shapes = [[1, photo.squash]]
  if (photo.ringTilt) shapes.push([RINGS.outer, RINGS.outer * Math.sin(radians(photo.ringTilt))])
  return shapes.flatMap(([across, along]) =>
    Array.from({ length: 24 }, (_, i) => {
      const n = radius * across * Math.cos((i * Math.PI) / 12)
      const m = radius * along * Math.sin((i * Math.PI) / 12)
      return [m * Math.cos(pole) - n * Math.sin(pole), m * Math.sin(pole) + n * Math.cos(pole)]
    }),
  )
}

/**
 * The still camera of a flyby: as close as it can be with the whole planet in frame from start to end.
 * The wide view also keeps the probe in frame around its closest point.
 */
function stillView(stop: Stop, aspect: number, close: boolean): View {
  const { toCamera, right, up } = axes(stop.azimuth, stop.elevation)
  const origin = vector(planetAt(stop.planet, stop.ms))
  const size = planets[stop.planet].radius
  const roll = rollOf(stop, stop.azimuth, stop.elevation)
  const edge = outline(stop)
  const points: Vector3[] = []
  for (const ms of [stop.from, stop.to]) {
    const planet = vector(planetAt(stop.planet, ms)).sub(origin)
    for (const [x, y] of edge) {
      points.push(
        planet
          .clone()
          .addScaledVector(right, x * Math.cos(roll) - y * Math.sin(roll))
          .addScaledVector(up, x * Math.sin(roll) + y * Math.cos(roll)),
      )
    }
  }
  for (const share of close ? [] : [-0.6, -0.3, 0, 0.3, 0.6]) {
    const ms = stop.ms + share * (share < 0 ? stop.ms - stop.from : stop.to - stop.ms)
    points.push(vector(probeAt(stop.probe, ms)).sub(origin))
  }
  const focus = new Vector3()
  let distance = size * 20
  for (let i = 0; i < 40; i++) {
    const seen = points.map((point) => {
      const p = point.clone().sub(focus)
      const depth = Math.max(distance - p.dot(toCamera), distance * 0.05) * TAN
      return [p.dot(right) / depth / aspect, p.dot(up) / depth]
    })
    const [xs, ys] = [seen.map((p) => p[0]), seen.map((p) => p[1])]
    const [left, east, bottom, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    focus.addScaledVector(right, ((left + east) / 2) * distance * TAN * aspect).addScaledVector(up, ((bottom + top) / 2) * distance * TAN)
    distance *= mix(1, Math.max(east - left, top - bottom) / 2 / FILL, 0.6)
  }
  return { focus: focus.add(origin), distance, azimuth: stop.azimuth, elevation: stop.elevation }
}

/** Everything from the Sun to both probes, from a side where their paths part. */
function overviewAt(ms: number, progress: number, aspect: number): View {
  const both = PROBES.map(({ id }) => vector(probeAt(id, ms)))
  const focus = both[0].clone().add(both[1]).multiplyScalar(0.25)
  const reach = Math.max(1.25 * kmPerAu, focus.length(), ...both.map((p) => p.distanceTo(focus))) * 1.12
  return {
    focus,
    distance: reach / Math.sin(Math.atan(TAN * Math.min(1, aspect))),
    azimuth: radians(-13),
    elevation: radians(mix(44, 14, progress)),
  }
}

function line(stretch: Stretch, material: LineMaterial) {
  const geometry = new LineGeometry()
  geometry.setPositions(stretch.points.flat())
  const result = new Line2(geometry, material)
  result.position.set(...stretch.origin)
  result.frustumCulled = false
  return result
}

function dotTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'
  context.arc(32, 32, 30, 0, 7)
  context.fill()
  return new CanvasTexture(canvas)
}

const DOT = '#d8c9a0'

/** The photo of a flyby. It is only downloaded once the journey comes near it. */
function photoTexture(stop: Stop, small: boolean, onLoad: () => void) {
  let texture: Texture | undefined
  let asked = false
  return {
    stop,
    load() {
      if (asked) return
      asked = true
      new TextureLoader().load(photoUrl(stop.photo.file, small), (loaded) => {
        loaded.colorSpace = SRGBColorSpace
        texture = loaded
        onLoad()
      })
    },
    get texture() {
      return texture
    },
  }
}
type PhotoTexture = ReturnType<typeof photoTexture>

/** Undoes the flattening of a planet: its outline becomes a circle of radius 1 around `centre`, seen along `ray`. */
const OUTLINE = /* glsl */ `
  vec3 rounded(vec3 v, vec2 facing, float squash) {
    vec3 axis = vec3(facing, 0.0);
    return v + axis * dot(v, axis) * (1.0 / squash - 1.0);
  }
  float fromMiddle(vec3 ray, vec3 centre, float radius, vec2 facing, float squash) {
    vec3 way = normalize(rounded(ray, facing, squash));
    vec3 home = rounded(centre, facing, squash) / radius;
    return length(home - way * dot(home, way));
  }`

/**
 * A planet's own orbit runs through its middle, so half of it would come out of the face. This line ends
 * at the outline of the globe on both sides instead. The shape comes from `globe`.
 */
function orbitMaterial() {
  const material = new LineMaterial({ color: '#6f6138', linewidth: 1 })
  const shape = { centre: { value: new Vector3() }, radius: { value: 0 }, facing: { value: [1, 0] }, squash: { value: 1 }, toRay: { value: [1, 1, 1, 1] } }
  Object.assign(material.uniforms, shape)
  material.fragmentShader = material.fragmentShader.replace(
    'void main() {',
    /* glsl */ `
    uniform vec3 centre;
    uniform float radius, squash;
    uniform vec2 facing;
    uniform vec4 toRay;
    ${OUTLINE}
    void main() {
      if (radius > 0.0) {
        vec3 ray = normalize(vec3((gl_FragCoord.xy * toRay.xy - 1.0) * toRay.zw, -1.0));
        if (fromMiddle(ray, centre, radius, facing, squash) < 1.0) discard;
      }`,
  )
  return { material, shape }
}

/**
 * A planet at its real size: an almost black globe, whole and solid, with the photo laid over it. For every
 * pixel the shader works out where the line of sight meets the round surface (or the plane of the rings)
 * and gives it that depth. So a path is hidden behind the planet and inside it, and shows only where it
 * really passes in front.
 */
function globe(name: PlanetName) {
  const orbit = orbitMaterial()
  const { radius } = planets[name]
  const reach = radius * (name === 'Saturn' ? RINGS.outer * 1.01 : 1.05)
  const [dotColor, middle, edge] = [DOT, NIGHT.middle, NIGHT.edge].map((color) => new Color(color))
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      map: { value: null },
      opacity: { value: 0 },
      radius: { value: radius },
      middleColor: { value: new Color() },
      edgeColor: { value: new Color() },
      squash: { value: 1 },
      pole: { value: [1, 0] },
      facing: { value: [1, 0] },
      tilt: { value: 0 },
      rings: { value: [RINGS.inner * radius, RINGS.outer * radius] },
      photoSize: { value: [1, 1] },
      photoCentre: { value: [0, 0] },
      photoRadius: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 at;
      varying vec3 seen;
      varying vec3 centre;
      void main() {
        at = position.xy;
        seen = (modelViewMatrix * vec4(position, 1.0)).xyz;
        centre = modelViewMatrix[3].xyz;
        gl_Position = projectionMatrix * vec4(seen, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform mat4 projectionMatrix;
      uniform vec3 middleColor, edgeColor;
      uniform float opacity, radius, squash, tilt, photoRadius;
      // The north pole in the photo, and on the screen.
      uniform vec2 pole, facing;
      uniform vec2 rings, photoSize, photoCentre;
      varying vec2 at;
      varying vec3 seen;
      varying vec3 centre;

      ${OUTLINE}

      void main() {
        vec3 ray = normalize(seen);
        vec3 way = rounded(ray, facing, squash);
        float stretch = length(way);
        float middle = dot(rounded(centre, facing, squash) / radius, way / stretch);
        float q = fromMiddle(ray, centre, radius, facing, squash);
        float solid = clamp((1.0 - q) / max(fwidth(q), 1e-6) + 0.5, 0.0, 1.0);
        float reach = (middle - sqrt(max(0.0, 1.0 - q * q))) * radius / stretch;

        if (tilt > 0.0) {
          float along = dot(at, pole);
          float across = dot(at, vec2(-pole.y, pole.x));
          float ring = length(vec2(across, along / sin(tilt)));
          if (ring > rings.x && ring < rings.y) {
            vec3 normal = vec3(facing * cos(tilt), sin(tilt));
            float plane = dot(centre, normal) / dot(ray, normal);
            reach = solid > 0.0 ? min(reach, plane) : plane;
          }
        }

        vec2 uv = (photoCentre + vec2(at.x, -at.y) * photoRadius / radius) / photoSize;
        vec4 photo = texture2D(map, vec2(uv.x, 1.0 - uv.y));
        photo.a *= opacity * step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);

        // The photo lightens the globe, so its own dark side and the part it doesn't show look the same.
        vec3 ground = mix(middleColor, edgeColor, min(q * q, 1.0));
        vec3 face = 1.0 - (1.0 - ground) * (1.0 - photo.rgb * photo.a);
        float alpha = mix(photo.a, 1.0, solid);
        if (alpha < 0.004) discard;
        vec4 clip = projectionMatrix * vec4(ray * reach, 1.0);
        gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0);
        gl_FragColor = vec4((face * solid + photo.rgb * photo.a * (1.0 - solid)) / alpha, alpha);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(new PlaneGeometry(2 * reach, 2 * reach), material)
  mesh.frustumCulled = false
  const turn = new Quaternion()
  const zAxis = new Vector3(0, 0, 1)

  return {
    mesh,
    orbit: orbit.material,
    /** `pixels` is the planet's radius on screen. Returns how far the globe has taken over from the dot. */
    show(pixels: number, position: Vector3, camera: PerspectiveCamera, view: View, canvas: { width: number; height: number }, photo?: PhotoTexture) {
      mesh.visible = pixels > 1.5
      orbit.shape.radius.value = mesh.visible ? radius : 0
      if (!mesh.visible) return 0
      const { uniforms } = material
      const roll = photo ? rollOf(photo.stop, view.azimuth, view.elevation) : 0
      const info = photo?.stop.photo
      const north = radians(info?.pole ?? 0)
      mesh.position.copy(position)
      mesh.quaternion.copy(camera.quaternion).multiply(turn.setFromAxisAngle(zAxis, roll))
      // Up close, a sphere looks a little wider than its radius at the distance of its centre.
      mesh.scale.setScalar(1 / Math.sqrt(1 - Math.min(0.5, (radius / position.distanceTo(camera.position)) ** 2)))
      uniforms.squash.value = info?.squash ?? 1
      uniforms.pole.value = [Math.cos(north), Math.sin(north)]
      uniforms.facing.value = [Math.cos(north + roll), Math.sin(north + roll)]
      uniforms.tilt.value = radians(info?.ringTilt ?? 0)
      const near = smooth((pixels - 4) / 14)
      uniforms.middleColor.value.copy(dotColor).lerp(middle, near)
      uniforms.edgeColor.value.copy(dotColor).lerp(edge, near)
      uniforms.map.value = photo?.texture ?? null
      uniforms.opacity.value = photo?.texture ? smooth((pixels - 7) / 20) : 0
      if (info) {
        uniforms.photoSize.value = [info.width, info.height]
        uniforms.photoCentre.value = info.centre
        uniforms.photoRadius.value = info.radius
      }
      orbit.shape.centre.value.copy(position).applyMatrix4(camera.matrixWorldInverse)
      orbit.shape.facing.value = uniforms.facing.value
      orbit.shape.squash.value = uniforms.squash.value
      const { elements } = camera.projectionMatrix
      orbit.shape.toRay.value = [2 / canvas.width, 2 / canvas.height, 1 / elements[0], 1 / elements[5]]
      return smooth((pixels - 3) / 6)
    },
  }
}

/** The model's length from the cameras to the tip of the boom, in metres. */
const CRAFT_LENGTH = 19
/** How long it is on screen: with the camera at a planet, and with the whole journey in view. */
const CRAFT_PIXELS = { still: 230, overview: 130, light: 0.62 }
/** Smaller than this it is only a smudge, and the dot says more. */
const CRAFT_SMALLEST = 34

/**
 * A Voyager, drawn far larger than it is, with its antenna towards Earth. It is enormous next to a planet's
 * real size, so its own depth would cut into the globe. After it is drawn, a second pass gives all of it the
 * depth of the probe itself: a planet or a ring hides it exactly when the probe is behind.
 */
function craft(pieces: Piece[]) {
  const group = new Group()
  const flat = new ShaderMaterial({
    colorWrite: false,
    depthFunc: AlwaysDepth,
    vertexShader: /* glsl */ `
      void main() {
        vec4 middle = projectionMatrix * modelViewMatrix[3];
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = middle.z / middle.w * gl_Position.w;
      }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  })
  for (const { geometry, material } of pieces) {
    const [shape, depth] = [new Mesh(geometry, material), new Mesh(geometry, flat)]
    shape.renderOrder = 3
    depth.renderOrder = 4
    group.add(shape, depth)
  }
  group.traverse((object) => (object.frustumCulled = false))
  group.visible = false
  const basis = new Matrix4()
  return {
    group,
    show(here: Vector3, earth: Vector3, scale: number) {
      const ahead = earth.clone().sub(here).normalize()
      const side = ahead.clone().cross(new Vector3(0, 0, 1)).normalize()
      group.position.copy(here)
      group.quaternion.setFromRotationMatrix(basis.makeBasis(side, ahead, side.clone().cross(ahead)))
      group.scale.setScalar(scale)
    },
  }
}

export function createScene(canvas: HTMLCanvasElement, timeline: Timeline, now: number, onChange: () => void) {
  const { stops, close: light } = timeline
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: light ? 'low-power' : 'default' })
  renderer.setClearColor(new Color('#05030a'), 0)
  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1)
  camera.up.set(0, 0, 1)

  const flights = PROBES.map(({ id, flown, ahead }) => {
    const parts = probePath(id, now, light).map((stretch) => {
      const done = line(stretch, new LineMaterial({ color: flown, linewidth: 2.5 }))
      done.renderOrder = 1
      scene.add(line(stretch, new LineMaterial({ color: ahead, linewidth: 1.25 })), done)
      return { stretch, done }
    })
    // The last bit, from the newest point of the path to the probe itself.
    const tip = line({ origin: [0, 0, 0], times: [], points: [[0, 0, 0], [0, 0, 0]] }, new LineMaterial({ color: flown, linewidth: 2.5 }))
    tip.renderOrder = 1
    scene.add(tip)
    return { id, parts, tip }
  })

  const round = dotTexture()
  const dot = (color: string, size: number) => {
    const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3))
    const material = new PointsMaterial({ color, size, sizeAttenuation: false, map: round, alphaTest: 0.5 })
    const points = new Points(geometry, material)
    points.frustumCulled = false
    points.renderOrder = 2
    scene.add(points)
    return { points, material, size }
  }
  dot('#ffffff', 8)
  const planetDots = planetNames.map((name) => ({ name, ...dot(DOT, 6), globe: globe(name) }))
  for (const { name, globe } of planetDots) {
    scene.add(globe.mesh, ...planetPath(name, light).map((stretch) => line(stretch, globe.orbit)))
  }
  const probeDots = PROBES.map(({ id, flown }) => ({ id, ...dot(flown, 9) }))
  // The Sun lights the spacecraft from where it is. The rest keeps their dark side visible.
  scene.add(new PointLight('#fff4e0', 3.4, 0, 0), new AmbientLight('#ffffff', 2.4))
  let crafts: ReturnType<typeof craft>[] = []
  let gone = false
  loadVoyager()
    .then((pieces) => {
      if (gone) return
      crafts = PROBES.map(() => craft(pieces))
      scene.add(...crafts.map(({ group }) => group))
      onChange()
    })
    // The dots stay.
    .catch((error: unknown) => console.error(error))
  const photos = stops.map((stop) => photoTexture(stop, light, onChange))

  let width = 1
  let height = 1
  let stills: View[] = []
  /** Where in the journey each flyby hides the name of its probe. */
  let nameless: { id: ProbeId; from: number; to: number; hidden: boolean }[] = []

  function viewAt({ ms, overview, stop, transit }: Moment): View {
    const still = stills[stop]
    if (overview === 0) return still
    const whole = overviewAt(ms, transit / stops.length, width / height)
    const distance = Math.exp(mix(Math.log(still.distance), Math.log(whole.distance), overview))
    // Moving the focus in step with the distance keeps the planet in place while the camera backs off.
    const share = (distance - still.distance) / (whole.distance - still.distance)
    const turn = smooth((overview - 0.12) / 0.88)
    const swing = Math.atan2(Math.sin(whole.azimuth - still.azimuth), Math.cos(whole.azimuth - still.azimuth))
    return {
      focus: still.focus.clone().lerp(whole.focus, share),
      distance,
      azimuth: still.azimuth + swing * turn,
      elevation: mix(still.elevation, whole.elevation, turn),
    }
  }

  function aim(moment: Moment) {
    const view = viewAt(moment)
    camera.position.copy(view.focus).addScaledVector(towards(view.azimuth, view.elevation), view.distance)
    camera.lookAt(view.focus)
    camera.near = view.distance * 0.01
    camera.far = view.distance * 4 + 6e10
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return view
  }

  const project = (position: Vector3) => {
    const p = position.clone().applyMatrix4(camera.matrixWorldInverse)
    const inFront = p.z < 0
    p.applyMatrix4(camera.projectionMatrix)
    return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height, inFront }
  }

  /** One stretch around the still camera, from the first to the last position with the probe near the planet. */
  function namelessAt({ probe, planet }: Stop, i: number) {
    const [before, still, after] = timeline.segments.slice(2 * i)
    const radius = planets[planet].radius * (planet === 'Saturn' ? RINGS.outer : 1)
    let [from, to] = [still.start, still.start + still.length]
    for (let position = before.start + before.length / 2; position <= after.start + after.length / 2; position++) {
      const moment = timeline.momentAt(position)
      aim(moment)
      const globeAt = vector(planetAt(planet, moment.ms))
      const pixels = (radius / globeAt.distanceTo(camera.position) / TAN) * (height / 2)
      const [middle, here] = [project(globeAt), project(vector(probeAt(probe, moment.ms)))]
      const near = pixels + NAMELESS.near * (light ? NAMELESS.light : 1)
      if (pixels <= NAMELESS.dot || Math.hypot(here.x - middle.x, here.y - middle.y) >= near) continue
      from = Math.min(from, position)
      to = Math.max(to, position)
    }
    return { id: probe, from, to, hidden: false }
  }

  /** The parts of both paths that are on screen, for the labels to stay clear of. */
  function pathsOnScreen(ms: number) {
    const lines: Point[][] = []
    for (const { parts } of flights) {
      for (const { stretch } of parts) {
        const origin = vector(stretch.origin)
        let run: Point[] = []
        stretch.points.forEach((point, i) => {
          const { x, y, inFront } = project(vector(point).add(origin))
          const seen = inFront && x > -width && x < 2 * width && y > -height && y < 2 * height && stretch.times[i] <= ms + 400 * 86_400_000
          if (seen) run.push([x, y])
          if ((!seen || i === stretch.points.length - 1) && run.length) {
            if (run.length > 1) lines.push(run)
            run = []
          }
        })
      }
    }
    return lines
  }

  return {
    resize(nextWidth: number, nextHeight: number) {
      width = nextWidth
      height = nextHeight
      renderer.setPixelRatio(Math.min(devicePixelRatio, light ? 1.5 : 2))
      renderer.setSize(width, height, false)
      stills = stops.map((stop) => stillView(stop, width / height, light))
      nameless = stops.map(namelessAt)
    },

    render(position: number) {
      const moment = timeline.momentAt(position)
      const { ms, overview, stop } = moment
      const view = aim(moment)
      const names = nameless.map((stretch) => {
        const outside = Math.max(stretch.from - position, position - stretch.to) - (stretch.hidden ? NAMELESS.back : 0)
        const part = smooth(outside / NAMELESS.fade)
        // Changes only at the ends of the fade, so the name can't jump in between.
        if (part === 0) stretch.hidden = true
        else if (part === 1) stretch.hidden = false
        return { id: stretch.id, part }
      })
      photos[stop].load()
      photos[stop + 1]?.load()

      const labels: Label[] = []
      const discs: { x: number; y: number; r: number }[] = []
      const sun = project(new Vector3())
      const far = smooth((overview - 0.35) / 0.2)

      flights.forEach(({ id, parts, tip }, i) => {
        const here = vector(probeAt(id, ms))
        const launched = ms >= launches[id]
        let newest: Vector3 | undefined
        for (const { stretch, done } of parts) {
          const count = stretch.times.findLastIndex((time) => time <= ms)
          done.visible = count > 0
          done.geometry.instanceCount = Math.max(count, 0)
          if (count >= 0) newest = vector(stretch.points[count]).add(vector(stretch.origin))
        }
        tip.visible = launched && newest !== undefined
        if (newest) {
          const { data } = tip.geometry.getAttribute('instanceStart') as unknown as { data: { array: Float32Array; needsUpdate: boolean } }
          data.array.set(newest.sub(here).toArray(), 0)
          data.needsUpdate = true
          tip.position.copy(here)
        }
        probeDots[i].points.position.copy(here)
        const { x, y, inFront } = project(here)
        labels.push({ id, x, y, visible: launched && inFront, shown: Math.min(1, ...names.filter((name) => name.id === id).map(({ part }) => part)) })
      })

      const [one, two] = labels
      const apart = one.visible && two.visible ? Math.hypot(one.x - two.x, one.y - two.y) : Infinity
      const wanted = mix(CRAFT_PIXELS.still, CRAFT_PIXELS.overview, smooth(overview / 0.6)) * (light ? CRAFT_PIXELS.light : 1)
      const full = Math.min(wanted, apart * 0.8)
      const earth = vector(planetAt('Earth', ms))
      const globeAt = vector(planetAt(stops[stop].planet, ms))
      const away = globeAt.distanceTo(camera.position)
      const middle = project(globeAt)
      const globePixels = (planets[stops[stop].planet].radius / away / TAN) * (height / 2)
      labels.forEach((label, i) => {
        // Behind a planet it shrinks, or the end of the boom would stick out on its own.
        const behind = probeDots[i].points.position.distanceTo(camera.position) > away
        const depthIn = behind ? 1 - Math.hypot(label.x - middle.x, label.y - middle.y) / globePixels : 0
        const length = full * (1 - smooth(depthIn / 0.25))
        const shown = label.visible && length > CRAFT_SMALLEST && crafts.length > 0
        probeDots[i].points.visible = label.visible && !shown
        if (!crafts[i]) return
        crafts[i].group.visible = shown
        if (!shown) return
        const { position } = probeDots[i].points
        const depth = -position.clone().applyMatrix4(camera.matrixWorldInverse).z
        crafts[i].show(position, earth, ((length / height) * 2 * depth * TAN) / CRAFT_LENGTH)
        label.reach = length * 0.16
      })

      for (const { name, points, material, size, globe } of planetDots) {
        const here = vector(planetAt(name, ms))
        const target = name === stops[stop].planet
        const pixels = (planets[name].radius / here.distanceTo(camera.position) / TAN) * (height / 2)
        const taken = globe.show(pixels, here, camera, view, canvas, target ? photos[stop] : undefined)
        if (taken > 0) discs.push({ ...project(here), r: pixels })
        points.position.copy(here)
        material.size = size * (1 - taken) * (target ? 1 : far)
        points.visible = material.size > 0.5
        const { x, y, inFront } = project(here)
        labels.push({ id: name, x, y, visible: inFront && far > 0.5 })
      }
      labels.push({ id: 'Sun', ...sun, visible: sun.inFront && far > 0.5 })

      renderer.render(scene, camera)
      return { moment, labels, discs, lines: pathsOnScreen(ms) }
    },

    dispose() {
      gone = true
      scene.traverse((object) => {
        if (object instanceof Mesh || object instanceof Points) {
          object.geometry.dispose()
          object.material.dispose()
        }
      })
      for (const { texture } of photos) texture?.dispose()
      round.dispose()
      renderer.dispose()
    },
  }
}
