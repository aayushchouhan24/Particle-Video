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

const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true })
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
  particles: 0, mouse: true, camBg: false, style: 'sand', mouseRadius: 0.06, mouseForce: 1, spring: 2.5, wobble: 9, flow: 1,
}

const u = (value) => ({ value })
const material = new THREE.ShaderMaterial({
  uniforms: {
    videoTexture: u(videoTexture), time: u(0), uScale: u(params.scale), uDepth: u(params.depth),
    uJitter: u(params.jitter), uSpeed: u(params.speed), uSize: u(params.size), uThreshold: u(params.threshold),
    uWave: u(params.wave), uColorMode: u(params.colorMode), uTint: u(new THREE.Color(params.tint)),
    uBrightness: u(params.brightness), uRound: u(params.round),
    uField: u(null), uFieldZ: u(null), uPlane: u(new THREE.Vector2(1, 1)), uSilk: u(0), uGrain: u(1),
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
mouseFolder.addButton({ title: 'Webcam background on/off' }).on('click', () => toggleCamBg())
mouseFolder.addBinding(params, 'mouse', { label: 'push particles' })
// dust: particles scatter one by one; silk: the picture moves as one stretchy sheet (each has its own feel)
// sand: heavy friction and a weak spring that only acts once grains stop, so nothing bounces and it heals slowly
// dust: the original bouncy scatter; silk: the picture moves as one sheet
const STYLES = { sand: { mouseRadius: 0.06, spring: 2.5, wobble: 9 }, dust: { mouseRadius: 0.08, spring: 26, wobble: 4 }, silk: { mouseRadius: 0.12, spring: 14, wobble: 2.2 } }
mouseFolder.addBinding(params, 'style', { label: 'feel', options: { sand: 'sand', 'old (bouncy)': 'dust', silk: 'silk' } }).on('change', ({ value }) => {
  Object.assign(params, STYLES[value])
  material.uniforms.uSilk.value = value === 'silk' ? 1 : 0
  material.uniforms.uGrain.value = value === 'sand' ? 1 : 0
  pane.refresh()
})
mouseFolder.addBinding(params, 'mouseRadius', { label: 'radius', min: 0.03, max: 0.4, step: 0.01 })
mouseFolder.addBinding(params, 'mouseForce', { label: 'force', min: 0, max: 3, step: 0.05 })
mouseFolder.addBinding(params, 'spring', { label: 'heal speed', min: 0.5, max: 40 })
mouseFolder.addBinding(params, 'flow', { label: 'heal swirl (sand)', min: 0, max: 3 })
mouseFolder.addBinding(params, 'wobble', { label: 'friction', min: 0.5, max: 14, step: 0.1 })

const look = pane.addFolder({ title: 'Colour', expanded: false })
bindU(look, 'colorMode', 'uColorMode', { label: 'mode', options: { video: 0, mono: 1, tint: 2 } })
look.addBinding(params, 'tint').on('change', ({ value }) => material.uniforms.uTint.value.set(value))
bindU(look, 'brightness', 'uBrightness', { min: 0, max: 3, step: 0.05 })
look.addBinding(params, 'additive', { label: 'glow (additive)' }).on('change', ({ value }) => {
  material.blending = value ? THREE.AdditiveBlending : THREE.NormalBlending
  material.depthWrite = !value
  material.needsUpdate = true
})
look.addBinding(params, 'background').on('change', ({ value }) => renderer.setClearColor(value, params.camBg ? 0 : 1))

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
const FIELD = 256
const rt = () => new THREE.WebGLRenderTarget(FIELD, FIELD, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
let fieldA = rt(), fieldB = rt(), zA = rt(), zB = rt()
const MAX_COL = 60
const vecs = (V) => [...Array(MAX_COL)].map(() => new V())
const fieldMat = new THREE.ShaderMaterial({
  uniforms: {
    uPrev: u(null), uMax: u(0.22), uHold: u(0.04), uEdge: u(0.75), uDig: u(1), uFlow: u(0), uTime: u(0), uDt: u(0), uAspect: u(16 / 9), uPush: u(0), uDrag: u(0), uSpring: u(0), uDamp: u(0),
    uCount: u(0), uZ: u(0), uFrom: u(vecs(THREE.Vector2)), uCol: u(vecs(THREE.Vector4)), uExt: u(vecs(THREE.Vector4)),
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: fieldShader,
})
const fieldScene = new THREE.Scene()
fieldScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fieldMat))
const fieldCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
for (const t of [fieldA, fieldB, zA, zB]) { renderer.setRenderTarget(t); renderer.clear() }
renderer.setRenderTarget(null)

// Screen point (NDC) -> uv on the video plane (z = 0)
const ray = new THREE.Raycaster(), hit = new THREE.Vector3(), plane0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
function toUv(nx, ny) {
  const p = material.uniforms.uPlane.value
  ray.setFromCamera({ x: nx, y: ny }, camera)
  if (!ray.ray.intersectPlane(plane0, hit)) return null
  return [hit.x / p.x + 0.5, hit.y / p.y + 0.5]
}

const mouse = { on: false, x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0 }
let pointer = null, lastMove = 0
renderer.domElement.addEventListener('pointermove', (e) => { pointer = [(e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1]; lastMove = performance.now() })
renderer.domElement.addEventListener('pointerleave', () => (pointer = null))

// Webcam: one stream for the hands and the optional background (mirrored, object-fit: cover, behind the canvas)
const camVideo = Object.assign(document.createElement('video'), { muted: true, playsInline: true })
camVideo.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1);filter:brightness(.45) saturate(.8);z-index:0;display:none'
document.body.prepend(camVideo)
renderer.domElement.style.cssText += ';position:relative;z-index:1'
document.head.append(Object.assign(document.createElement('style'), { textContent: '.tp-dfwv{z-index:3}' })) // panel above the canvas
let camPromise = null
const getCam = () => (camPromise ||= navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } }).then(async (st) => { camVideo.srcObject = st; await camVideo.play(); return camVideo }))
async function toggleCamBg() {
  try { await getCam() } catch { alert('Camera unavailable.'); return }
  params.camBg = !params.camBg
  camVideo.style.display = params.camBg ? 'block' : 'none'
  renderer.setClearColor(params.background, params.camBg ? 0 : 1)
}
// camera pixel (normalised) -> NDC, matching the background's mirrored cover crop
function camToNdc(px, py) {
  const vw = camVideo.videoWidth || 16, vh = camVideo.videoHeight || 9, sc = Math.max(innerWidth / vw, innerHeight / vh)
  const sx = innerWidth / 2 + (0.5 - px) * vw * sc, sy = innerHeight / 2 + (py - 0.5) * vh * sc
  return [(sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1]
}

// Hands: 21 joints each become finger bones and wide palm bones, so the whole hand is a solid mass.
// Depth comes from MediaPipe's per-joint z plus how big the hand looks (closer = bigger, hits harder and wider).
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [9, 10], [10, 11], [11, 12], [13, 14], [14, 15], [15, 16], [17, 18], [18, 19], [19, 20]]
const PALM = [[0, 5], [0, 9], [0, 13], [0, 17], [5, 9], [9, 13], [13, 17], [5, 17], [1, 5]]
const handState = [{ ref: 0, prev: null, t: 0 }, { ref: 0, prev: null, t: 0 }]
let handCaps = [] // [{ ax, ay, bx, by, vx, vy, r, z, vz }] in uv / plane height units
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
    const cam = await getCam()
    const loop = () => {
      const now = performance.now()
      const res = (tracker.detectForVideo(cam, now).landmarks || []).slice(0, 2)
      const asp = material.uniforms.uPlane.value.x / material.uniforms.uPlane.value.y
      const caps = []
      for (let hi = 0; hi < 2; hi++) {
        const lm = res[hi], st = handState[hi]
        if (!lm) { st.prev = null; st.ref = 0; continue }
        const uvs = lm.map((p) => toUv(...camToNdc(p.x, p.y)))
        if (uvs.some((q) => !q)) continue
        const size = Math.hypot((uvs[0][0] - uvs[9][0]) * asp, uvs[0][1] - uvs[9][1]) // wrist to middle knuckle
        st.ref = st.ref ? st.ref + (size - st.ref) * 0.01 : size // follows slowly: depth is relative to your usual distance
        const near = THREE.MathUtils.clamp(size / st.ref, 0.6, 1.8)
        const depth = (near - 1) * 0.25
        const dt = st.prev ? Math.max(0.008, (now - st.t) / 1000) : 1
        const cur = uvs.map(([x, y], i) => {
          const z = depth - lm[i].z * size * 1.5
          const o = st.prev?.[i]
          const cl = (q, m) => THREE.MathUtils.clamp(q, -m, m)
          return { x, y, z, vx: o ? cl((x - o.x) / dt, 6) : 0, vy: o ? cl((y - o.y) / dt, 6) : 0, vz: o ? cl((z - o.z) / dt, 3) : 0 }
        })
        st.prev = cur; st.t = now
        for (const [list, k] of [[BONES, 0.22], [PALM, 0.42]]) for (const [i, j] of list) {
          const A = cur[i], B = cur[j]
          caps.push({ ax: A.x, ay: A.y, bx: B.x, by: B.y, vx: (A.vx + B.vx) / 2, vy: (A.vy + B.vy) / 2, r: size * k * near, z: (A.z + B.z) / 2, vz: (A.vz + B.vz) / 2 })
        }
      }
      handCaps = caps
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
  const caps = handCaps.length ? handCaps.slice(0, MAX_COL) : []
  if (!caps.length && params.mouse && pointer && !controls.dragging) {
    const uv = toUv(pointer[0], pointer[1])
    if (uv) {
      // sweep from last frame's position, so fast strokes stay one smooth line
      if (mouse.on) { mouse.vx = THREE.MathUtils.clamp((uv[0] - mouse.x) / dt, -6, 6); mouse.vy = THREE.MathUtils.clamp((uv[1] - mouse.y) / dt, -6, 6) } else mouse.vx = mouse.vy = 0
      mouse.px = mouse.on ? mouse.x : uv[0]; mouse.py = mouse.on ? mouse.y : uv[1]
      mouse.x = uv[0]; mouse.y = uv[1]; mouse.on = true
      if (performance.now() - lastMove > 60) mouse.vx = mouse.vy = 0 // resting cursor only pushes
      caps.push({ ax: mouse.px, ay: mouse.py, bx: mouse.x, by: mouse.y, vx: mouse.vx, vy: mouse.vy, r: params.mouseRadius, z: 0, vz: 0 })
    } else mouse.on = false
  } else mouse.on = false
  caps.forEach((c, i) => {
    U.uFrom.value[i].set(c.ax, c.ay)
    U.uCol.value[i].set(c.bx, c.by, c.vx, c.vy)
    U.uExt.value[i].set(c.r, c.z, c.vz, 0)
  })
  U.uCount.value = caps.length
  U.uDt.value = dt
  U.uAspect.value = p.x / p.y
  const silk = params.style === 'silk'
  const sand = params.style === 'sand'
  U.uPush.value = params.mouseForce * (silk ? 1.2 : 2.2)
  U.uMax.value = silk ? 0.6 : sand ? 0.3 : 0.22
  U.uDrag.value = params.mouseForce * (silk ? 14 : 5)
  U.uSpring.value = params.spring
  U.uHold.value = sand ? 0.04 : 1e3
  U.uEdge.value = sand ? 0.75 : 0
  U.uDig.value = sand ? 1 : 0
  U.uFlow.value = sand ? params.flow * 6 : 0
  U.uTime.value += dt
  U.uDamp.value = params.wobble
  // xy pass, then depth pass
  U.uZ.value = 0; U.uPrev.value = fieldA.texture
  renderer.setRenderTarget(fieldB); renderer.render(fieldScene, fieldCam);
  [fieldA, fieldB] = [fieldB, fieldA]
  U.uZ.value = 1; U.uPrev.value = zA.texture
  renderer.setRenderTarget(zB); renderer.render(fieldScene, fieldCam);
  [zA, zB] = [zB, zA]
  renderer.setRenderTarget(null)
  material.uniforms.uField.value = fieldA.texture
  material.uniforms.uFieldZ.value = zA.texture
}
controls.addEventListener('start', () => (controls.dragging = true))
controls.addEventListener('end', () => (controls.dragging = false))

renderer.setClearColor(params.background, 1) // alpha canvas: opaque until the webcam background is on
load(VIDEO_URL)
const clock = new THREE.Clock()
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 1 / 30)
  material.uniforms.time.value = clock.elapsedTime
  stepField(dt)
  controls.update()
  renderer.render(scene, camera)
})
