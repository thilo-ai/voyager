import {
  AmbientLight,
  Box3,
  DirectionalLight,
  Group,
  Line3,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { type Spot, placeLabels } from '../labels'
import type { Piece } from '../voyager-model'
import { type PartId, type Place, parts } from './parts'

const FOV = 30
const TAN = Math.tan((FOV * Math.PI) / 360)
const FLIGHT_MS = 1100
/** A finger or mouse that moves less than this is a click, not a drag. */
const CLICK_PX = 7
const KEY_TURN = Math.PI / 18
const KEY_ZOOM = 0.85

interface View {
  target: Vector3
  /** Around the target, with +y up. */
  offset: Spherical
}

export interface PartLabel {
  id: PartId
  button: HTMLElement
  line: SVGLineElement
  dot: SVGCircleElement
}

const places = Object.fromEntries(parts.map(({ id, place }) => [id, place])) as Record<PartId, Place>
const boxOf = (id: PartId) => new Box3(new Vector3(...places[id].box[0]), new Vector3(...places[id].box[1]))
const MAST = new Line3(new Vector3(0, 0.5, 1.2), new Vector3(0, 8.8, 12.55))
const DISH = new Vector3(0, 1.2, 0)
const DISH_RADIUS = 1.9
const RECORD_RADIUS = 0.15
/** From a point to its label, and from the labels to the edge of the picture, in pixels. */
const GAP = 16
const EDGE = 6
/** Is this point of the model on the part? The boom runs at a slant, so its box holds more than the boom. */
const isOn = (id: PartId, point: Vector3) =>
  id === 'boom' ? MAST.closestPointToPoint(point, true, new Vector3()).distanceTo(point) < 0.4 : boxOf(id).containsPoint(point)
const corners = ({ min, max }: Box3) =>
  [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new Vector3(x, y, z))))
const ease = (t: number) => t * t * (3 - 2 * t)

