/**
 * Security-camera look for the surveillance wall, as one WebGL post-process per monitor camera.
 *
 * A camera with a post pipeline renders into a full-canvas target and the pipeline draws a
 * full-canvas quad, so this pass works out its own monitor rectangle (uRect, canvas pixels, top
 * left origin), discards everything outside it, and does all its maths in monitor-local
 * coordinates:
 *
 * - the same tilt as the cinematic camera (projective warp with foreshortening)
 * - slight barrel distortion of an old wide lens
 * - desaturated phosphor tint with lifted blacks and hard contrast
 * - noise, scanlines, a slow rolling interference bar, vignette, alarm tint
 */
export const CCTV_FRAG = `
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 uResolution;
uniform vec4 uRect;
uniform float uTop;
uniform float uPitch;
uniform float uDepthK;
uniform float uTime;
uniform float uSeed;
uniform float uAlarm;
uniform float uSignal;
varying vec2 outTexCoord;

float rand(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

// Local coordinates: x 0..1 left to right, y 0..1 bottom to top of the monitor.
vec2 tilt(vec2 l) {
  float t = uPitch * 1.25;
  float w = 1.0 - t * (l.y - 0.5);
  float m = 1.0 - t * 0.5;
  return vec2(0.5 + (l.x - 0.5) * (m / uDepthK) / w, 0.5 + (l.y - 0.5) * m / w);
}

vec2 barrel(vec2 l) {
  vec2 d = l - 0.5;
  return 0.5 + d * (1.0 + dot(d, d) * 0.12) / 1.03;
}

// Local monitor coordinates back to the render target's texture coordinates.
vec2 toUv(vec2 l) {
  float sx = uRect.x + l.x * uRect.z;
  float syTop = uRect.y + (1.0 - l.y) * uRect.w;
  float u = sx / uResolution.x;
  float vTop = syTop / uResolution.y;
  return vec2(u, mix(vTop, 1.0 - vTop, uTop));
}

void main() {
  vec2 uv = outTexCoord;
  float sx = uv.x * uResolution.x;
  float syTop = mix(uv.y, 1.0 - uv.y, uTop) * uResolution.y;
  vec2 l = vec2((sx - uRect.x) / uRect.z, 1.0 - (syTop - uRect.y) / uRect.w);
  if (l.x < 0.0 || l.x > 1.0 || l.y < 0.0 || l.y > 1.0) discard;

  vec2 bl = barrel(l);
  vec2 src = tilt(bl);
  // Horizontal tearing inside the rolling bar.
  float roll = fract(uTime * 0.07 + uSeed);
  float band = smoothstep(0.06, 0.0, abs(l.y - roll));
  src.x += band * (rand(vec2(floor(l.y * 90.0), floor(uTime * 20.0))) - 0.5) * 0.012;
  vec3 col = texture2D(uMainSampler, toUv(clamp(src, 0.0, 1.0))).rgb;

  // Phosphor monochrome: luminance with a cold green-white tint, crushed and lifted.
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  lum = smoothstep(0.02, 0.92, lum);
  lum = pow(lum, 0.9) * 0.92 + 0.05;
  vec3 tint = mix(vec3(0.62, 0.86, 0.74), vec3(0.93, 1.0, 0.95), lum);
  vec3 c = mix(lum * tint, col * 0.55 + lum * 0.45, 0.12);

  // Alarm: emergency red bleeds into the picture.
  c = mix(c, c * vec3(1.35, 0.55, 0.5), uAlarm * 0.6);

  // Rolling bar, scanlines, noise.
  c *= 1.0 - band * 0.18;
  c += band * 0.04;
  float line = 0.88 + 0.12 * sin((syTop - uRect.y) * 3.14159 * 0.5);
  c *= line;
  float n = rand(gl_FragCoord.xy * 0.73 + fract(uTime * 13.7 + uSeed)) - 0.5;
  c += n * 0.07;

  // Vignette and a darkened edge where the barrel runs off the tube.
  vec2 d = bl - 0.5;
  float vig = smoothstep(0.55, 0.18, dot(d, d) * 1.9);
  c *= mix(0.45, 1.0, vig);

  // No signal: static.
  float s = rand(floor(gl_FragCoord.xy / 2.0) + fract(uTime * 31.0));
  c = mix(vec3(s * 0.55 + 0.1), c, uSignal);

  gl_FragColor = vec4(c, 1.0);
}
`;
