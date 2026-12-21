// Per-particle physics, ported 1:1 from Text From Shader's step() (lengths in plane-height units: Text's world / 7.5).
// tOff: xyz = offset from the particle's home; tVel: xyz = velocity, w = "sand" (1 right after a hit, fades to 0).
#define MAX_COL 60
uniform sampler2D tRest; // x, y = home on the plane (uv), z = per-particle random
uniform float uDt, uTime, uAsp, uFeel, uSpring, uDamp, uForce, uHeal, uFlow;
uniform int uCount;
uniform vec4 uA[MAX_COL]; // capsule start xy, end zw
uniform vec4 uV[MAX_COL]; // capsule velocity xyz, depth w
uniform vec2 uR[MAX_COL]; // radius, 1 = mouse (flat)

void main() {
    vec2 st = gl_FragCoord.xy / resolution.xy;
    vec3 off = texture2D(tOff, st).xyz;
    vec4 v4 = texture2D(tVel, st);
    vec4 rs = texture2D(tRest, st);
    vec3 vel = v4.xyz;
    float rnd = rs.z;
    bool sand = uFeel < .5, silk = uFeel > 1.5;
    float g = sand ? max(0., v4.w - uDt * uHeal) : 0.;
    float sp = length(vel);
    // sand: a hit grain slides to a stop on friction, rests, then flows home slowly (pull grows as g fades), no bounce
    float k = uSpring * (1. - g * (.85 + .15 * min(1., sp * 7.5)));
    vel -= off * k * uDt;
    vec2 p = vec2(rs.x * uAsp, rs.y) + off.xy;
    if (g > 0. && g < .85 && uFlow > 0.) {
        // healing: a slow flow field bends each grain's way home, like a scatter played in reverse
        float a = sin(p.x * 6. + uTime * .6) * 2.2 + cos(p.y * 8.25 - uTime * .4) * 2.2 + rnd;
        float pull = min(.2, length(off.xy)) * uFlow * g * 5. * uDt;
        vel.xy += vec2(cos(a), sin(a)) * pull;
    }
    for (int i = 0; i < MAX_COL; i++) {
        if (i >= uCount) break;
        vec2 A = uA[i].xy, ba = uA[i].zw - A, pa = p - A;
        float bb = dot(ba, ba);
        float h = bb > 1e-8 ? clamp(dot(pa, ba) / bb, 0., 1.) : 0.;
        vec2 d = pa - ba * h;
        float r = uR[i].x, d2 = dot(d, d);
        if (d2 >= r * r) continue;
        float dl = sqrt(d2) + 1e-4, push = 1. - dl / r;
        vec3 cv = uV[i].xyz;
        bool isMouse = uR[i].y > .5;
        if (silk) {
            // silk: points take on the cursor's motion smoothly, so the picture stretches and folds like cloth
            float w = push * push * (3. - 2. * push);
            vel.xy += (cv.xy - vel.xy) * w * .35 + d / dl * w * .8 * uDt;
            vel.z += (isMouse ? length(cv.xy) * .05 * .133 : (uV[i].w - off.z) * 4. * uDt) * w;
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
