uniform float time;
uniform float uScale;
uniform float uDepth;
uniform float uJitter;
uniform float uSpeed;
uniform float uSize;     // 1 = points just touch their neighbours (no gaps)
uniform float uSpacing;  // world distance between neighbouring particles (= px per particle)
uniform float uViewH;    // drawing buffer height in pixels
uniform bool uRound;
uniform float uThreshold;
uniform float uWave;
uniform sampler2D videoTexture;
uniform vec2 uPlane;      // plane size in world units

attribute vec3 random;
varying vec2 vuv;
varying float vLum;
varying float vAlpha;  // fades points that would be thinner than MIN_PX instead of letting them flicker
varying float vShade;  // depth cue: points further back are a little darker, so the picture reads as 3D
uniform float uShade;
uniform float uCamDist;
#define MIN_PX 1.6

void main(){
    vec3 pos = position;
    vec3 c = texture2D(videoTexture, uv).rgb;
    float lum = dot(c, vec3(.299, .587, .114));
    vLum = lum;
    float t = time * uSpeed;

    pos.z += lum * uDepth;
    // jitter in grid steps, so it shimmers without opening holes at any density
    pos.x += cos(t * random.x) * .25 * uSpacing * uJitter;
    pos.y += sin(t * random.y) * .25 * uSpacing * uJitter;
    pos.z += cos(t * random.z) * 4. * uJitter;
    pos.z += sin(pos.x * .02 + t * 2.) * uWave;

    pos.x *= uScale + (sin(pos.y * .01 + t * 2.) * (1. - uScale));
    pos.y *= uScale + (cos(pos.z * .01 + t * 2.) * (1. - uScale));

    vec4 viewPosition = viewMatrix * modelMatrix * vec4(pos, 1.);
    // mouse / hands (Text From Shader physics, src/sand): offset in screen heights, applied facing the camera
    viewPosition.xyz += touchView(uv, -viewPosition.z);
    gl_Position = projectionMatrix * viewPosition;
    // hide points darker than the threshold
    // one grid step, projected to pixels at this depth; round points need a bit more to close the gaps
    float fill = uSpacing * projectionMatrix[1][1] * .5 * uViewH / -viewPosition.z;
    float px = fill * uSize * (1. + .5 * uJitter * .25) * (uRound ? 1.42 : 1.);
    vAlpha = clamp(px * px / (MIN_PX * MIN_PX), .15, 1.);
    gl_PointSize = lum < uThreshold ? 0. : max(MIN_PX, px);
    vShade = 1. - uShade * smoothstep(-.3, 1., (-viewPosition.z - uCamDist) / (uDepth + uPlane.y * .5));
    vuv = uv;
}
