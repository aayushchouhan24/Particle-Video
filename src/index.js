import './styles.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Pane } from 'tweakpane'
import vertex from './shaders/vertex.glsl'
import fragment from './shaders/fragment.glsl'
import fieldShader from './shaders/field.glsl'

// Default clip. Set VIDEO_URL at build time to serve it from a CDN instead of the site.
const VIDEO_URL = process.env.VIDEO_URL || 'video.mp4'

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 100000)
camera.position.set(240, -90, 640)

const renderer = new THREE.WebGLRenderer({ antialias: false })
renderer.setSize(innerWidth, innerHeight)
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
document.body.append(renderer.domElement)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true

const video = document.createElement('video')
Object.assign(video, { crossOrigin: 'anonymous', muted: true, loop: true, playsInline: true, preload: 'auto' })
const play = () => video.play().catch(() => addEventListener('pointerdown', () => video.play(), { once: true }))

const videoTexture = new THREE.VideoTexture(video)
videoTexture.minFilter = videoTexture.magFilter = THREE.LinearFilter

const params = {
  density: 3, // video pixels per particle (lower = more particles)
  size: 3, depth: 220, scale: 1, jitter: 1, speed: 1, wave: 0, threshold: 0,
  colorMode: 0, tint: '#7cc4ff', brightness: 1, round: false, additive: false,
  playbackRate: 1, playing: true, autoRotate: false, rotateSpeed: 1, background: '#000000',
  particles: 0, mouse: true, style: 'dust', mouseRadius: 0.08, mouseForce: 1, spring: 26, wobble: 4,
}

const u = (value) => ({ value })
const material = new THREE.ShaderMaterial({
  uniforms: {
    videoTexture: u(videoTexture), time: u(0), uScale: u(params.scale), uDepth: u(params.depth),
    uJitter: u(params.jitter), uSpeed: u(params.speed), uSize: u(params.size), uThreshold: u(params.threshold),
    uWave: u(params.wave), uColorMode: u(params.colorMode), uTint: u(new THREE.Color(params.tint)),
    uBrightness: u(params.brightness), uRound: u(params.round),
    uField: u(null), uPlane: u(new THREE.Vector2(1, 1)), uSilk: u(0),
  },
  vertexShader: vertex,
  fragmentShader: fragment,
  transparent: true,
})

let points = null
function build() {
  if (!video.videoWidth) return
  if (points) { points.geometry.dispose(); scene.remove(points) }
  const w = video.videoWidth, h = video.videoHeight, d = params.density
  const geometry = new THREE.PlaneGeometry(w, h, Math.max(1, Math.round(w / d)), Math.max(1, Math.round(h / d)))
  const n = geometry.attributes.position.count
  geometry.setAttribute('random', new THREE.BufferAttribute(new Float32Array(n * 3).map(() => Math.random() * 3), 3))
  points = new THREE.Points(geometry, material)
  scene.add(points)
  params.particles = n
  material.uniforms.uPlane.value.set(w, h)
  pane.refresh()
}
video.addEventListener('loadedmetadata', build)

function load(src) {
  if (video.src.startsWith('blob:')) URL.revokeObjectURL(video.src)
  video.src = src
  video.playbackRate = params.playbackRate
  if (params.playing) play()
}

// Controls
const pane = new Pane({ title: 'Particle Video' })
const src = pane.addFolder({ title: 'Video' })
src.addButton({ title: 'Upload video…' }).on('click', () => fileInput.click())
src.addButton({ title: 'Reset to sample' }).on('click', () => load(VIDEO_URL))
src.addBinding(params, 'playing').on('change', ({ value }) => (value ? play() : video.pause()))
src.addBinding(params, 'playbackRate', { label: 'speed', min: 0.1, max: 3, step: 0.05 }).on('change', ({ value }) => (video.playbackRate = value))

const grid = pane.addFolder({ title: 'Particles' })
grid.addBinding(params, 'density', { label: 'px per particle', min: 1, max: 12, step: 1 }).on('change', build)
grid.addBinding(params, 'particles', { label: 'count', readonly: true, format: (v) => Math.round(v).toLocaleString() })
const bindU = (folder, key, uniform, opts) => folder.addBinding(params, key, opts).on('change', ({ value }) => (material.uniforms[uniform].value = value))
bindU(grid, 'size', 'uSize', { min: 0.5, max: 12, step: 0.1 })
bindU(grid, 'round', 'uRound', { label: 'round points' })
bindU(grid, 'threshold', 'uThreshold', { label: 'hide below', min: 0, max: 1, step: 0.01 })

