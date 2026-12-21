import './styles.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Pane } from 'tweakpane'
import vertex from './shaders/vertex.glsl'
import fragment from './shaders/fragment.glsl'
import { createSand, displaceChunk } from './sand/sand.js'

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
  particles: 0,
}

const u = (value) => ({ value })
const material = new THREE.ShaderMaterial({
  uniforms: {
    videoTexture: u(videoTexture), time: u(0), uScale: u(params.scale), uDepth: u(params.depth),
    uJitter: u(params.jitter), uSpeed: u(params.speed), uSize: u(params.size), uThreshold: u(params.threshold),
    uWave: u(params.wave), uColorMode: u(params.colorMode), uTint: u(new THREE.Color(params.tint)),
    uBrightness: u(params.brightness), uRound: u(params.round),
    uPlane: u(new THREE.Vector2(1, 1)),
  },
  vertexShader: displaceChunk + vertex,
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
  touch.resize(geometry)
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

const look = pane.addFolder({ title: 'Colour', expanded: false })
bindU(look, 'colorMode', 'uColorMode', { label: 'mode', options: { video: 0, mono: 1, tint: 2 } })
look.addBinding(params, 'tint').on('change', ({ value }) => material.uniforms.uTint.value.set(value))
bindU(look, 'brightness', 'uBrightness', { min: 0, max: 3, step: 0.05 })
look.addBinding(params, 'additive', { label: 'glow (additive)' }).on('change', ({ value }) => {
  material.blending = value ? THREE.AdditiveBlending : THREE.NormalBlending
  material.depthWrite = !value
  material.needsUpdate = true
})
look.addBinding(params, 'background').on('change', ({ value }) => renderer.setClearColor(value, touch.state.camBg ? 0 : 1))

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

// Mouse and webcam hands: Text From Shader's physics, per particle on the GPU (src/sand)
const ray = new THREE.Raycaster(), hit = new THREE.Vector3(), plane0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
// screen point (NDC) -> uv on the video plane (z = 0)
function toUv(nx, ny) {
  const p = material.uniforms.uPlane.value
  ray.setFromCamera({ x: nx, y: ny }, camera)
  if (!ray.ray.intersectPlane(plane0, hit)) return null
  return [hit.x / p.x + 0.5, hit.y / p.y + 0.5]
}
const touch = createSand({
  renderer, folder: mouseFolder, toUv,
  aspect: () => material.uniforms.uPlane.value.x / material.uniforms.uPlane.value.y,
  onCamBg: (on) => renderer.setClearColor(params.background, on ? 0 : 1),
})
Object.assign(material.uniforms, touch.uniforms)
controls.addEventListener('start', () => (controls.dragging = true))
controls.addEventListener('end', () => (controls.dragging = false))

renderer.setClearColor(params.background, 1) // alpha canvas: opaque until the webcam background is on
load(VIDEO_URL)
const clock = new THREE.Clock()
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 1 / 30)
  material.uniforms.time.value = clock.elapsedTime
  touch.step(dt, !controls.dragging)
  controls.update()
  renderer.render(scene, camera)
})
