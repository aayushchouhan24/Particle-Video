varying vec2 vuv;
varying float vLum;
varying float vAlpha;
varying float vShade;
uniform sampler2D videoTexture;
uniform int uColorMode; // 0 video, 1 mono, 2 tint
uniform vec3 uTint;
uniform float uBrightness;
uniform bool uRound;

void main() {
    // round points get a soft, anti-aliased edge so fine particles stay clean
    float d = length(gl_PointCoord - .5);
    if (uRound && d > .5) discard;
    float a = vAlpha * (uRound ? smoothstep(.5, .32, d) : 1.);
    if (a < .02) discard;
    vec3 c = texture2D(videoTexture, vuv).rgb;
    if (uColorMode == 1) c = vec3(vLum);
    else if (uColorMode == 2) c = uTint * vLum;
    gl_FragColor = vec4(c * uBrightness * vShade, a);
}
