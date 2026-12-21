// Mouse and webcam hands for Particle Video, with the exact physics of Text From Shader (src/index.js step()),
// run per particle on the GPU (vel.glsl, off.glsl). Text's world units are 7.5 per screen height; here
// lengths are in video-plane heights, so every Text value is divided by 7.5 (W) and the feel matches.
import * as THREE from 'three'
import { GPUComputationRenderer } from 'three/examples/jsm/misc/GPUComputationRenderer.js'
import velShader from './vel.glsl'
import offShader from './off.glsl'
import fieldShader from './field.glsl'

const W = 7.5, MAX_COL = 60
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [9, 10], [10, 11], [11, 12], [13, 14], [14, 15], [15, 16], [17, 18], [18, 19], [19, 20]]
const PALM = [[0, 5], [0, 9], [0, 13], [0, 17], [5, 9], [9, 13], [13, 17], [5, 17], [1, 5]]

// read in the vertex shader: the offset is in screen heights, applied in view space, so it lines up with the cursor
export const displaceChunk = /* glsl */ `
uniform sampler2D tSandOff;
uniform float uTanHalf;
uniform float uSilk, uFieldMode;
vec3 touchView(vec2 uv, float dist) { return texture2D(tSandOff, uv).xyz * 2. * uTanHalf * dist * (1. - uFieldMode); }
// old modes (spring sheet, dust + silk): offset from the spring field, in object space (v5 build, unchanged)
uniform sampler2D uField, uFieldZ;
vec3 fieldOffset(vec2 uv, vec3 random, vec2 plane) {
    if (uFieldMode < .5) return vec3(0.);
    vec2 off = texture2D(uField, uv).rg;
    float m = length(off);
    vec2 dir = off / (m + 1e-5), side = vec2(-dir.y, dir.x);
    float r1 = fract(random.x * 7.13), r2 = fract(random.y * 3.71) - .5, r3 = fract(random.z * 5.29);
    float hit = m * plane.y;
    vec3 dust = vec3(dir * hit * (.25 + 1.5 * r1) + side * hit * r2 * 2.2, hit * (.4 + 3. * r3));
    vec3 silk = vec3(off * plane, hit * 1.2);
    vec3 p = mix(dust, silk, uSilk);
    p.z += texture2D(uFieldZ, uv).r * plane.y * mix(.5 + 1.5 * r3, 1., uSilk);
    return p;
}
`
const MAX_CELLS = 1 << 20 // the sim grid is capped near 1M cells; denser videos share a cell between a few particles

