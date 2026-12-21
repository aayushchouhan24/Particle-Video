// Per-particle physics, ported 1:1 from Text From Shader's step(). Collisions happen in SCREEN space, against
// where each cell is actually drawn (video depth, wave, swirl and camera angle included), so a hand or cursor
// pushes exactly the particles under it. Lengths are in screen heights (Text's world units / 7.5).
// One texel = one cell of the video grid (shared by the particles over it).
// tOff: xyz = offset from home (screen heights); tVel: xyz = velocity, w = "sand" (1 right after a hit, fades to 0).
#define MAX_COL 60
uniform sampler2D videoTexture;
uniform vec2 uPlane;
uniform mat4 uViewProj;
uniform float uDepth, uWave, uScale, uT, uScreenAsp;
uniform float uDt, uTime, uFeel, uSpring, uDamp, uForce, uHeal, uFlow;
uniform vec4 uBox; // screen-space box around all colliders: cells outside it skip the collider loop
uniform int uCount;
uniform vec4 uA[MAX_COL]; // capsule start xy, end zw
uniform vec4 uV[MAX_COL]; // capsule velocity xyz, depth w
uniform vec2 uR[MAX_COL]; // radius, 1 = mouse

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
    vec2 st = gl_FragCoord.xy / resolution.xy;
    vec3 off = texture2D(tOff, st).xyz;
    vec4 v4 = texture2D(tVel, st);
    vec3 vel = v4.xyz;
    bool sand = uFeel < .5, silk = uFeel > 1.5;
    float g = sand ? max(0., v4.w - uDt * uHeal) : 0.;

    // where this cell is drawn (same steps as vertex.glsl, minus per-particle jitter)
    vec3 pos = vec3((st - .5) * uPlane, 0.);
    pos.z += dot(texture2D(videoTexture, st).rgb, vec3(.299, .587, .114)) * uDepth;
    pos.z += sin(pos.x * .02 + uT * 2.) * uWave;
    pos.x *= uScale + sin(pos.y * .01 + uT * 2.) * (1. - uScale);
    pos.y *= uScale + cos(pos.z * .01 + uT * 2.) * (1. - uScale);
    vec4 clip = uViewProj * vec4(pos, 1.);
    vec2 p = clip.xy / clip.w * .5 * vec2(uScreenAsp, 1.) + off.xy;
    bool near = clip.w > 0. && uCount > 0 && p.x > uBox.x && p.y > uBox.y && p.x < uBox.z && p.y < uBox.w;

    // at rest and nothing near: nothing to do
    if (!near && g == 0. && dot(off, off) + dot(vel, vel) < 1e-10) { gl_FragColor = vec4(0.); return; }

    float rnd = hash(st);
    float sp = length(vel);
    // sand: a hit grain slides to a stop on friction, rests, then flows home slowly (pull grows as g fades), no bounce
    float k = uSpring * (1. - g * (.85 + .15 * min(1., sp * 7.5)));
    vel -= off * k * uDt;
    if (g > 0. && g < .85 && uFlow > 0.) {
        // healing: a slow flow field bends each grain's way home, like a scatter played in reverse
        float a = sin(p.x * 6. + uTime * .6) * 2.2 + cos(p.y * 8.25 - uTime * .4) * 2.2 + rnd;
        vel.xy += vec2(cos(a), sin(a)) * min(.2, length(off.xy)) * uFlow * g * 5. * uDt;
    }
    if (near) for (int i = 0; i < MAX_COL; i++) {
        if (i >= uCount) break;
        vec2 A = uA[i].xy, ba = uA[i].zw - A, pa = p - A;
        float bb = dot(ba, ba);
        vec2 d = pa - ba * (bb > 1e-8 ? clamp(dot(pa, ba) / bb, 0., 1.) : 0.);
        float r = uR[i].x, d2 = dot(d, d);
        if (d2 >= r * r) continue;
        float dl = sqrt(d2) + 1e-4, push = 1. - dl / r;
        vec3 cv = uV[i].xyz;
        bool isMouse = uR[i].y > .5;
        if (silk) {
            // silk: points take on the cursor's motion smoothly, so the picture stretches and folds like cloth
            float w = push * push * (3. - 2. * push);
            vel.xy += (cv.xy - vel.xy) * w * .35 + d / dl * w * .8 * uDt;
            vel.z += (isMouse ? length(cv.xy) * .0067 : (uV[i].w - off.z) * 4. * uDt) * w;
            continue;
        }
        float shove = 1.;
        if (sand) {
            push *= .4 + 1.2 * rnd; // each grain takes its own share
            shove = min(1., length(cv.xy) / .4); // only a moving hand or cursor digs
            if (shove > .05) g = 1.;
        }
        vel.xy += d / dl * push * uForce * shove * uDt + cv.xy * push * .25;
        vel.z += isMouse ? (rnd - .5) * push * 4. * uDt : ((uV[i].w - off.z) * 6. * uDt + cv.z * .25) * push;
    }
    float damp = exp(-uDamp * uDt);
    vel *= g > 0. ? damp * exp(-g * 7. * uDt) : damp;
    gl_FragColor = vec4(vel, g);
}
