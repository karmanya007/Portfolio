// Starting points for the shader editor. A constant followed by `// min..max`
// also gets a slider.

export const EFFECTS: { name: string; code: string }[] = [
  {
    name: 'Lake',
    code: `const float SHORE = 0.42;  // 0.1..0.7
const float WAVES = 60.0;  // 5..160
const float WIND = 0.30;   // 0..1

vec3 effect(vec2 uv) {
  if (uv.y > SHORE) return scene(uv);
  float depth = SHORE - uv.y;
  float wave = sin(WAVES * log(depth + 0.05) - t * 2.0);
  vec2 q = vec2(uv.x, SHORE + depth * 1.3);
  q.x += wave * depth * WIND * 0.12;
  vec3 deep = vec3(0.03, 0.09, 0.20);
  return mix(scene(q), deep, depth * 1.1) + wave * 0.012;
}
`,
  },
  {
    name: 'Newsprint',
    code: `const float DOTS = 80.0;   // 20..180
const float ANGLE = 0.50;  // 0..1.57
const float INK = 0.85;    // 0.4..1.2

vec3 effect(vec2 uv) {
  float s = sin(ANGLE), c = cos(ANGLE);
  vec2 p = mat2(c, -s, s, c) * (uv * res / res.y) * DOTS;
  vec3 col = scene(uv);
  float dark = 1.0 - dot(col, vec3(0.30, 0.59, 0.11));
  float r = sqrt(dark) * INK;
  float spot = smoothstep(r, r - 0.12, length(fract(p) - 0.5) * 1.42);
  return mix(vec3(0.96, 0.92, 0.83), col * 0.75, spot);
}
`,
  },
  {
    name: 'Misprint',
    code: `const float SLIP = 0.006;  // 0..0.03
const float LEVELS = 5.0;  // 2..12

// Three plates that never quite line up. Move the cursor.
vec3 effect(vec2 uv) {
  vec2 d = (mouse - 0.5) * SLIP * 6.0 + SLIP;
  vec3 c = vec3(scene(uv + d).r,
                scene(uv).g,
                scene(uv - d).b);
  return floor(c * LEVELS + 0.5) / LEVELS;
}
`,
  },
  {
    name: 'Kaleidoscope',
    code: `const float SIDES = 6.0;   // 2..14
const float SPIN = 0.08;   // 0..0.6
const float ZOOM = 0.80;   // 0.3..2

vec3 effect(vec2 uv) {
  vec2 p = (uv - 0.5) * res / res.y;
  float a = atan(p.y, p.x) + t * SPIN;
  float wedge = 3.14159 / floor(SIDES);
  a = abs(mod(a, 2.0 * wedge) - wedge);
  p = length(p) * vec2(cos(a), sin(a)) * ZOOM;
  return scene(p + vec2(0.45, 0.35));
}
`,
  },
  {
    name: 'Light rays',
    code: `const float REACH = 0.55;  // 0..1
const float FADE = 0.95;   // 0.85..0.99

// Smears bright paper away from the cursor. The loop is bounded
// for you: try writing one that never ends.
vec3 effect(vec2 uv) {
  vec3 sum = vec3(0.0);
  float w = 1.0, total = 0.0;
  vec2 stride = (mouse - uv) * REACH / 40.0;
  for (int i = 0; i < 40; i++) {
    vec3 c = scene(uv + stride * float(i));
    sum += c * c * w;
    total += w;
    w *= FADE;
  }
  return scene(uv) * 0.6 + sum / total * 0.75;
}
`,
  },
];

export interface Knob {
  name: string;
  value: number;
  min: number;
  max: number;
}

const KNOB = /const\s+float\s+(\w+)\s*=\s*(-?\d*\.?\d+)\s*;[^\S\n]*\/\/[^\S\n]*(-?\d*\.?\d+)\.\.(-?\d*\.?\d+)/g;

export const knobs = (code: string): Knob[] =>
  [...code.matchAll(KNOB)].map((m) => ({ name: m[1], value: +m[2], min: +m[3], max: +m[4] })).filter((k) => k.max > k.min);

/** Writes a slider's value back into the code. */
export function turnKnob(code: string, name: string, value: number): string {
  return code.replace(new RegExp(`(const\\s+float\\s+${name}\\s*=\\s*)(-?\\d*\\.?\\d+)(\\s*;)`), (_, a, old, z) => {
    const decimals = Math.max(1, old.split('.')[1]?.length ?? 1);
    return a + value.toFixed(decimals) + z;
  });
}
