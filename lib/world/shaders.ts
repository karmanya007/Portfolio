// GLSL for the nine sheets. All output is premultiplied alpha.

const HEAD = `#version 300 es
precision highp float;
`;

const CARD = `
uniform vec2 uClip;     // half size of the picture
uniform float uE;       // 0: flat scene, 1: sheets apart
uniform float uVis;     // the sheet's content, switched on or off
uniform float uDim;     // 1 unless another sheet is being pointed at
uniform vec3 uLine;
in vec2 vL;
out vec4 o;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Fibres and tooth, fixed to the sheet.
float grain(vec2 p) { return noise(p * 260.) * .5 + noise(p * vec2(70., 190.)) * .5 - .5; }

// Trims a colour to the sheet and, when the sheets are apart, adds the film
// it is printed on.
vec4 onSheet(vec4 c) {
  float r = .05 * uE;
  vec2 q = abs(vL) - (uClip + .02 * (1. - uE)) + r;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
  float w = max(fwidth(d), 1e-5);
  c *= uVis;
  c += (1. - c.a) * vec4(uLine, 1.) * .018 * uE;
  float line = (1. - smoothstep(0., w * 1.6, abs(d + w * 1.2))) * .55 * uE;
  c = c * (1. - line) + vec4(uLine, 1.) * line;
  return c * (1. - smoothstep(-w, w, d)) * uDim;
}
`;

export const SHEET_VERT = `${HEAD}
in vec2 p;
uniform mat4 uMVP;
uniform vec2 uHalf, uShift;
uniform float uZ;
out vec2 vL, vUV;
void main() {
  vL = p * uHalf + uShift;
  vUV = p * .5 + .5;
  gl_Position = uMVP * vec4(vL, uZ, 1.);
}`;

export const SKY_FRAG = `${HEAD}${CARD}
uniform vec3 uTop, uHorizon, uGlow;
uniform vec3 uSun, uMoon;   // xy position, z how far above the horizon
uniform float uNight, uT;
void main() {
  // One field of light. Its contour lines are where the paper is cut, so the
  // rings around the sun open out into the bands along the horizon.
  float h = 1. - smoothstep(-.35, 1.05, vL.y);
  float f = h * .74
    + uSun.z * .62 * exp(-length(vL - uSun.xy) * 1.75)
    + uMoon.z * .34 * exp(-length(vL - uMoon.xy) * 2.5);
  f += (noise(vL * 1.6 + 3.) - .5) * .07;
  const float N = 12.;
  float b = f * N, i = floor(b), k = b - i, w = fwidth(b);
  float v = (i + smoothstep(1. - w, 1., k) + .5) / N;
  vec3 c = mix(uTop, uHorizon, smoothstep(.06, .72, v));
  c = mix(c, uGlow, smoothstep(.76, 1.28, v));
  c *= 1. - .15 * smoothstep(.55, 1., k) * (1. - smoothstep(1. - w, 1., k));
  c += .035 * (1. - smoothstep(0., .1 + w, k));

  vec2 g = vL * 15., id = floor(g);
  float n = hash(id);
  vec2 at = vec2(hash(id + 7.1), hash(id + 3.7)) * .7 + .15;
  float s = smoothstep(.05 + .07 * n * n, 0., length(g - id - at)) * step(.38, n);
  s *= .45 + .55 * sin(uT * (.6 + n * 1.7) + n * 40.);
  c += s * uNight * (1. - smoothstep(.25, .75, f)) * vec3(1., .96, .85);

  c += grain(vL) * .035;
  o = onSheet(vec4(c, 1.));
}`;

export const ORB_FRAG = `${HEAD}${CARD}
uniform vec2 uCentre;
uniform vec3 uColor, uShade;
uniform float uR, uMoon, uHot;
void main() {
  vec2 q = (vL - uCentre) / uR;
  float d = length(q), w = fwidth(d);
  float shape = 1. - smoothstep(1. - w, 1. + w, d);
  // Three discs of paper, one on another.
  vec3 c = uColor * (.9 + .1 * (1. - smoothstep(.76 - w, .76 + w, d)) );
  c *= 1. - .1 * smoothstep(.76, .84, d) * (1. - smoothstep(.84, 1., d));
  if (uMoon > .5) {
    float bite = length(q - vec2(.42, .2)) - .86;
    float lit = smoothstep(-w, w, bite);
    vec3 dark = mix(uShade, uColor, .16);
    c = mix(dark * (.86 + .14 * smoothstep(-.25, 0., bite)), c, lit);
    c *= 1. - .1 * lit * (1. - smoothstep(.1, .1 + w, length(q - vec2(-.62, -.2))));
    c *= 1. - .08 * lit * (1. - smoothstep(.07, .07 + w, length(q - vec2(-.42, -.62))));
  }
  float ring = (1. - smoothstep(w, w * 2.2, abs(d - 1.28 - .06 * uHot))) * (.28 + .6 * uHot);
  float shadow = (1. - smoothstep(.9, 1.35, length(q + vec2(0., .06)))) * .22;
  vec4 res = vec4(uColor * ring, ring);
  res += (1. - res.a) * vec4(uShade * shadow, shadow);
  res = res * (1. - shape) + vec4(c + grain(vL) * .04, 1.) * shape;
  o = onSheet(res);
}`;