export function createSand({ renderer, camera, material, folder, onCamBg = () => {} }) {
  // same controls and defaults as Text From Shader's Physics panel
  const P = { mode: 'sand', feel: 'sand', flow: 1, spring: 22, heal: 0.35, damping: 3.2, force: 40, radius: 0.9, handSize: 1, mouse: true, camBg: false, hands: false }
  const uniforms = { tSandOff: { value: null }, uTanHalf: { value: 1 }, uField: { value: null }, uFieldZ: { value: null }, uSilk: { value: 0 }, uFieldMode: { value: 0 } }
  let gpu = null, vOff, vVel, size = 0

  function resize(cols, rows) {
    const k = Math.min(1, Math.sqrt(MAX_CELLS / (cols * rows)))
    const sx = Math.max(1, Math.round(cols * k)), sy = Math.max(1, Math.round(rows * k))
    gpu?.dispose()
    gpu = new GPUComputationRenderer(sx, sy, renderer)
    gpu.setDataType(THREE.HalfFloatType)
    vOff = gpu.addVariable('tOff', offShader, gpu.createTexture())
    vVel = gpu.addVariable('tVel', velShader, gpu.createTexture())
    gpu.setVariableDependencies(vOff, [vOff, vVel])
    gpu.setVariableDependencies(vVel, [vOff, vVel])
    const u = (value) => ({ value }), M = material.uniforms
    Object.assign(vOff.material.uniforms, { uDt: u(0) })
    Object.assign(vVel.material.uniforms, {
      videoTexture: M.videoTexture, uPlane: M.uPlane, uDepth: M.uDepth, uWave: M.uWave, uScale: M.uScale,
      uViewProj: u(new THREE.Matrix4()), uT: u(0), uScreenAsp: u(1), uBox: u(new THREE.Vector4()),
      uDt: u(0), uTime: u(0), uFeel: u(0), uSpring: u(0), uDamp: u(0), uForce: u(0), uHeal: u(0), uFlow: u(0),
      uCount: u(0), uA: u([...Array(MAX_COL)].map(() => new THREE.Vector4())), uV: u([...Array(MAX_COL)].map(() => new THREE.Vector4())), uR: u([...Array(MAX_COL)].map(() => new THREE.Vector2())),
    })
    const err = gpu.init()
    if (err) console.error(err)
  }

  // Mouse: Text moves the collider from last step's spot to the cursor, velocity capped at 25 world/s
  let pointer = null, moved = false
  const mouse = { on: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0 }
  const el = renderer.domElement
  el.addEventListener('pointermove', (e) => { pointer = [(e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1]; moved = true })
  el.addEventListener('pointerleave', () => (pointer = null))

  // Webcam: one stream for hands and the optional background (mirrored, cover, between page and canvas)
  const cam = Object.assign(document.createElement('video'), { muted: true, playsInline: true })
  cam.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1);filter:brightness(.45) saturate(.8);z-index:0;display:none'
  document.body.prepend(cam)
  el.style.position = 'relative'; el.style.zIndex = 1
  document.head.append(Object.assign(document.createElement('style'), { textContent: '.tp-dfwv{z-index:3}' }))
  let camP = null
  const getCam = () => (camP ||= navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } }).then(async (st) => { cam.srcObject = st; await cam.play(); return cam }))
  async function toggleCamBg() {
    try { await getCam() } catch { alert('Camera unavailable.'); return }
    P.camBg = !P.camBg
    cam.style.display = P.camBg ? 'block' : 'none'
    onCamBg(P.camBg)
  }
  const camToNdc = (px, py) => {
    const vw = cam.videoWidth || 16, vh = cam.videoHeight || 9, sc = Math.max(innerWidth / vw, innerHeight / vh)
    const sx = innerWidth / 2 + (0.5 - px) * vw * sc, sy = innerHeight / 2 + (py - 0.5) * vh * sc
    return [(sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1]
  }
  const toH = (nx, ny) => [nx * 0.5 * innerWidth / innerHeight, ny * 0.5] // screen heights, from the screen centre

  // Hands: same as Text: finger and palm capsules, depth from MediaPipe z plus apparent size
  const hs = [{ ref: 0, prev: null }, { ref: 0, prev: null }]
  let handCaps = []
  async function startHands() {
    if (P.hands) return
    P.hands = true
    try {
      const cdn = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
      const { FilesetResolver, HandLandmarker } = await import(/* webpackIgnore: true */ cdn + '/vision_bundle.mjs')
      const files = await FilesetResolver.forVisionTasks(cdn + '/wasm')
      const tracker = await HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate: 'GPU' },
        runningMode: 'VIDEO', numHands: 2,
      })
      await getCam()
      let last = performance.now()
      const loop = () => {
        const now = performance.now(), dt = Math.max(8, now - last) / 1000
        last = now
        const res = (tracker.detectForVideo(cam, now).landmarks || []).slice(0, 2), caps = []
        const cl = (q, m) => THREE.MathUtils.clamp(q, -m, m)
        for (let hi = 0; hi < 2; hi++) {
          const lm = res[hi], st = hs[hi]
          if (!lm) { st.prev = null; st.ref = 0; continue }
          const pts = lm.map((p) => toH(...camToNdc(p.x, p.y)))
          if (pts.some((q) => !q)) continue
          const size = Math.hypot(pts[0][0] - pts[9][0], pts[0][1] - pts[9][1]) // wrist to middle knuckle, bigger = closer
          st.ref = st.ref ? st.ref + (size - st.ref) * 0.01 : size
          const depth = cl((size / st.ref - 1) * 6, 3) / W
          const cur = pts.map(([x, y], i) => {
            const z = depth - lm[i].z * 10 / W, o = st.prev?.[i]
            return { x, y, z, vx: o ? cl((x - o.x) / dt, 40 / W) : 0, vy: o ? cl((y - o.y) / dt, 40 / W) : 0, vz: o ? cl((z - o.z) / dt, 40 / W) : 0 }
          })
          st.prev = cur
          const finger = size * 0.22 * (size / st.ref) * P.handSize, palm = size * 0.42 * (size / st.ref) * P.handSize
          for (const [list, r] of [[BONES, finger], [PALM, palm]]) for (const [i, k] of list) {
            const A = cur[i], B = cur[k]
            caps.push({ ax: A.x, ay: A.y, bx: B.x, by: B.y, r, z: (A.z + B.z) / 2, vx: (A.vx + B.vx) / 2, vy: (A.vy + B.vy) / 2, vz: (A.vz + B.vz) / 2 })
          }
        }
        handCaps = caps
        requestAnimationFrame(loop)
      }
      loop()
    } catch (err) {
      console.error(err)
      P.hands = false
      alert('Camera unavailable: use the mouse.')
    }
  }

  // Old modes, each with its own settings (v2 spring sheet, v5 dust + silk)
  const F = {
    sheet: { radius: 0.12, force: 1, spring: 14, wobble: 2.2 },
    dust: { feel: 'dust', radius: 0.08, force: 1, spring: 26, wobble: 4 },
  }
  const DUST_FEELS = { dust: { radius: 0.08, spring: 26, wobble: 4 }, silk: { radius: 0.12, spring: 14, wobble: 2.2 } }

  if (folder) {
    const groups = { sand: [], sheet: [], dust: [] }
    const show = () => { for (const k in groups) for (const b of groups[k]) b.hidden = k !== P.mode }
    folder.addBinding(P, 'mode', { options: { 'spring sheet': 'sheet', 'dust + silk': 'dust', 'sand / old / silk': 'sand' } }).on('change', () => { show(); clearField() })
    folder.addButton({ title: 'Use my hands (webcam)' }).on('click', startHands)
    folder.addButton({ title: 'Webcam background on/off' }).on('click', toggleCamBg)
    folder.addBinding(P, 'mouse', { label: 'mouse pushes' })
    groups.sand.push(
      folder.addBinding(P, 'feel', { options: { sand: 'sand', 'old (bouncy)': 'spring', silk: 'silk' } }),
      folder.addBinding(P, 'flow', { label: 'heal swirl', min: 0, max: 3 }),
      folder.addBinding(P, 'spring', { label: 'pull to shape', min: 4, max: 60 }),
      folder.addBinding(P, 'heal', { label: 'heal speed', min: 0.05, max: 2 }),
      folder.addBinding(P, 'damping', { min: 0.5, max: 10 }),
      folder.addBinding(P, 'force', { label: 'push force', min: 5, max: 120 }),
      folder.addBinding(P, 'radius', { label: 'mouse radius', min: 0.2, max: 3 }),
      folder.addBinding(P, 'handSize', { label: 'hand thickness', min: 0.3, max: 3 }),
    )
    const d = F.dust
    groups.dust.push(folder.addBinding(d, 'feel', { options: { dust: 'dust', silk: 'silk' } }).on('change', ({ value }) => { Object.assign(d, DUST_FEELS[value]); folder.refresh() }))
    for (const k of ['sheet', 'dust']) groups[k].push(
      folder.addBinding(F[k], 'radius', { min: 0.03, max: 0.4, step: 0.01 }),
      folder.addBinding(F[k], 'force', { min: 0, max: 3, step: 0.05 }),
      folder.addBinding(F[k], 'spring', { label: 'spring back', min: 2, max: 40 }),
      folder.addBinding(F[k], 'wobble', { label: 'damping', min: 0.5, max: 8, step: 0.1 }),
    )
    show()
  }

  // Spring field for the old modes, simulated in ping-pong render targets (field.glsl)
  const FIELD = 128
  const rt = () => new THREE.WebGLRenderTarget(FIELD, FIELD, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  let fA = rt(), fB = rt(), zA = rt(), zB = rt()
  const vecs = (V) => [...Array(MAX_COL)].map(() => new V())
  const fieldMat = new THREE.ShaderMaterial({
    uniforms: {
      uPrev: { value: null }, uMax: { value: 0.22 }, uDt: { value: 0 }, uAspect: { value: 16 / 9 }, uPush: { value: 0 }, uDrag: { value: 0 }, uSpring: { value: 0 }, uDamp: { value: 0 },
      uCount: { value: 0 }, uZ: { value: 0 }, uFrom: { value: vecs(THREE.Vector2) }, uCol: { value: vecs(THREE.Vector4) }, uExt: { value: vecs(THREE.Vector4) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: fieldShader,
  })
  const fScene = new THREE.Scene(), fCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  fScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fieldMat))
  function clearField() {
    for (const t of [fA, fB, zA, zB]) { renderer.setRenderTarget(t); renderer.clear() }
    renderer.setRenderTarget(null)
  }
  clearField()

  // screen point -> uv on the video plane (z = 0), as the old builds did
  const ray = new THREE.Raycaster(), hitP = new THREE.Vector3(), plane0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
  const ndcToUv = (nx, ny) => {
    const p = material.uniforms.uPlane.value
    ray.setFromCamera({ x: nx, y: ny }, camera)
    return ray.ray.intersectPlane(plane0, hitP) ? [hitP.x / p.x + 0.5, hitP.y / p.y + 0.5] : null
  }
  const hToUv = (x, y) => ndcToUv(x * 2 * innerHeight / innerWidth, y * 2) // inverse of toH
  const fm = { on: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, last: 0 }
  el.addEventListener('pointermove', () => (fm.last = performance.now()))

  function stepField(dt, active) {
    const U = fieldMat.uniforms, p = material.uniforms.uPlane.value, asp = p.x / p.y, S = F[P.mode]
    const caps = []
    // hands: the same capsules as sand mode, moved from screen heights onto the plane
    for (const c of handCaps) {
      const A = hToUv(c.ax, c.ay), B = hToUv(c.bx, c.by), V = hToUv(c.bx + c.vx * 0.02, c.by + c.vy * 0.02), R = hToUv(c.bx + c.r, c.by)
      if (!A || !B || !V || !R) continue
      caps.push({ ax: A[0], ay: A[1], bx: B[0], by: B[1], vx: (V[0] - B[0]) / 0.02, vy: (V[1] - B[1]) / 0.02, r: Math.hypot((R[0] - B[0]) * asp, R[1] - B[1]), z: c.z * 0.5, vz: c.vz * 0.5 })
      if (caps.length >= MAX_COL) break
    }
    if (!caps.length && P.mouse && pointer && active) {
      const uv = ndcToUv(pointer[0], pointer[1])
      if (uv) {
        // sweep from last frame's position, so fast strokes stay one smooth line
        if (fm.on) { fm.vx = THREE.MathUtils.clamp((uv[0] - fm.x) / dt, -6, 6); fm.vy = THREE.MathUtils.clamp((uv[1] - fm.y) / dt, -6, 6) } else fm.vx = fm.vy = 0
        fm.px = fm.on ? fm.x : uv[0]; fm.py = fm.on ? fm.y : uv[1]
        fm.x = uv[0]; fm.y = uv[1]; fm.on = true
        if (performance.now() - fm.last > 60) fm.vx = fm.vy = 0 // resting cursor only pushes
        caps.push({ ax: fm.px, ay: fm.py, bx: fm.x, by: fm.y, vx: fm.vx, vy: fm.vy, r: S.radius, z: 0, vz: 0 })
      } else fm.on = false
    } else fm.on = false
    caps.forEach((c, i) => {
      U.uFrom.value[i].set(c.ax, c.ay)
      U.uCol.value[i].set(c.bx, c.by, c.vx, c.vy)
      U.uExt.value[i].set(c.r, c.z, c.vz, 0)
    })
    U.uCount.value = caps.length
    U.uDt.value = dt
    U.uAspect.value = asp
    const silk = P.mode === 'sheet' || S.feel === 'silk'
    U.uPush.value = S.force * (silk ? 1.2 : 2.2)
    U.uMax.value = silk ? 0.6 : 0.22
    U.uDrag.value = S.force * (silk ? 14 : 5)
    U.uSpring.value = S.spring
    U.uDamp.value = S.wobble
    U.uZ.value = 0; U.uPrev.value = fA.texture
    renderer.setRenderTarget(fB); renderer.render(fScene, fCam);
    [fA, fB] = [fB, fA]
    U.uZ.value = 1; U.uPrev.value = zA.texture
    renderer.setRenderTarget(zB); renderer.render(fScene, fCam);
    [zA, zB] = [zB, zA]
    renderer.setRenderTarget(null)
    uniforms.uField.value = fA.texture
    uniforms.uFieldZ.value = zA.texture
    uniforms.uSilk.value = silk ? 1 : 0
  }

  let T = 0
  function step(dt, active = true) {
    uniforms.uFieldMode.value = P.mode === 'sand' ? 0 : 1
    if (P.mode !== 'sand') { moved = false; return stepField(dt, active) }
    if (!gpu) return
    T += dt
    let caps = handCaps
    if (!caps.length && P.mouse && pointer && active) {
      const q = toH(pointer[0], pointer[1])
      if (q) {
        if (mouse.on && moved) { mouse.vx = THREE.MathUtils.clamp((q[0] - mouse.x) / dt, -25 / W, 25 / W); mouse.vy = THREE.MathUtils.clamp((q[1] - mouse.y) / dt, -25 / W, 25 / W) }
        mouse.px = mouse.on ? mouse.x : q[0]; mouse.py = mouse.on ? mouse.y : q[1]
        mouse.x = q[0]; mouse.y = q[1]; mouse.on = true
        caps = [{ ax: mouse.px, ay: mouse.py, bx: mouse.x, by: mouse.y, r: P.radius / W * (P.feel === 'silk' ? 1.8 : 1), z: 0, vx: mouse.vx, vy: mouse.vy, vz: 0, flat: 1 }]
      } else mouse.on = false
    } else mouse.on = false
    moved = false
    mouse.vx *= 0.8; mouse.vy *= 0.8
    const U = vVel.material.uniforms
    caps = caps.slice(0, MAX_COL)
    caps.forEach((c, i) => { U.uA.value[i].set(c.ax, c.ay, c.bx, c.by); U.uV.value[i].set(c.vx, c.vy, c.vz, c.z); U.uR.value[i].set(c.r, c.flat || 0) })
    U.uCount.value = caps.length
    // box around every collider, so far cells skip the loop
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const c of caps) { x0 = Math.min(x0, c.ax - c.r, c.bx - c.r); y0 = Math.min(y0, c.ay - c.r, c.by - c.r); x1 = Math.max(x1, c.ax + c.r, c.bx + c.r); y1 = Math.max(y1, c.ay + c.r, c.by + c.r) }
    U.uBox.value.set(x0, y0, x1, y1)
    camera.updateMatrixWorld()
    U.uViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    U.uScreenAsp.value = innerWidth / innerHeight
    U.uT.value = material.uniforms.time.value * material.uniforms.uSpeed.value
    uniforms.uTanHalf.value = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    U.uDt.value = vOff.material.uniforms.uDt.value = dt
    U.uTime.value = T
    U.uFeel.value = { sand: 0, spring: 1, silk: 2 }[P.feel]
    U.uSpring.value = 6 + P.spring
    U.uDamp.value = P.damping
    U.uForce.value = P.force / W
    U.uHeal.value = P.heal
    U.uFlow.value = P.flow
    gpu.compute()
    uniforms.tSandOff.value = gpu.getCurrentRenderTarget(vOff).texture
  }

  return { uniforms, step, resize, startHands, toggleCamBg, state: P }
}
