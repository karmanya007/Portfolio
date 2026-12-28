// Cuts the paper. Each sheet is drawn once on a 2D canvas as a mask, and the
// shaders colour it every frame, so changing the hour redraws nothing here.
//
//   red    the shape
//   green  outside the shape: the soft shadow it casts on the sheet behind
//          inside the shape: tone (128 is neutral)
//   blue   lit windows

const TAU = Math.PI * 2;

export interface Frame {
  /** Half width of the visible picture; its half height is 1. */
  aspect: number;
  /** Half size of a sheet, which overhangs the picture so it can shift. */
  halfW: number;
  halfH: number;
  /** Texture size. */
  w: number;
  h: number;
}

export const MARGIN = 0.16;

export function frameFor(aspect: number, texHeight: number): Frame {
  const halfW = aspect + MARGIN;
  const halfH = 1 + MARGIN * 0.5;
  return { aspect, halfW, halfH, h: Math.round(texHeight), w: Math.round((texHeight * halfW) / halfH) };
}

export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;
type Tone = (tone: number, lit?: boolean) => void;
type Ridge = (x: number) => number;

/** Runs `draw` twice: once for the shadow, once for the sheet itself. */
function sheet(f: Frame, blur: number, draw: (c: Ctx, tone: Tone) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = f.w;
  canvas.height = f.h;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#000';
  c.fillRect(0, 0, f.w, f.h);
  const s = f.h / (2 * f.halfH);
  c.setTransform(s, 0, 0, -s, f.w / 2, f.h / 2);

  c.shadowColor = 'rgb(0,255,0)';
  c.shadowBlur = blur * s;
  c.shadowOffsetY = -blur * s * 0.22;
  c.fillStyle = c.strokeStyle = 'rgb(0,255,0)';
  draw(c, () => {});

  c.shadowColor = 'transparent';
  draw(c, (tone, lit) => {
    c.fillStyle = c.strokeStyle = `rgb(255,${Math.round(tone)},${lit ? 255 : 0})`;
  });
  return canvas;
}

function waves(seed: number, base: number, amp: number, freqs = [0.6, 1.1, 1.9, 3.3, 5.7]): Ridge {
  const rnd = random(seed);
  const parts = freqs.map((k) => ({ k, p: rnd() * TAU, a: (0.45 + rnd() * 0.55) / k }));
  return (x) => base + amp * parts.reduce((sum, v) => sum + v.a * Math.sin(x * v.k * 1.7 + v.p), 0);
}

function fillUnder(c: Ctx, f: Frame, ridge: Ridge, step = 0.01) {
  c.beginPath();
  c.moveTo(-f.halfW, -f.halfH - 0.1);
  for (let x = -f.halfW; x <= f.halfW + step; x += step) c.lineTo(x, ridge(x));
  c.lineTo(f.halfW + step, -f.halfH - 0.1);
  c.closePath();
  c.fill();
}

function poly(c: Ctx, pts: number[][]) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
}

function disc(c: Ctx, x: number, y: number, rx: number, ry = rx) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}

function pine(c: Ctx, tone: Tone, x: number, y: number, h: number) {
  const w = h * 0.5;
  for (const [top, bottom, spread] of [[0.6, -0.03, 1], [0.82, 0.22, 0.78], [1, 0.46, 0.54]]) {
    tone(112);
    poly(c, [[x, y + h * top], [x + (w / 2) * spread, y + h * bottom], [x - (w / 2) * spread, y + h * bottom]]);
    tone(150);
    poly(c, [[x, y + h * top], [x, y + h * bottom], [x - (w / 2) * spread, y + h * bottom]]);
  }
}

function roundTree(c: Ctx, tone: Tone, x: number, y: number, h: number) {
  tone(92);
  c.fillRect(x - h * 0.03, y - 0.01, h * 0.06, h * 0.5);
  tone(118);
  disc(c, x, y + h * 0.66, h * 0.27, h * 0.34);
  tone(148);
  disc(c, x - h * 0.06, y + h * 0.71, h * 0.17, h * 0.24);
}