export const PAPER_FRAG = `${HEAD}${CARD}
uniform sampler2D uTex;
uniform vec3 uColor, uFog, uWindow;
uniform vec2 uPx;          // one texel
uniform vec2 uLight;       // direction towards the sun or moon
uniform vec3 uLightColor;
uniform float uLit, uFogAmount, uDrift, uAlpha, uShadow;
in vec2 vUV;
void main() {
  vec2 uv = vec2(vUV.x + uDrift, vUV.y);
  vec4 m = texture(uTex, uv);
  float shape = m.r;
  float tone = shape > .02 ? clamp(m.g / shape, 0., 1.) : .5;
  vec3 c = uColor * mix(.62, 1.38, tone);
  c = mix(c, uFog, uFogAmount * smoothstep(.35, -.7, vL.y));
  // The cut edge catches the light, on whichever side the sun is.
  float behind = texture(uTex, uv + uLight * uPx * 2.2).r;
  c += uLightColor * clamp(shape - behind, 0., 1.) * .5;
  c = mix(c, uWindow, m.b * uLit);
  c += grain(vL) * .05;
  float shadow = m.g * (1. - shape) * uShadow * (1. - .55 * uE);
  vec4 res = vec4(c, 1.) * shape + vec4(uColor * .16, 1.) * shadow * (1. - shape);
  o = onSheet(res * uAlpha);
}`;

export const SOLID_VERT = `${HEAD}
in vec3 pos;
in vec4 color;
uniform mat4 uMVP;
out vec4 vC;
void main() { vC = color; gl_Position = uMVP * vec4(pos, 1.); }`;

export const SOLID_FRAG = `${HEAD}
in vec4 vC;
uniform float uAlpha;
out vec4 o;
void main() { o = vec4(vC.rgb * vC.a, vC.a) * uAlpha; }`;

// Fireflies, birds and lanterns: one point each.
export const POINT_VERT = `${HEAD}
in vec3 pos;
in vec4 info;   // size, kind, phase, alpha
uniform mat4 uMVP;
uniform float uPxPerUnit;
out vec4 vI;
void main() {
  vI = info;
  gl_Position = uMVP * vec4(pos, 1.);
  gl_PointSize = info.x * uPxPerUnit * 4. / gl_Position.w;
}`;

export const POINT_FRAG = `${HEAD}
in vec4 vI;
uniform vec3 uInk;
out vec4 o;
void main() {
  vec2 q = (gl_PointCoord - .5) * vec2(2., -2.);
  float d = length(q);
  if (vI.y < .5) {                       // firefly
    float g = exp(-d * d * 9.) * .5 + smoothstep(.2, .08, d);
    o = vec4(vec3(1., .78, .36) * g, g * .25) * vI.w * smoothstep(1., .7, d);
  } else if (vI.y < 1.5) {               // bird
    float flap = sin(vI.z) * .55;
    float wing = abs(q.y - abs(q.x) * flap - .1 + abs(q.x) * abs(q.x) * .5);
    float a = smoothstep(.16, .06, wing + abs(q.x) * .07) * step(abs(q.x), .9);
    o = vec4(uInk, 1.) * a * vI.w;
  } else {                               // lantern
    vec2 b = vec2(q.x / (.27 + .07 * q.y), (q.y - .02) / .36);
    float body = 1. - smoothstep(.92, 1.02, max(abs(b.x), abs(b.y)));
    float flame = exp(-dot(q - vec2(0., -.22), q - vec2(0., -.22)) * 9.);
    vec3 c = mix(vec3(.93, .36, .16), vec3(1., .88, .5), flame) * (1. - .18 * step(.86, abs(b.y)));
    float halo = exp(-d * d * 4.5) * .3 * smoothstep(1., .7, d);
    o = (vec4(c, 1.) * body + vec4(vec3(1., .6, .25) * halo, halo * .2) * (1. - body)) * vI.w;
  }
}`;

export const SCREEN_VERT = `${HEAD}
in vec2 p;
out vec2 vUV;
void main() { vUV = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

/** Lines before the visitor's code, so error messages can be renumbered. */
export const EFFECT_HEAD = `${HEAD}in vec2 vUV;
out vec4 outColor;
uniform sampler2D uScene;
uniform vec2 res, mouse;
uniform float t;
vec3 scene(vec2 uv) { return texture(uScene, uv).rgb; }
`;

export const EFFECT_TAIL = `
void main() { outColor = vec4(clamp(effect(vUV), 0., 1.), 1.); }`;
