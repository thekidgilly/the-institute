/**
 * Simulated camera tilt (Option B). The camera renders the flat map; this pass warps it like a
 * ground plane seen at an angle:
 *
 * - a projective warp (straight lines stay straight): the bottom of the frame is near and large,
 *   the top is far and small
 * - vertical foreshortening (uDepthK): the scene renders with extra height that is squeezed back,
 *   so the floor recedes instead of just leaning
 * - atmospheric haze and a soft focus falloff toward the far edge, like a long lens
 *
 * With uPitch = 0 the pass is an exact copy. uTop says which end of outTexCoord.y is the top
 * of the screen (Phaser render targets are flipped).
 */
export const PERSPECTIVE_FRAG = `
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 uResolution;
uniform float uPitch;
uniform float uDepthK;
uniform float uTop;
uniform vec3 uFog;
uniform float uFocus;
// The camera's viewport in canvas pixels (x, y from the top, width, height). A camera post pass
// draws a full-canvas quad; everything outside the viewport is left alone.
uniform vec4 uRect;
varying vec2 outTexCoord;

// Canvas texture coordinates <-> viewport-local coordinates (x 0..1, y 0..1 from the bottom).
vec2 toLocal(vec2 uv) {
  float sx = uv.x * uResolution.x;
  float syTop = mix(uv.y, 1.0 - uv.y, uTop) * uResolution.y;
  return vec2((sx - uRect.x) / uRect.z, 1.0 - (syTop - uRect.y) / uRect.w);
}
vec2 toUv(vec2 l) {
  float vTop = (uRect.y + (1.0 - l.y) * uRect.w) / uResolution.y;
  return vec2((uRect.x + l.x * uRect.z) / uResolution.x, mix(vTop, 1.0 - vTop, uTop));
}

vec2 warp(vec2 uv) {
  vec2 l = toLocal(uv);
  float t = uPitch * 1.25;
  float w = 1.0 - t * (l.y - 0.5);
  float m = 1.0 - t * 0.5;
  return toUv(vec2(0.5 + (l.x - 0.5) * (m / uDepthK) / w, 0.5 + (l.y - 0.5) * m / w));
}

void main() {
  vec2 uv = outTexCoord;
  vec2 l = toLocal(uv);
  if (l.x < 0.0 || l.x > 1.0 || l.y < 0.0 || l.y > 1.0) discard;
  if (uPitch <= 0.001) {
    gl_FragColor = texture2D(uMainSampler, uv);
    return;
  }
  float yb = l.y;
  vec2 src = warp(uv);
  vec3 col = texture2D(uMainSampler, src).rgb;

  // Focus falls off away from the subject (a little below centre), more at the far edge.
  float off = abs(yb - 0.45);
  float blur = smoothstep(0.18, 0.55, off) * uPitch * uFocus * (yb > 0.45 ? 1.0 : 0.55);
  if (blur > 0.02) {
    vec2 px = 1.0 / uResolution * blur * 3.5;
    vec3 acc = col;
    acc += texture2D(uMainSampler, warp(uv + vec2(px.x, 0.0))).rgb;
    acc += texture2D(uMainSampler, warp(uv - vec2(px.x, 0.0))).rgb;
    acc += texture2D(uMainSampler, warp(uv + vec2(0.0, px.y))).rgb;
    acc += texture2D(uMainSampler, warp(uv - vec2(0.0, px.y))).rgb;
    acc += texture2D(uMainSampler, warp(uv + px)).rgb;
    acc += texture2D(uMainSampler, warp(uv - px)).rgb;
    acc += texture2D(uMainSampler, warp(uv + vec2(px.x, -px.y))).rgb;
    acc += texture2D(uMainSampler, warp(uv + vec2(-px.x, px.y))).rgb;
    col = mix(col, acc / 9.0, clamp(blur * 1.6, 0.0, 1.0));
  }

  // Distance haze toward the horizon.
  float haze = smoothstep(0.5, 1.02, yb) * uPitch * 0.6;
  col = mix(col, uFog, haze);
  gl_FragColor = vec4(col, 1.0);
}
`;