export function createViewer(pieces: Piece[], host: HTMLElement, canvas: HTMLCanvasElement, labels: PartLabel[], onPick: (id: PartId) => void) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  const scene = new Scene()
  const craft = new Group()
  for (const { geometry, material } of pieces) craft.add(new Mesh(geometry, material))
  scene.add(craft)

  // From so far out, the Sun and Earth are almost in the same direction, so the light comes from where the dish looks.
  const sun = new DirectionalLight('#fff4e0', 3.2)
  sun.position.set(3, 6, 2)
  // The rest moves with the camera, so that no side is lost against the sky.
  const lamp = new DirectionalLight('#dfe6ff', 2.2)
  lamp.position.set(-0.6, 0.4, 1)
  const camera = new PerspectiveCamera(FOV, 1, 0.05, 200)
  camera.add(lamp)
  scene.add(sun, new AmbientLight('#ffffff', 1.6), camera)

  // On the element around the canvas and the labels, so that a drag may start on a label.
  const controls = new OrbitControls(camera, host)
  controls.enablePan = false
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.rotateSpeed = 0.8

  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const raycaster = new Raycaster()
  const chosen = new Map<string, number>()
  const offsets = new Map<PartId, { x: number; y: number }>()
  const hidden = new Set<PartId>()
  let width = 1
  let height = 1
  let part: PartId | null = null
  let touched = false
  let flight: { from: View; to: View; start: number } | undefined
  let request = 0
  let last = 0
  let checked = 0

  const wake = () => {
    request ||= requestAnimationFrame(draw)
  }

  /** The closest view along a direction with all points in frame. */
  function fit(target: Vector3, from: Vector3, points: Vector3[], fill: number): View {
    const toCamera = from.clone().normalize()
    const right = new Vector3(0, 1, 0).cross(toCamera).normalize()
    const up = toCamera.clone().cross(right)
    let distance = 0
    for (const point of points) {
      const p = point.clone().sub(target)
      const across = Math.max(Math.abs(p.dot(right)) / (width / height), Math.abs(p.dot(up)))
      distance = Math.max(distance, p.dot(toCamera) + across / TAN / fill)
    }
    return { target, offset: new Spherical().setFromVector3(toCamera.multiplyScalar(distance)) }
  }

  const pointsOf = (id: PartId) => (id === 'boom' ? [MAST.start, MAST.end] : corners(boxOf(id)))
  const everything = parts.flatMap(({ id }) => pointsOf(id))
  function viewOf(id: PartId | null) {
    if (id) {
      const { from, fill } = places[id]
      return fit(boxOf(id).getCenter(new Vector3()), new Vector3(...from), pointsOf(id), fill)
    }
    // Upright pictures look along the boom, wide ones from the side.
    const tall = height > width
    return fit(new Vector3(0, 3, 3.6), tall ? new Vector3(0.75, 0.3, -1) : new Vector3(1, 0.42, 0.35), everything, tall ? 0.84 : 0.9)
  }

  const current = (): View => ({
    target: controls.target.clone(),
    offset: new Spherical().setFromVector3(camera.position.clone().sub(controls.target)),
  })

  function apply({ target, offset }: View) {
    controls.target.copy(target)
    camera.position.setFromSpherical(offset).add(target)
  }

  function limits() {
    const { radius } = viewOf(part).offset
    controls.minDistance = part ? radius * 0.45 : 2.6
    controls.maxDistance = viewOf(null).offset.radius * 1.5
  }

  function goTo(id: PartId | null) {
    part = id
    const to = viewOf(id)
    // Drop what is left of a spin, and the limits of the last part, before the camera leaves.
    controls.enableDamping = false
    controls.update()
    controls.enableDamping = true
    controls.minDistance = 0
    controls.maxDistance = Infinity
    if (calm.matches) {
      flight = undefined
      apply(to)
      limits()
    } else {
      const from = current()
      const turn = to.offset.theta - from.offset.theta
      to.offset.theta = from.offset.theta + Math.atan2(Math.sin(turn), Math.cos(turn))
      flight = { from, to, start: performance.now() }
    }
    wake()
  }

  function fly(time: number) {
    if (!flight) return
    const { from, to, start } = flight
    const t = Math.min(1, Math.max(0, (time - start) / FLIGHT_MS))
    const s = ease(t)
    const mix = (a: number, b: number) => a + (b - a) * s
    apply({
      target: from.target.clone().lerp(to.target, s),
      offset: new Spherical(
        Math.exp(mix(Math.log(from.offset.radius), Math.log(to.offset.radius))),
        mix(from.offset.phi, to.offset.phi),
        mix(from.offset.theta, to.offset.theta),
      ),
    })
    if (t === 1) {
      flight = undefined
      limits()
    }
  }

  const project = (point: Vector3) => {
    const p = point.clone().project(camera)
    return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height, inside: p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 }
  }

  /** Which parts are behind something else. */
  function look() {
    for (const { id } of labels) {
      const at = new Vector3(...places[id].at)
      const way = at.clone().sub(camera.position)
      raycaster.set(camera.position, way.clone().normalize())
      const [hit] = raycaster.intersectObject(craft)
      if (hit && !isOn(id, hit.point) && hit.distance < way.length() - 0.1) hidden.add(id)
      else hidden.delete(id)
    }
  }

  /** Returns true while a label is still on its way to its place. */
  function drawLabels(elapsed: number) {
    const spots: Spot[] = []
    const points = new Map(labels.map(({ id }) => [id, project(new Vector3(...places[id].at))]))
    const discAt = (centre: Vector3, radius: number) => ({ ...project(centre), r: ((radius / camera.position.distanceTo(centre) / TAN) * height) / 2 })
    for (const { id, button } of labels) {
      const { x, y, inside } = points.get(id)!
      const [w, h] = [button.offsetWidth, button.offsetHeight]
      let gap = GAP
      if (id === 'record' && part === id) {
        // Beside the disc, however large it is. Zoomed in further than that, at the edge of the picture.
        const { r } = discAt(new Vector3(...places[id].at), RECORD_RADIUS)
        const room = Math.max(width - x - w, x - w, height - y - h, y - h) - EDGE - 1
        gap = Math.max(GAP, Math.min(r + GAP, room))
      }
      if (inside) spots.push({ key: id, x, y, width: w, height: h, gap, needed: true })
    }
    // This close to the record, the circle of the dish would cover the whole picture.
    const discs = part === 'record' ? [] : [discAt(DISH, DISH_RADIUS)]
    // Up close, the label stands beside the part instead of on it. The boom is a line already.
    if (part && part !== 'boom') {
      const box = boxOf(part)
      discs.push(discAt(box.getCenter(new Vector3()), part === 'record' ? RECORD_RADIUS : box.getSize(new Vector3()).length() / 2.6))
    }
    const mast = [project(MAST.start), project(MAST.end)].map(({ x, y }) => [x, y] as const)
    const rooms = placeLabels(spots, { left: EDGE, top: EDGE, right: width - EDGE, bottom: height - EDGE }, [mast], discs, chosen)
    let moving = false
    for (const { id, button, line, dot } of labels) {
      const room = rooms.get(id)
      for (const element of [button, line, dot]) {
        element.classList.toggle('shown', room !== undefined)
        element.classList.toggle('behind', hidden.has(id))
      }
      if (!room) {
        offsets.delete(id)
        continue
      }
      const { x, y } = points.get(id)!
      const goal = { x: room.left - x, y: room.top - y }
      const offset = offsets.get(id) ?? goal
      const share = calm.matches ? 1 : 1 - Math.exp(-elapsed / 90)
      const next = { x: offset.x + (goal.x - offset.x) * share, y: offset.y + (goal.y - offset.y) * share }
      const settled = Math.hypot(goal.x - next.x, goal.y - next.y) < 0.3
      offsets.set(id, settled ? goal : next)
      moving ||= !settled
      const [left, top] = [x + next.x, y + next.y]
      button.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`
      const [w, h] = [room.right - room.left, room.bottom - room.top]
      // The line ends at the nearest edge of the label.
      const end = { x2: Math.min(left + w, Math.max(left, x)), y2: Math.min(top + h * 0.7, Math.max(top + h * 0.3, y)) }
      for (const [name, value] of Object.entries({ x1: x, y1: y, ...end })) line.setAttribute(name, value.toFixed(1))
      dot.setAttribute('cx', x.toFixed(1))
      dot.setAttribute('cy', y.toFixed(1))
    }
    return moving
  }

  function draw(time: number) {
    request = 0
    fly(time)
    const turning = controls.update()
    camera.updateMatrixWorld()
    if (time - checked > 150 || !(turning || flight)) {
      look()
      checked = time
    }
    const moving = drawLabels(Math.min(time - last, 50))
    last = time
    renderer.render(scene, camera)
    if (flight || turning || moving) wake()
  }

  function resize() {
    if (!host.clientWidth || !host.clientHeight) return
    width = host.clientWidth
    height = host.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    chosen.clear()
    if (!touched) {
      flight = undefined
      apply(viewOf(part))
    }
    if (!flight) limits()
    wake()
  }

  // The controls capture the pointer, so the browser may never send the label its click. A short press picks here.
  const abort = new AbortController()
  const { signal } = abort
  const pressed = new Set<number>()
  let press: { x: number; y: number; id?: PartId } | undefined
  let dragged = false
  const labelUnder = (target: EventTarget | null) => labels.find(({ button }) => target instanceof Node && button.contains(target))?.id

  function partUnder({ clientX, clientY }: PointerEvent) {
    const { left, top } = host.getBoundingClientRect()
    raycaster.setFromCamera(new Vector2(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2), camera)
    const [hit] = raycaster.intersectObject(craft)
    return hit && parts.findLast(({ id }) => isOn(id, hit.point))?.id
  }

  host.addEventListener('pointerdown', (event) => {
    pressed.add(event.pointerId)
    dragged = pressed.size > 1 || event.button !== 0
    press = { x: event.clientX, y: event.clientY, id: labelUnder(event.target) }
  }, { signal, capture: true })
  host.addEventListener('pointermove', (event) => {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > CLICK_PX) dragged = true
  }, { signal, capture: true })
  const release = (event: PointerEvent) => {
    pressed.delete(event.pointerId)
    if (pressed.size > 0) return
    if (event.type === 'pointerup' && press && !dragged) {
      const id = press.id ?? partUnder(event)
      if (id) onPick(id)
    }
    press = undefined
    // After the click that belongs to this press, if one comes.
    setTimeout(() => (dragged = false))
  }
  host.addEventListener('pointerup', release, { signal, capture: true })
  host.addEventListener('pointercancel', release, { signal, capture: true })
  // The keyboard and screen readers click without a press.
  host.addEventListener('click', (event) => {
    const id = labelUnder(event.target)
    if (id && !dragged && event.detail === 0) onPick(id)
  }, { signal })

  controls.addEventListener('start', () => {
    touched = true
  })
  controls.addEventListener('change', wake)
  // Taking hold of the model stops the camera on its way.
  const stop = () => {
    if (!flight) return
    flight = undefined
    limits()
  }
  host.addEventListener('wheel', () => {
    touched = true
    stop()
    wake()
  }, { signal, passive: true, capture: true })
  host.addEventListener('pointermove', () => {
    if (dragged && pressed.size) stop()
  }, { signal })

  canvas.addEventListener('keydown', (event) => {
    const turns: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const zoom = event.key === '+' || event.key === '=' ? KEY_ZOOM : event.key === '-' ? 1 / KEY_ZOOM : 1
    const turn = turns[event.key]
    if (event.ctrlKey || event.metaKey || event.altKey || (!turn && zoom === 1)) return
    event.preventDefault()
    touched = true
    stop()
    const view = current()
    view.offset.theta += (turn?.[0] ?? 0) * KEY_TURN
    view.offset.phi += (turn?.[1] ?? 0) * KEY_TURN
    view.offset.radius *= zoom
    view.offset.makeSafe()
    apply(view)
    wake()
  }, { signal })
  canvas.addEventListener('webglcontextrestored', wake, { signal })

  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  return {
    /** The labels have another size now. */
    refresh: wake,
    show(id: PartId | null) {
      touched = false
      goTo(id)
    },
    dispose() {
      abort.abort()
      observer.disconnect()
      cancelAnimationFrame(request)
      controls.dispose()
      for (const { geometry, material } of pieces) {
        geometry.dispose()
        material.map?.dispose()
        material.dispose()
      }
      renderer.dispose()
    },
  }
}
