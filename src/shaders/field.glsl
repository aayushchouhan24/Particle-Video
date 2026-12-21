// Spring field over the video plane: rg = particle offset (plane uv units), ba = its velocity.
// Colliders (mouse or hand joints) drag the field with their own speed and push it outwards;
// a spring pulls every offset back to zero, so particles get thrown, then wobble home.
precision highp float;
#define MAX_COL 42
uniform sampler2D uPrev;
uniform float uDt, uAspect, uRadius, uPush, uDrag, uSpring, uDamp, uMax;
uniform int uCount;
uniform vec4 uCol[MAX_COL]; // xy = uv position, zw = uv velocity per second
uniform vec2 uFrom[MAX_COL]; // where each collider was last frame: it sweeps the whole segment, so fast moves stay one smooth stroke
varying vec2 vUv;

void main() {
    vec4 s = texture2D(uPrev, vUv);
    vec2 off = s.rg, vel = s.ba;
    vel -= off * uSpring * uDt;
    for (int i = 0; i < MAX_COL; i++) {
        if (i >= uCount) break;
        vec2 asp = vec2(uAspect, 1.);
        vec2 pa = (vUv + off - uFrom[i]) * asp, ba = (uCol[i].xy - uFrom[i]) * asp;
        vec2 d = pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0., 1.);
        float fall = smoothstep(uRadius, 0., length(d));
        vel = mix(vel, uCol[i].zw, clamp(fall * uDrag * uDt, 0., 1.));
        vel += normalize(d + 1e-5) / vec2(uAspect, 1.) * fall * uPush * uDt;
    }
    vel *= exp(-uDamp * uDt);
    off += vel * uDt;
    float l = length(off);
    if (l > uMax) off *= uMax / l;
    gl_FragColor = vec4(off, vel);
}
