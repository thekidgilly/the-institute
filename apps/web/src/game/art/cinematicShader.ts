/**
 * The cinematic grade, applied to the whole camera as a WebGL post-process (and so captured in
 * recordings too). Written against Phaser's PostFX conventions: uMainSampler + outTexCoord.
 *
 * - a gentle filmic tone curve with cool shadows and warm highlights
 * - a light bloom from a cheap 12-tap blur of the bright parts
 * - soft vignette, faint chromatic fringe toward the edges
 * - fine CRT scanlines and animated film grain
 */
export const CINEMATIC_FRAG = `
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 uResolution;
uniform float uTime;
uniform float uStrength;
uniform float uAlarm;
uniform float uTop;
// Camera viewport in canvas pixels (x, y from the top, width, height); see perspectiveShader.ts.
uniform vec4 uRect;
varying vec2 outTexCoord;

float rand(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 bright(vec2 uv) {
  vec3 c = texture2D(uMainSampler, uv).rgb;
  float l = max(c.r, max(c.g, c.b));
  return c * smoothstep(0.72, 1.0, l);
}

void main() {
  vec2 uv = outTexCoord;
  float sx = uv.x * uResolution.x;
  float syTop = mix(uv.y, 1.0 - uv.y, uTop) * uResolution.y;
  vec2 l = vec2((sx - uRect.x) / uRect.z, (syTop - uRect.y) / uRect.w);
  if (l.x < 0.0 || l.x > 1.0 || l.y < 0.0 || l.y > 1.0) discard;
  vec2 d = l - 0.5;
  float r2 = dot(d, d);

  // Chromatic fringe grows toward the corners.
  vec2 ca = d * r2 * 0.006 * uStrength;
  vec3 col;
  col.r = texture2D(uMainSampler, uv + ca).r;
  col.g = texture2D(uMainSampler, uv).g;
  col.b = texture2D(uMainSampler, uv - ca).b;

  // Bloom: blur only what is already bright (lamps, screens, sconces).
  vec2 px = 1.0 / uResolution;
  vec3 bloom = vec3(0.0);
  float rad = 5.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5235988;
    vec2 o = vec2(cos(a), sin(a)) * px * rad;
    bloom += bright(uv + o) + bright(uv + o * 2.4) * 0.6;
  }
  col += bloom / 19.2 * 0.7 * uStrength;

  // Contrast S-curve with a soft shoulder for blown highlights, then split tone.
  vec3 cc = clamp(col, 0.0, 1.0);
  col = mix(col, cc * cc * (3.0 - 2.0 * cc), 0.3);
  col = col / (1.0 + max(col - 1.0, 0.0));
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 shadowTint = vec3(0.92, 0.99, 1.08);
  vec3 highTint = vec3(1.06, 1.00, 0.90);
  col *= mix(shadowTint, highTint, smoothstep(0.15, 0.75, lum));
  col = mix(vec3(lum), col, 1.0);

  // Alarm wash.
  col += vec3(0.20, 0.0, 0.0) * uAlarm * (0.6 + 0.4 * (1.0 - r2 * 2.0));

  // Vignette.
  float vig = smoothstep(0.85, 0.18, r2 * 1.55);
  col *= mix(1.0, vig, 0.5 * uStrength);

  // Scanlines and grain in screen space.
  float line = 0.965 + 0.035 * sin(gl_FragCoord.y * 3.14159 * 0.6667);
  col *= mix(1.0, line, uStrength);
  float g = rand(gl_FragCoord.xy + fract(uTime * 7.31)) - 0.5;
  col += g * 0.028 * uStrength;

  gl_FragColor = vec4(col, 1.0);
}
`;