function house(c: Ctx, tone: Tone, x: number, y: number, s: number, flip: boolean) {
  const d = flip ? -1 : 1;
  tone(150);
  c.fillRect(x - s / 2, y - s * 0.3, s, s * 0.85);
  tone(88);
  poly(c, [[x - s * 0.62, y + s * 0.5], [x + s * 0.62, y + s * 0.5], [x + s * 0.4 * d, y + s * 0.95], [x - s * 0.36 * d, y + s * 0.95]]);
  c.fillRect(x + s * 0.18 * d - s * 0.06, y + s * 0.85, s * 0.13, s * 0.28);
  tone(100, true);
  c.fillRect(x - s * 0.32, y + s * 0.12, s * 0.2, s * 0.22);
  c.fillRect(x + s * 0.1, y + s * 0.12, s * 0.2, s * 0.22);
}

/** Paper contour lines: each step down the hill is another sheet. */
function terraces(c: Ctx, f: Frame, tone: Tone, ridge: Ridge, count: number, gap: number, drift: number) {
  for (let i = 1; i <= count; i++) {
    tone(128 - i * drift);
    fillUnder(c, f, (x) => ridge(x * (1 + i * 0.02) + i * 0.05) * (1 - i * 0.03) - gap * i * (1 + 0.35 * Math.sin(x * 2.1 + i)), 0.015);
  }
}

// --- the sheets -------------------------------------------------------------

export function clouds(f: Frame): HTMLCanvasElement {
  return sheet(f, 0.05, (c, tone) => {
    const r = random(41);
    const n = Math.max(3, Math.round(f.halfW * 3.4));
    for (let i = 0; i < n; i++) {
      const w = 0.16 + r() * 0.24;
      const x = -f.halfW + w + ((i + r() * 0.7) / n) * (2 * f.halfW - 2 * w);
      const y = 0.34 + r() * 0.56;
      const h = w * 0.15;
      tone(120 + r() * 30);
      c.beginPath();
      c.roundRect(x - w, y - h, w * 2, h * 1.3, h * 0.65);
      c.fill();
      disc(c, x - w * 0.28, y + h * 0.35, w * 0.32, w * 0.26);
      disc(c, x + w * 0.24, y + h * 0.2, w * 0.4, w * 0.2);
    }
  });
}

export interface Range {
  canvas: HTMLCanvasElement;
  /** The week drawn at a horizontal position, and where its peak is. */
  weekAt(x: number): number;
  peak(week: number): [number, number];
  height: Ridge;
}

