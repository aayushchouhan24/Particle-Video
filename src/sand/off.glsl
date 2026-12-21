uniform float uDt;
void main() {
    vec2 st = gl_FragCoord.xy / resolution.xy;
    gl_FragColor = vec4(texture2D(tOff, st).xyz + texture2D(tVel, st).xyz * uDt, 1.);
}
