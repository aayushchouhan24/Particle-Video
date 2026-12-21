uniform float time;
uniform float uScale;
uniform float uDepth;
uniform float uJitter;
uniform float uSpeed;
uniform float uSize;
uniform float uThreshold;
uniform float uWave;
uniform sampler2D videoTexture;
uniform sampler2D uField; // spring field: rg = offset in plane uv units
uniform sampler2D uFieldZ; // depth field: r = depth offset in plane height units
uniform vec2 uPlane;      // plane size in world units
uniform float uSilk;      // 0 = grains scatter on their own, 1 = silk (moves as one sheet)
uniform float uGrain;     // sand: each grain reads the field at its own nearby spot

attribute vec3 random;
varying vec2 vuv;
varying float vLum;

void main(){
    vec3 pos = position;
    vec3 c = texture2D(videoTexture, uv).rgb;
    float lum = dot(c, vec3(.299, .587, .114));
    vLum = lum;
    float t = time * uSpeed;

    pos.z += lum * uDepth;
    pos.x += cos(t * random.x) * 1.5 * uJitter;
    pos.y += sin(t * random.y) * 1.5 * uJitter;
    pos.z += cos(t * random.z) * 4. * uJitter;
    pos.z += sin(pos.x * .02 + t * 2.) * uWave;

    // mouse / hands: the spring field says how hard this spot was hit; each particle reacts on its own
    // (own strength, sideways spray and lift), so they scatter like dust instead of stretching as one sheet
    float r1 = fract(random.x * 7.13), r2 = fract(random.y * 3.71) - .5, r3 = fract(random.z * 5.29);
    vec2 fuv = uv + vec2(r2, r1 - .5) * uGrain * .012; // sand: each grain reads a nearby spot, so neighbours don't move as one
    vec2 off = texture2D(uField, fuv).rg;
    float m = length(off);
    vec2 dir = off / (m + 1e-5), side = vec2(-dir.y, dir.x);
    float hit = m * uPlane.y;
    vec3 dust = vec3(dir * hit * (.25 + 1.5 * r1) + side * hit * r2 * 2.2, hit * (.4 + 3. * r3));
    vec3 silk = vec3(off * uPlane, hit * 1.2);
    pos += mix(dust, silk, uSilk);
    pos.z += texture2D(uFieldZ, fuv).r * uPlane.y * mix(.5 + 1.5 * r3, 1., uSilk);

    pos.x *= uScale + (sin(pos.y * .01 + t * 2.) * (1. - uScale));
    pos.y *= uScale + (cos(pos.z * .01 + t * 2.) * (1. - uScale));

    vec4 viewPosition = viewMatrix * modelMatrix * vec4(pos, 1.);
    gl_Position = projectionMatrix * viewPosition;
    // hide points darker than the threshold
    gl_PointSize = lum < uThreshold ? 0. : uSize * 800. / -viewPosition.z;
    vuv = uv;
}