/** A mountain range whose peaks are weeks of GitHub contributions. */
export function commitRange(f: Frame, counts: number[]): Range {
  const shown = f.aspect < 0.8 ? 26 : counts.length;
  const first = counts.length - shown;
  const data = counts.slice(first);
  const max = Math.max(1, ...data);
  const rnd = random(5);
  const step = (2 * f.aspect * 0.98) / (shown - 1);
  const x0 = -f.aspect * 0.98;
  const base = -0.2;
  const tall = f.aspect < 0.8 ? 0.52 : 0.68;
  const own = data.map((n) => 0.05 + rnd() * 0.06 + Math.pow(n / max, 0.6) * tall);
  // Busy weeks raise the ground around them, so they read as mountains and
  // not as spikes.
  const slope = shown > 30 ? 0.66 : 0.56;
  const lift = own.map((_, i) => Math.max(...own.map((h, j) => h * slope ** Math.abs(i - j))));

  const pts: [number, number][] = [[-f.halfW - 0.1, base + 0.05]];
  data.forEach((_, i) => {
    const x = x0 + i * step;
    pts.push([x, base + lift[i]]);
    if (i < shown - 1) pts.push([x + step * (0.4 + rnd() * 0.2), base + Math.min(lift[i], lift[i + 1]) * (0.72 + rnd() * 0.12)]);
  });
  pts.push([f.halfW + 0.1, base + 0.07]);

  const height: Ridge = (x) => {
    let i = 1;
    while (i < pts.length - 1 && pts[i][0] < x) i++;
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    return ay + ((by - ay) * (x - ax)) / (bx - ax);
  };

  const canvas = sheet(f, 0.07, (c, tone) => {
    tone(140);
    poly(c, [[-f.halfW - 0.1, -1.2], ...pts, [f.halfW + 0.1, -1.2]]);
    // The side of each peak that faces away from the light.
    data.forEach((_, i) => {
      const p = 1 + i * 2;
      const [x, y] = pts[p];
      const next = pts[p + 1];
      const drop = y - next[1];
      if (drop < 0.01) return;
      tone(104);
      poly(c, [[x, y], next, [next[0], next[1] - drop * 0.8], [x - step * 0.12, y - drop * 1.5], [x + step * 0.08, y - drop * 0.7]]);
      if (lift[i] > 0.24) {
        const prev = pts[p - 1];
        const at = (q: number[], k: number) => [x + (q[0] - x) * k, y + (q[1] - y) * k];
        const l = at(prev, 0.42);
        const r = at(next, 0.46);
        tone(236);
        poly(c, [[x, y], r, [x + step * 0.13, r[1] + 0.012], [x + step * 0.02, y - drop * 0.62], [x - step * 0.1, l[1] + 0.014], l]);
      }
    });
  });

  return {
    canvas,
    height,
    weekAt: (x) => first + Math.min(shown - 1, Math.max(0, Math.round((x - x0) / step))),
    peak: (week) => pts[1 + Math.max(0, week - first) * 2],
  };
}

/** Lettering that stands on the hills. */
export function lettering(f: Frame, text: string, font: string, place: { x: number; y: number; width: number }): HTMLCanvasElement {
  return sheet(f, 0.045, (c, tone) => {
    tone(128);
    c.save();
    c.translate(place.x, place.y);
    c.scale(1, -1);
    c.font = `100px ${font}`;
    const m = c.measureText(text);
    const inked = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const k = place.width / inked;
    c.scale(k, k);
    c.fillText(text, m.actualBoundingBoxLeft - inked / 2, 0);
    c.restore();
  });
}

export function farHills(f: Frame): HTMLCanvasElement {
  const ridge = waves(3, -0.17, 0.075);
  return sheet(f, 0.07, (c, tone) => {
    const r = random(12);
    for (let x = -f.halfW; x < f.halfW; x += 0.03 + r() * 0.09) {
      const h = 0.05 + r() * 0.05;
      if (r() < 0.62) pine(c, tone, x, ridge(x) - 0.006, h);
      else if (r() < 0.4) roundTree(c, tone, x, ridge(x) - 0.006, h * 1.1);
    }
    tone(134);
    fillUnder(c, f, ridge);
    terraces(c, f, tone, ridge, 4, 0.075, 7);
    // A village on the slope.
    const vx = f.aspect * -0.62;
    [0, 0.085, 0.15, 0.24, 0.31].forEach((d, i) => {
      const x = vx + d;
      house(c, tone, x, ridge(x) - 0.05 - (i % 2) * 0.05, 0.05 + (i % 3) * 0.009, i % 2 === 0);
    });
  });
}

export function nearHills(f: Frame): HTMLCanvasElement {
  const ridge = waves(19, -0.4, 0.085);
  return sheet(f, 0.09, (c, tone) => {
    const r = random(33);
    for (let x = -f.halfW; x < f.halfW; x += 0.05 + r() * 0.16) {
      const h = 0.1 + r() * 0.12;
      if (r() < 0.7) pine(c, tone, x, ridge(x) - 0.012, h);
      else roundTree(c, tone, x, ridge(x) - 0.012, h);
    }
    tone(134);
    fillUnder(c, f, ridge);
    terraces(c, f, tone, ridge, 4, 0.085, 6);
    const hx = f.aspect * 0.12;
    house(c, tone, hx, ridge(hx) - 0.07, 0.085, false);
    house(c, tone, hx + 0.13, ridge(hx + 0.13) - 0.09, 0.07, true);
  });
}

