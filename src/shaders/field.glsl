// Spring fields over the video plane, one pass each:
//   xy pass (uZ = 0): rg = particle offset (plane uv units), ba = its velocity
//   z pass  (uZ = 1): r = depth offset (plane height units), g = its velocity
// Colliders are capsules (mouse stroke, or the bones and palm of a hand). They drag the field with their
// own speed, push it outwards and pull it to their depth; a spring brings every offset back to zero.
precision highp float;
#define MAX_COL 60
uniform sampler2D uPrev;
uniform float uDt, uAspect, uPush, uDrag, uSpring, uDamp, uMax;
uniform float uHold; // the spring only heals what has come to rest (speed below uHold): sand lies where it was thrown, then flows back
uniform float uEdge; // 0 = soft falloff, near 1 = hard brush edge
uniform int uCount, uZ;
uniform vec2 uFrom[MAX_COL]; // capsule start (uv)
uniform vec4 uCol[MAX_COL];  // xy = capsule end (uv), zw = velocity (uv per second)
uniform vec4 uExt[MAX_COL];  // x = radius (plane height units), y = depth, z = depth velocity
varying vec2 vUv;

void main() {
    vec4 s = texture2D(uPrev, vUv);
    vec2 asp = vec2(uAspect, 1.);
    if (uZ == 1) {
        float z = s.r, vz = s.g;
        vz -= z * uSpring * (1. - smoothstep(0., uHold, abs(vz))) * uDt;
        for (int i = 0; i < MAX_COL; i++) {
            if (i >= uCount) break;
            vec2 pa = (vUv - uFrom[i]) * asp, ba = (uCol[i].xy - uFrom[i]) * asp;
            vec2 d = pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0., 1.);
            float fall = smoothstep(uExt[i].x, uExt[i].x * uEdge, length(d));
            vz = mix(vz, uExt[i].z, clamp(fall * uDrag * uDt, 0., 1.));
            vz += (uExt[i].y - z) * fall * 8. * uDt;
        }
        vz *= exp(-uDamp * uDt);
        z = clamp(z + vz * uDt, -uMax * 2., uMax * 2.);
        gl_FragColor = vec4(z, vz, 0., 0.);
        return;
    }
    vec2 off = s.rg, vel = s.ba;
    vel -= off * uSpring * (1. - smoothstep(0., uHold, length(vel))) * uDt;
    for (int i = 0; i < MAX_COL; i++) {
        if (i >= uCount) break;
        vec2 pa = (vUv + off - uFrom[i]) * asp, ba = (uCol[i].xy - uFrom[i]) * asp;
        vec2 d = pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0., 1.);
        float fall = smoothstep(uExt[i].x, uExt[i].x * uEdge, length(d));
        vel = mix(vel, uCol[i].zw, clamp(fall * uDrag * uDt, 0., 1.));
        vel += normalize(d + 1e-5) / asp * fall * uPush * uDt;
    }
    vel *= exp(-uDamp * uDt);
    off += vel * uDt;
    float l = length(off);
    if (l > uMax) off *= uMax / l;
    gl_FragColor = vec4(off, vel);
}
