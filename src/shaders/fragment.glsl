varying vec2 vuv;
varying float vLum;
varying float vShade;
uniform sampler2D videoTexture;
uniform int uColorMode; // 0 video, 1 mono, 2 tint
uniform vec3 uTint;
uniform float uBrightness;
uniform bool uRound;

void main() {
    // opaque points only: semi-transparent ones overlapping by the million make moiré hatching
    if (uRound && length(gl_PointCoord - .5) > .5) discard;
    vec3 c = texture2D(videoTexture, vuv).rgb;
    if (uColorMode == 1) c = vec3(vLum);
    else if (uColorMode == 2) c = uTint * vLum;
    gl_FragColor = vec4(c * uBrightness * vShade, 1.);
}
