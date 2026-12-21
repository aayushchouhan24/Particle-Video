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
camera.position.set(0, 0, 640)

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
  density: 1, // video pixels per particle (lower = more particles)
  size: 2, shade: 0, depth: 687, scale: 1, jitter: 0, speed: 1, wave: 0, threshold: 0,
  colorMode: 0, tint: '#7cc4ff', brightness: 1, round: false, additive: false,
  playbackRate: 1, playing: true, autoRotate: false, rotateSpeed: 1, background: '#000000',
  particles: 0,
}

const u = (value) => ({ value })
const material = new THREE.ShaderMaterial({
  uniforms: {
    videoTexture: u(videoTexture), time: u(0), uScale: u(params.scale), uDepth: u(params.depth),
    uJitter: u(params.jitter), uSpeed: u(params.speed), uSize: u(params.size), uShade: u(params.shade), uCamDist: u(1), uSpacing: u(params.density), uViewH: u(renderer.getDrawingBufferSize(new THREE.Vector2()).y), uThreshold: u(params.threshold),
    uWave: u(params.wave), uColorMode: u(params.colorMode), uTint: u(new THREE.Color(params.tint)),
    uBrightness: u(params.brightness), uRound: u(params.round),
    uPlane: u(new THREE.Vector2(1, 1)),
  },
  vertexShader: displaceChunk + vertex,
  fragmentShader: fragment,
  transparent: false, // opaque points, depth-tested: no sorting artifacts
})

let points = null
// Straight-on view that fits the whole video on screen
let camFitted = false
function fitCamera() {
  const { x: w, y: h } = material.uniforms.uPlane.value, t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  // pulled back, camera low looking up ~28° (bottom edge nearer and wider), aimed above the centre so the video sits low on screen
  const dist = Math.max(h / 2 / t, w / 2 / (t * camera.aspect)) * 1.45, tilt = THREE.MathUtils.degToRad(28), ty = h * 0.14
  controls.target.set(0, ty, 0)
  camera.position.set(0, ty - Math.sin(tilt) * dist, Math.cos(tilt) * dist)
  controls.update()
}
function build() {
  if (!video.videoWidth) return
  if (points) { points.geometry.dispose(); scene.remove(points) }
  const w = video.videoWidth, h = video.videoHeight, d = params.density
  const geometry = new THREE.PlaneGeometry(w, h, Math.max(1, Math.round(w / d)), Math.max(1, Math.round(h / d)))
  const n = geometry.attributes.position.count
  geometry.setAttribute('random', new THREE.BufferAttribute(new Float32Array(n * 3).map(() => Math.random() * 3), 3))
  points = new THREE.Points(geometry, material)
  scene.add(points)
  touch.resize(Math.max(1, Math.round(w / d)) + 1, Math.max(1, Math.round(h / d)) + 1)
  params.particles = n
  material.uniforms.uPlane.value.set(w, h)
  material.uniforms.uSpacing.value = d
  pane.refresh()
  if (!camFitted) { camFitted = true; fitCamera() }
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
bindU(grid, 'size', 'uSize', { label: 'size (1 = no gaps)', min: 0.2, max: 4, step: 0.05 })
bindU(grid, 'shade', 'uShade', { label: 'depth shading', min: 0, max: 1, step: 0.01 })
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
cam.addButton({ title: 'Reset camera' }).on('click', fitCamera)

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
  renderer.setSize(innerWidth, innerHeight)
  material.uniforms.uViewH.value = renderer.getDrawingBufferSize(new THREE.Vector2()).y
})

// Mouse and webcam hands: Text From Shader's physics, per particle on the GPU (src/sand)
const touch = createSand({
  renderer, camera, material, folder: mouseFolder,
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
  material.uniforms.uCamDist.value = camera.position.distanceTo(controls.target)
  renderer.render(scene, camera)
})
