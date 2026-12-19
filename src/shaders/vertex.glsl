uniform float time;
uniform float uScale;
uniform float uDepth;
uniform float uJitter;
uniform float uSpeed;
uniform float uSize;
uniform float uThreshold;
uniform float uWave;
uniform sampler2D videoTexture;
uniform vec2 uMouse; // pointer in normalised device coordinates
uniform float uAspect;
uniform float uMouseRadius;
uniform float uMouseForce;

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

    // push away from the mouse, and lift towards the camera
    vec4 clip = projectionMatrix * viewMatrix * modelMatrix * vec4(pos, 1.);
    vec2 away = clip.xy / clip.w - uMouse;
    away.x *= uAspect;
    float push = smoothstep(uMouseRadius, 0., length(away)) * uMouseForce;
    pos.xy += normalize(away + 1e-4) * push;
    pos.z += push * 1.5;

    pos.x *= uScale + (sin(pos.y * .01 + t * 2.) * (1. - uScale));
    pos.y *= uScale + (cos(pos.z * .01 + t * 2.) * (1. - uScale));

    vec4 viewPosition = viewMatrix * modelMatrix * vec4(pos, 1.);
    gl_Position = projectionMatrix * viewPosition;
    // hide points darker than the threshold
    gl_PointSize = lum < uThreshold ? 0. : uSize * 800. / -viewPosition.z;
    vuv = uv;
}
