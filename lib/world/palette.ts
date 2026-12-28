// The whole site takes its colours from one number: the hour of the day.
// Each key is a moment; everything between is mixed in OKLab so that dawn
// passes through peach instead of grey.

export type RGB = [number, number, number];

export interface Palette {
  /** Zenith, horizon, and the light around the sun or moon. */
  top: RGB;
  horizon: RGB;
  glow: RGB;
  /** The mountains, the hills, and the ground. */
  far: RGB;
  mid: RGB;
  near: RGB;
  /** The lettering standing in the scene. */
  title: RGB;
  /** 0 by day, 1 at night: stars, lit windows, fireflies. */
  night: number;
}

type Key = [hour: number, top: string, horizon: string, glow: string, far: string, mid: string, near: string, title: string, night: number];

const KEYS: Key[] = [
  [0, '070a1e', '2a3473', '8f8fd6', '424c97', '333b7c', '0d1029', 'f6ead2', 1],
  [4.5, '0c1030', '3b3a7d', 'a58fd8', '4b4a93', '3a3874', '120f2d', 'f6ead2', 0.9],
  [6, '2b3a7d', 'f08f80', 'ffd7a0', '96588a', '7a4474', '3a1838', 'fff0d8', 0.25],
  [7, '447099', 'ffbb99', 'ffebbb', '867499', '9c6068', '66223a', 'fff2da', 0.05],
  [7.5, '4a86a8', 'ffd0a0', 'fff0c4', '7d7fa0', 'bd7656', '7a2438', '8a1c33', 0],
  [10, '4fb5aa', 'cdebd0', 'fff8d8', '5f9fa0', 'dc9350', 'ad2f30', 'a8202c', 0],
  [12, '3fb3a6', 'c9efd4', 'fffbe0', '559a9b', 'e0974f', 'b32d2f', 'a81f2c', 0],
  [15.5, '45aaa4', 'f3e6b5', 'fff3c0', '679690', 'd98a48', 'ac2b31', 'a01d30', 0],
  [17.2, '4a6f9a', 'ffbf7a', 'ffe39a', 'a0677a', 'b85f4c', '7e1f3a', '7a1735', 0],
  [17.5, '454f8a', 'ffae72', 'ffdf98', '9c5c76', 'a85452', '6d1c39', 'fff2da', 0.03],
  [18.3, '35296b', 'ff7d52', 'ffd08a', '96426f', '7a3160', '3f1236', 'fff0d6', 0.15],
  [19.5, '151745', 'a44c8c', 'f0a0b8', '553d85', '43296b', '1c1036', 'f9ead4', 0.7],
  [21, '090c24', '313a7c', '9a95d8', '454c98', '343a7d', '0f112c', 'f6ead2', 1],
  [24, '070a1e', '2a3473', '8f8fd6', '424c97', '333b7c', '0d1029', 'f6ead2', 1],
];

const hex = (s: string): RGB => [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as RGB;
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => {
  const c = Math.min(1, Math.max(0, v));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
};

function toLab(c: RGB): RGB {
  const [r, g, b] = c.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromLab([L, a, b]: RGB): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

export function mix(a: RGB, b: RGB, k: number): RGB {
  const x = toLab(a);
  const y = toLab(b);
  return fromLab([x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k]);
}

export const wrapHour = (h: number) => ((h % 24) + 24) % 24;

export function paletteAt(hour: number): Palette {
  const h = wrapHour(hour);
  let i = 0;
  while (h > KEYS[i + 1][0]) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const k = (h - a[0]) / (b[0] - a[0]);
  const at = (n: 1 | 2 | 3 | 4 | 5 | 6 | 7, at = k) => mix(hex(a[n]), hex(b[n]), at);
  // The lettering turns from dark to pale within a minute or so: halfway
  // between the two it would vanish into the sky.
  const turn = Math.min(1, Math.max(0, (k - 0.5) * 16 + 0.5));
  return { top: at(1), horizon: at(2), glow: at(3), far: at(4), mid: at(5), near: at(6), title: at(7, turn), night: a[8] + (b[8] - a[8]) * k };
}

export const css = (c: RGB) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;

export function contrast(a: RGB, b: RGB): number {
  const lum = (c: RGB) => {
    const [r, g, bl] = c.map(toLinear);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Text on paper. Must stay readable on `near` at every hour (see tests). */
export const CREAM: RGB = [1, 0.957, 0.875];

/** The hour in India, where the scene is set. */
export function hourInIndia(now = Date.now()): number {
  return wrapHour(now / 3_600_000 + 5.5);
}

export function clockLabel(hour: number): string {
  const m = Math.floor(wrapHour(hour) * 60 + 1e-6);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