const motion = pane.addFolder({ title: 'Shape & motion', expanded: false })
bindU(motion, 'depth', 'uDepth', { min: 0, max: 800 })
bindU(motion, 'scale', 'uScale', { label: 'swirl ↔ flat', min: 0, max: 1, step: 0.01 })
bindU(motion, 'jitter', 'uJitter', { min: 0, max: 10, step: 0.1 })
bindU(motion, 'wave', 'uWave', { min: 0, max: 120 })
bindU(motion, 'speed', 'uSpeed', { label: 'anim speed', min: 0, max: 5, step: 0.05 })

const mouseFolder = pane.addFolder({ title: 'Mouse & hands', expanded: false })
mouseFolder.addButton({ title: 'Use my hands (webcam)' }).on('click', startHands)
mouseFolder.addBinding(params, 'mouse', { label: 'push particles' })
// dust: particles scatter one by one; silk: the picture moves as one stretchy sheet (each has its own feel)
const STYLES = { dust: { mouseRadius: 0.08, spring: 26, wobble: 4 }, silk: { mouseRadius: 0.12, spring: 14, wobble: 2.2 } }
mouseFolder.addBinding(params, 'style', { label: 'feel', options: { dust: 'dust', silk: 'silk' } }).on('change', ({ value }) => {
  Object.assign(params, STYLES[value])
  material.uniforms.uSilk.value = value === 'silk' ? 1 : 0
  pane.refresh()
})
mouseFolder.addBinding(params, 'mouseRadius', { label: 'radius', min: 0.03, max: 0.4, step: 0.01 })
mouseFolder.addBinding(params, 'mouseForce', { label: 'force', min: 0, max: 3, step: 0.05 })
mouseFolder.addBinding(params, 'spring', { label: 'spring back', min: 2, max: 40 })
mouseFolder.addBinding(params, 'wobble', { label: 'damping', min: 0.5, max: 8, step: 0.1 })

const look = pane.addFolder({ title: 'Colour', expanded: false })
bindU(look, 'colorMode', 'uColorMode', { label: 'mode', options: { video: 0, mono: 1, tint: 2 } })
look.addBinding(params, 'tint').on('change', ({ value }) => material.uniforms.uTint.value.set(value))
bindU(look, 'brightness', 'uBrightness', { min: 0, max: 3, step: 0.05 })
look.addBinding(params, 'additive', { label: 'glow (additive)' }).on('change', ({ value }) => {
  material.blending = value ? THREE.AdditiveBlending : THREE.NormalBlending
  material.depthWrite = !value
  material.needsUpdate = true
})
look.addBinding(params, 'background').on('change', ({ value }) => renderer.setClearColor(value))

const cam = pane.addFolder({ title: 'Camera', expanded: false })
cam.addBinding(params, 'autoRotate', { label: 'auto rotate' }).on('change', ({ value }) => (controls.autoRotate = value))
cam.addBinding(params, 'rotateSpeed', { label: 'rotate speed', min: 0.1, max: 10 }).on('change', ({ value }) => (controls.autoRotateSpeed = value))
cam.addButton({ title: 'Reset camera' }).on('click', () => { camera.position.set(240, -90, 640); controls.target.set(0, 0, 0) })

// Upload: file picker or drag a video onto the page
const fileInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'video/*', hidden: true })
document.body.append(fileInput)
const useFile = (f) => f && f.type.startsWith('video/') && load(URL.createObjectURL(f))
fileInput.addEventListener('change', () => useFile(fileInput.files[0]))
addEventListener('dragover', (e) => e.preventDefault())
addEventListener('drop', (e) => { e.preventDefault(); useFile(e.dataTransfer.files[0]) })

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  material.uniforms.uAspect.value = camera.aspect
  renderer.setSize(innerWidth, innerHeight)
})

// Spring field, simulated on the GPU in two ping-pong render targets (see shaders/field.glsl)
const FIELD = 128
const rt = () => new THREE.WebGLRenderTarget(FIELD, FIELD, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
let fieldA = rt(), fieldB = rt()
const MAX_COL = 42
const fieldMat = new THREE.ShaderMaterial({
  uniforms: {
    uPrev: u(null), uMax: u(0.22), uDt: u(0), uAspect: u(16 / 9), uRadius: u(0), uPush: u(0), uDrag: u(0), uSpring: u(0), uDamp: u(0),
    uCount: u(0), uCol: u([...Array(MAX_COL)].map(() => new THREE.Vector4())), uFrom: u([...Array(MAX_COL)].map(() => new THREE.Vector2())),
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: fieldShader,
})
const fieldScene = new THREE.Scene()
fieldScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fieldMat))
const fieldCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
renderer.setRenderTarget(fieldA); renderer.clear(); renderer.setRenderTarget(fieldB); renderer.clear(); renderer.setRenderTarget(null)