export interface Ground {
  canvas: HTMLCanvasElement;
  /** Where the kite string is held. */
  hand: [number, number];
  height: Ridge;
}

export function ground(f: Frame): Ground {
  const portrait = f.aspect < 0.8;
  const ridge = waves(28, portrait ? -0.4 : -0.56, 0.055, [0.5, 0.9, 1.7, 2.9]);
  const px = f.aspect * (portrait ? 0.56 : 0.5);
  const py = ridge(px) - 0.008;
  const s = portrait ? 0.17 : 0.2;
  const at = (x: number, y: number): [number, number] => [px + x * s, py + y * s];

  const canvas = sheet(f, 0.1, (c, tone) => {
    const r = random(77);
    for (let x = -f.halfW; x < f.halfW; x += 0.012 + r() * 0.05) {
      const y = ridge(x) - 0.004;
      const h = 0.014 + r() * 0.03;
      const lean = (r() - 0.5) * 0.02;
      tone(130);
      poly(c, [[x - 0.004, y], [x + lean, y + h], [x + 0.004, y]]);
      poly(c, [[x + 0.002, y], [x + lean + 0.012, y + h * 0.7], [x + 0.008, y]]);
    }
    tone(128);
    fillUnder(c, f, ridge);
    terraces(c, f, tone, (x) => ridge(x) - 0.02, 3, 0.11, 8);

    // Someone flying a kite, seen from behind.
    c.lineCap = c.lineJoin = 'round';
    const limb = (w: number, t: number, ...pts: [number, number][]) => {
      tone(t);
      c.lineWidth = w * s;
      c.beginPath();
      pts.forEach((p, i) => (i ? c.lineTo(...at(...p)) : c.moveTo(...at(...p))));
      c.stroke();
    };
    limb(0.1, 104, [-0.07, 0.42], [-0.1, 0.2], [-0.12, 0]);
    limb(0.1, 112, [0.06, 0.42], [0.09, 0.2], [0.07, 0]);
    limb(0.08, 118, [0.1, 0.72], [0.24, 0.62], [0.2, 0.8]);
    tone(140);
    poly(c, [at(-0.15, 0.4), at(0.14, 0.4), at(0.15, 0.62), at(0.11, 0.78), at(-0.11, 0.78), at(-0.16, 0.62)]);
    limb(0.08, 150, [-0.11, 0.72], [-0.26, 0.84], [-0.2, 1.06]);
    tone(166);
    c.beginPath();
    c.roundRect(...at(-0.1, 0.48), 0.19 * s, 0.25 * s, 0.04 * s);
    c.fill();
    tone(132);
    disc(c, ...at(-0.005, 0.92), 0.105 * s, 0.12 * s);
    tone(92);
    disc(c, ...at(-0.005, 0.965), 0.115 * s, 0.095 * s);

    // And a dog, unimpressed.
    tone(118);
    disc(c, ...at(0.62, 0.15), 0.1 * s, 0.16 * s);
    disc(c, ...at(0.55, 0.36), 0.085 * s, 0.075 * s);
    poly(c, [at(0.49, 0.41), at(0.5, 0.52), at(0.55, 0.43)]);
    poly(c, [at(0.56, 0.43), at(0.61, 0.52), at(0.62, 0.4)]);
    limb(0.045, 118, [0.56, 0.2], [0.53, 0]);
    limb(0.045, 118, [0.7, 0.05], [0.82, 0.07], [0.87, 0.18]);
  });
  return { canvas, hand: at(-0.2, 1.08), height: ridge };
}