// Screen point (NDC) -> uv on the video plane (z = 0)
const ray = new THREE.Raycaster(), hit = new THREE.Vector3(), plane0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
function toUv(nx, ny) {
  const p = material.uniforms.uPlane.value
  ray.setFromCamera({ x: nx, y: ny }, camera)
  if (!ray.ray.intersectPlane(plane0, hit)) return null
  return [hit.x / p.x + 0.5, hit.y / p.y + 0.5]
}
// Colliders keep their previous uv to get a velocity
const track = (c, uv, dt) => {
  if (!uv) { c.on = false; return }
  c.px = c.on ? c.x : uv[0]; c.py = c.on ? c.y : uv[1]
  if (c.on) { c.vx = THREE.MathUtils.clamp((uv[0] - c.x) / dt, -6, 6); c.vy = THREE.MathUtils.clamp((uv[1] - c.y) / dt, -6, 6) } else c.vx = c.vy = 0
  c.x = uv[0]; c.y = uv[1]; c.on = true
}

const mouse = { on: false, x: 0, y: 0, vx: 0, vy: 0 }
let pointer = null, lastMove = 0
renderer.domElement.addEventListener('pointermove', (e) => { pointer = [(e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1]; lastMove = performance.now() })
renderer.domElement.addEventListener('pointerleave', () => (pointer = null))

// Webcam hands (MediaPipe Hand Landmarker, up to two hands = 42 colliders)
const hands = [...Array(MAX_COL)].map(() => ({ on: false, x: 0, y: 0, vx: 0, vy: 0 }))
let handPts = [] // latest landmarks in NDC
let handsOn = false
async function startHands() {
  if (handsOn) return
  handsOn = true
  try {
    const cdn = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
    const { FilesetResolver, HandLandmarker } = await import(/* webpackIgnore: true */ cdn + '/vision_bundle.mjs')
    const files = await FilesetResolver.forVisionTasks(cdn + '/wasm')
    const tracker = await HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate: 'GPU' },
      runningMode: 'VIDEO', numHands: 2,
    })
    const cam = Object.assign(document.createElement('video'), { muted: true, playsInline: true })
    cam.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } })
    await cam.play()
    const loop = () => {
      const res = tracker.detectForVideo(cam, performance.now()).landmarks || []
      handPts = res.slice(0, 2).flatMap((lm) => lm.map((p) => [(0.5 - p.x) * 2.3, (0.5 - p.y) * 2.3])) // mirrored, a bit past the edges
      requestAnimationFrame(loop)
    }
    loop()
  } catch (err) {
    console.error(err)
    handsOn = false
    alert('Camera unavailable: use the mouse.')
  }
}

function stepField(dt) {
  const U = fieldMat.uniforms, p = material.uniforms.uPlane.value
  let n = 0
  if (handPts.length) {
    handPts.forEach((pt, i) => track(hands[i], toUv(pt[0], pt[1]), dt))
    for (let i = handPts.length; i < MAX_COL; i++) hands[i].on = false
    for (const c of hands) if (c.on) { U.uFrom.value[n].set(c.px, c.py); U.uCol.value[n++].set(c.x, c.y, c.vx, c.vy) }
  } else if (params.mouse && pointer && !controls.dragging) {
    track(mouse, toUv(pointer[0], pointer[1]), dt)
    if (performance.now() - lastMove > 60) mouse.vx = mouse.vy = 0 // resting cursor only pushes
    if (mouse.on) { U.uFrom.value[n].set(mouse.px, mouse.py); U.uCol.value[n++].set(mouse.x, mouse.y, mouse.vx, mouse.vy) }
  } else mouse.on = false
  Object.assign(U.uDt, { value: dt })
  U.uCount.value = n
  U.uAspect.value = p.x / p.y
  U.uRadius.value = handPts.length ? params.mouseRadius * 0.6 : params.mouseRadius
  const silk = params.style === 'silk'
  U.uPush.value = params.mouseForce * (silk ? 1.2 : 2.2)
  U.uMax.value = silk ? 0.6 : 0.22
  U.uDrag.value = params.mouseForce * (silk ? 14 : 5)
  U.uSpring.value = params.spring
  U.uDamp.value = params.wobble
  U.uPrev.value = fieldA.texture
  renderer.setRenderTarget(fieldB)
  renderer.render(fieldScene, fieldCam)
  renderer.setRenderTarget(null);
  [fieldA, fieldB] = [fieldB, fieldA]
  material.uniforms.uField.value = fieldA.texture
}
controls.addEventListener('start', () => (controls.dragging = true))
controls.addEventListener('end', () => (controls.dragging = false))

load(VIDEO_URL)
const clock = new THREE.Clock()
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 1 / 30)
  material.uniforms.time.value = clock.elapsedTime
  stepField(dt)
  controls.update()
  renderer.render(scene, camera)
})
