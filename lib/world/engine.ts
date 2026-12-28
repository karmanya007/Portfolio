import * as art from './art';
import { boundLoops } from './guard';
import { hourInIndia, mix, paletteAt, wrapHour, type Palette, type RGB } from './palette';
import * as glsl from './shaders';

export const SHEETS = [
  { name: 'Sky', note: 'one shader, cut in rings' },
  { name: 'Sun and moon', note: 'drag to set the hour' },
  { name: 'Clouds', note: 'race when you pull the sun' },
  { name: 'Mountains', note: 'my year on GitHub, by week' },
  { name: 'Lettering', note: 'text on a texture' },
  { name: 'Far hills', note: 'windows light up at dusk' },
  { name: 'Near hills', note: 'every terrace is a cut' },
  { name: 'Ground', note: 'me, and a patient dog' },
  { name: 'Kite', note: 'follows your cursor' },
] as const;

export type Title = 'name' | 'lab' | 'hello';
const TITLES: Title[] = ['name', 'lab', 'hello'];

export interface Options {
  weeks: number[];
  font: string;
  reducedMotion: boolean;
  onPalette(p: Palette, hour: number): void;
}

type Program = { id: WebGLProgram; at: Record<string, WebGLUniformLocation | null> };
type Lantern = { x: number; y: number; z: number; vx: number; age: number; size: number; phase: number };

const TAU = Math.PI * 2;
const CAMERA = 4;
const ARC = { y: -0.55, h: 1.2 };
/** Flattens the top of the arc, so the sun and moon clear the hills for longer. */
const bend = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
/** Moves towards a target at the same pace whatever the frame rate. */
const approach = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);

export class World {
  readonly visible = SHEETS.map(() => true);
  /** Index of the sheet being pointed at in the exploded view, or -1. */
  focus = -1;
  /** 0: a flat picture. 1: the sheets apart. */
  explode = 0;
  /** Extra turn from scrolling through the exploded view. */
  turn = 0;
  paused = false;
  /** Frames drawn during the last second. */
  fps = 0;
  /** Milliseconds of script per frame, smoothed. */
  cost = 0;
  live = true;
  hour: number;
  sunHot = false;

  private gl: WebGL2RenderingContext;
  private sky!: Program;
  private orb!: Program;
  private paper!: Program;
  private solid!: Program;
  private points!: Program;
  private effect: Program | null = null;
  private quad!: WebGLVertexArrayObject;
  private solidVao!: WebGLVertexArrayObject;
  private solidBuf!: WebGLBuffer;
  private pointVao!: WebGLVertexArrayObject;
  private pointBuf!: WebGLBuffer;
  private copy: WebGLTexture | null = null;
  private tex: Record<string, WebGLTexture> = {};

  private frame!: art.Frame;
  private range!: art.Range;
  private land!: art.Ground;
  private aspect = 1;
  private portrait = false;
  private quality = 1;
  private slow = 0;

  private raf = 0;
  private dirty = true;
  private last = 0;
  private time = 0;
  private counted = 0;
  private countedAt = 0;
  private shownHour: number;
  private targetHour: number;
  private drift = 0;
  private palette: Palette;
  private paletteHour = NaN;

  private pointer = { x: 0, y: 0, active: false };
  private lean = { x: 0, y: 0 };
  private e = 0;
  private spin = { yaw: 0, pitch: 0 };
  private vis = SHEETS.map(() => 1);
  private dim = SHEETS.map(() => 1);
  private title: Title = 'name';
  private titleNext: Title = 'name';
  private titleFade = 1;

  private kite = { x: 0.3, y: 0.3, vx: 0, vy: 0, angle: 0 };
  private tail: { x: number; y: number; px: number; py: number }[] = [];
  private lanterns: Lantern[] = [];
  private flies: number[][] = [];
  private birds: number[][] = [];

  constructor(private canvas: HTMLCanvasElement, private opt: Options) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    this.hour = hourInIndia();
    this.targetHour = this.hour;
    // Open a few hours early and let the day run up to now.
    this.shownHour = opt.reducedMotion ? this.hour : this.hour - 5;
    this.palette = paletteAt(this.shownHour);

    const r = art.random(23);
    this.flies = Array.from({ length: 70 }, () => Array.from({ length: 9 }, r));
    this.birds = Array.from({ length: 9 }, () => Array.from({ length: 5 }, r));

    this.init();
    this.resize();
    canvas.addEventListener('webglcontextlost', this.lost);
    canvas.addEventListener('webglcontextrestored', this.restored);
    this.wake();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = -1;
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    this.canvas.removeEventListener('webglcontextrestored', this.restored);
  }

  // --- what the page calls ---------------------------------------------------

  /** Asks for a frame. With reduced motion this is the only thing that draws. */
  wake = () => {
    this.dirty = true;
    if (this.raf === 0 && !this.paused) this.raf = requestAnimationFrame(this.tick);
  };

  setPaused(paused: boolean) {
    if (paused === this.paused) return;
    this.paused = paused;
    if (paused) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.fps = 0;
      this.settle();
    } else {
      this.last = 0;
      this.counted = 0;
      this.countedAt = 0;
      this.wake();
    }
  }

  setHour(hour: number) {
    this.live = false;
    // Take the short way round the clock.
    const from = this.targetHour;
    this.targetHour = from + ((((hour - from) % 24) + 36) % 24) - 12;
    this.hour = wrapHour(this.targetHour);
    if (this.paused) this.settle();
    this.wake();
  }

  /** With no frames being drawn, the page's colours still have to follow. */
  private settle() {
    this.shownHour = this.targetHour;
    this.recolour();
  }

  private recolour() {
    const arrived = this.shownHour === this.targetHour && !this.live;
    if (this.shownHour === this.paletteHour || (!arrived && Math.abs(this.shownHour - this.paletteHour) < 0.004)) return;
    this.palette = paletteAt(this.shownHour);
    this.paletteHour = this.shownHour;
    this.opt.onPalette(this.palette, wrapHour(this.shownHour));
  }

  goLive() {
    this.setHour(hourInIndia());
    this.live = true;
  }

  setTitle(title: Title) {
    this.titleNext = title;
    this.wake();
  }

  /** Pointer in CSS pixels from the top left of the canvas. */
  point(x: number, y: number, active: boolean) {
    this.pointer.x = ((x / this.canvas.clientWidth) * 2 - 1) * this.aspect;
    this.pointer.y = 1 - (y / this.canvas.clientHeight) * 2;
    this.pointer.active = active;
    this.wake();
  }

  orbit(dx: number, dy: number) {
    this.spin.yaw = clamp(this.spin.yaw + dx * 0.005, -0.75, 1.35);
    this.spin.pitch = clamp(this.spin.pitch + dy * 0.004, -0.6, 0.6);
    this.wake();
  }

  /** The picture is on screen as drawn, so things can be placed on it. */
  get plain() {
    return !this.effect && this.explode < 0.05;
  }

  /** Where the sun or moon is, in CSS pixels, whichever is up. */
  orbAt(which: 'sun' | 'moon') {
    const [x, y] = this.orbit2d(which);
    return {
      x: ((x / this.aspect + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - y) / 2) * this.canvas.clientHeight,
      up: y > -0.12,
    };
  }

  /** The hour at which the sun (or moon) would be under the pointer. */
  hourAtPointer(which: 'sun' | 'moon') {
    const a = Math.atan2(bend((this.pointer.y - ARC.y) / ARC.h, 1 / 0.66), -this.pointer.x / this.arcWidth());
    return wrapHour(6 + (a / Math.PI) * 12 + (which === 'moon' ? 12 : 0));
  }

  /** The week under the pointer, if it is on the mountains. */
  weekAtPointer(): { week: number; x: number; y: number } | null {
    if (this.effect || this.e > 0.05 || !this.pointer.active || !this.range) return null;
    const { x, y } = this.pointer;
    if (y > this.range.height(x) + 0.02 || y < -0.12) return null;
    const week = this.range.weekAt(x);
    const [px, py] = this.range.peak(week);
    return {
      week,
      x: ((px / this.aspect + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - py) / 2) * this.canvas.clientHeight,
    };
  }

  releaseLantern() {
    if (this.e > 0.1 || this.pointer.y < this.land.height(this.pointer.x)) return;
    this.lanterns.push({
      x: this.pointer.x, y: this.pointer.y, z: 0, vx: (Math.random() - 0.5) * 0.03,
      age: 0, size: 0.13 + Math.random() * 0.07, phase: Math.random() * TAU,
    });
    if (this.lanterns.length > 40) this.lanterns.shift();
    this.wake();
  }

  /** Compiles a visitor's effect. Keeps the previous one if it fails. */
  setEffect(source: string | null): string | null {
    const gl = this.gl;
    if (source === null) {
      if (this.effect) gl.deleteProgram(this.effect.id);
      this.effect = null;
      this.wake();
      return null;
    }
    try {
      const next = this.program(glsl.SCREEN_VERT, glsl.EFFECT_HEAD + boundLoops(source) + glsl.EFFECT_TAIL);
      if (this.effect) gl.deleteProgram(this.effect.id);
      this.effect = next;
      this.wake();
      return null;
    } catch (error) {
      const before = glsl.EFFECT_HEAD.split('\n').length - 1;
      return String((error as Error).message)
        .split('\n')
        .filter((l) => /ERROR/.test(l))
        .slice(0, 3)
        .map((l) => l.replace(/ERROR:\s*\d+:(\d+):\s*/, (_, n) => `Line ${Math.max(1, n - before)}: `).replace(/\0/g, ''))
        .join('\n') || 'This shader does not compile.';
    }
  }

  resize = () => {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.quality;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
      if (this.copy) this.gl.deleteTexture(this.copy);
      this.copy = null;
    }
    const aspect = w / h;
    const texHeight = clamp(h * Math.min(window.devicePixelRatio || 1, 2) * 1.08, 600, 1500);
    // Phones resize the page as their toolbars slide away: only cut new
    // paper when the shape has really changed.
    if (!this.frame || Math.abs(aspect / this.aspect - 1) > 0.12 || texHeight > this.frame.h * 1.2) {
      this.aspect = aspect;
      this.portrait = aspect < 0.8;
      this.cut(texHeight);
    }
    this.aspect = aspect;
    this.wake();
  };

  // --- setup -----------------------------------------------------------------

  private lost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.raf);
    this.raf = -1;
  };

  private restored = () => {
    this.tex = {};
    this.copy = null;
    this.effect = null;
    this.raf = 0;
    this.init();
    this.cut(this.frame.h);
    this.wake();
  };

  private program(vert: string, frag: string): Program {
    const gl = this.gl;
    const id = gl.createProgram()!;
    const shaders = ([[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const).map(([type, src]) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(id, s);
      return s;
    });
    ['p', 'pos', 'color'].forEach((n, i) => gl.bindAttribLocation(id, i === 0 ? 0 : i - 1, n));
    gl.bindAttribLocation(id, 1, 'info');
    gl.linkProgram(id);
    const ok = gl.getProgramParameter(id, gl.LINK_STATUS);
    const log = ok ? '' : shaders.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(id);
    shaders.forEach((s) => gl.deleteShader(s));
    if (!ok) {
      gl.deleteProgram(id);
      throw new Error(log);
    }
    const at: Program['at'] = {};
    const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(id, i)!;
      at[name] = gl.getUniformLocation(id, name);
    }
    return { id, at };
  }

  private init() {
    const gl = this.gl;
    this.sky = this.program(glsl.SHEET_VERT, glsl.SKY_FRAG);
    this.orb = this.program(glsl.SHEET_VERT, glsl.ORB_FRAG);
    this.paper = this.program(glsl.SHEET_VERT, glsl.PAPER_FRAG);
    this.solid = this.program(glsl.SOLID_VERT, glsl.SOLID_FRAG);
    this.points = this.program(glsl.POINT_VERT, glsl.POINT_FRAG);

    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const dynamic = () => {
      const vao = gl.createVertexArray()!;
      const buf = gl.createBuffer()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
      return [vao, buf] as const;
    };
    [this.solidVao, this.solidBuf] = dynamic();
    [this.pointVao, this.pointBuf] = dynamic();

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  private upload(name: string, source: HTMLCanvasElement, repeat = false) {
    const gl = this.gl;
    if (this.tex[name]) gl.deleteTexture(this.tex[name]);
    const t = (this.tex[name] = gl.createTexture()!);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private cut(texHeight: number) {
    const f = (this.frame = art.frameFor(this.aspect, texHeight));
    const a = this.aspect;
    this.range = art.commitRange(f, this.opt.weeks);
    this.land = art.ground(f);
    this.upload('clouds', art.clouds(f), true);
    this.upload('range', this.range.canvas);
    this.upload('far', art.farHills(f));
    this.upload('near', art.nearHills(f));
    this.upload('ground', this.land.canvas);
    const wide = Math.min(a * 1.28, 2.05);
    const place = this.portrait ? { x: 0, y: 0.12, width: a * 1.82 } : { x: -a * 0.16, y: 0.02, width: wide };
    this.upload('name', art.lettering(f, 'Karmanya', this.opt.font, place));
    this.upload('lab', art.lettering(f, 'Edit me', this.opt.font, this.portrait ? { x: 0, y: 0.42, width: a * 1.5 } : { x: a * 0.42, y: 0.06, width: a * 0.92 }));
    this.upload('hello', art.lettering(f, 'Say hello', this.opt.font, { ...place, width: this.portrait ? a * 1.8 : Math.min(a * 1.2, 1.95) }));

    this.kite.x = a * 0.6;
    this.kite.y = 0.35;
    this.tail = Array.from({ length: 16 }, (_, i) => ({ x: this.kite.x, y: this.kite.y - i * 0.02, px: this.kite.x, py: this.kite.y - i * 0.02 }));
  }

  // --- one frame ---------------------------------------------------------------

  private arcWidth = () => (this.portrait ? this.aspect * 0.8 : this.aspect * 0.72);

  private orbit2d(which: 'sun' | 'moon'): [number, number] {
    const a = ((this.shownHour - 6) / 12) * Math.PI + (which === 'moon' ? Math.PI : 0);
    return [-Math.cos(a) * this.arcWidth(), ARC.y + bend(Math.sin(a), 0.66) * ARC.h];
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.paused) return;
    const began = performance.now();
    const real = this.last ? (now - this.last) / 1000 : 1 / 60;
    const dt = Math.min(0.25, real);
    this.last = now;

    const moving = this.step(this.opt.reducedMotion ? 1 : dt);
    this.draw();

    this.cost = this.cost * 0.95 + (performance.now() - began) * 0.05;
    this.counted++;
    if (!this.countedAt) this.countedAt = now;
    if (now - this.countedAt > 1000) {
      this.fps = Math.round((this.counted * 1000) / (now - this.countedAt));
      this.counted = 0;
      this.countedAt = now;
      this.adapt();
    }
    this.dirty = false;
    if (!this.opt.reducedMotion || moving) this.raf = requestAnimationFrame(this.tick);
    else this.last = 0;
  };

  /** Draws fewer pixels on machines that cannot keep up. */
  private adapt() {
    this.slow = this.fps < 42 ? this.slow + 1 : 0;
    if (this.slow >= 3 && this.quality > 0.5) {
      this.quality = Math.max(0.5, this.quality * 0.78);
      this.slow = 0;
      this.resize();
    }
  }

  private step(dt: number): boolean {
    const still = this.opt.reducedMotion;
    if (!still) this.time += dt;
    if (this.live) {
      const now = hourInIndia();
      this.targetHour += ((((now - this.targetHour) % 24) + 36) % 24) - 12;
      this.hour = now;
    }
    const before = this.shownHour;
    this.shownHour = still ? this.targetHour : approach(this.shownHour, this.targetHour, this.time < 4 ? 1.6 : 9, dt);
    if (Math.abs(this.targetHour - this.shownHour) < 0.004) this.shownHour = this.targetHour;
    this.drift += (this.shownHour - before) * 0.03 + (still ? 0 : dt * 0.0016);
    this.recolour();

    this.e = still ? (this.explode > 0.5 ? 1 : 0) : approach(this.e, this.explode, 7, dt);
    if (this.explode < 0.02) {
      this.spin.yaw = approach(this.spin.yaw, 0, 4, dt);
      this.spin.pitch = approach(this.spin.pitch, 0, 4, dt);
    }
    const p = this.pointer;
    const lx = p.active && !still ? clamp(p.x / this.aspect, -1, 1) : 0;
    const ly = p.active && !still ? clamp(p.y, -1, 1) : 0;
    this.lean.x = approach(this.lean.x, lx, 3.2, dt);
    this.lean.y = approach(this.lean.y, ly, 3.2, dt);

    SHEETS.forEach((_, i) => {
      this.vis[i] = approach(this.vis[i], this.visible[i] ? 1 : 0, 10, dt);
      const dim = this.focus < 0 || this.focus === i || this.explode < 0.3 ? 1 : 0.28;
      this.dim[i] = approach(this.dim[i], dim, 10, dt);
    });
    if (this.title !== this.titleNext) {
      this.titleFade = still ? 0 : this.titleFade - dt * 4;
      if (this.titleFade <= 0) {
        this.title = this.titleNext;
        this.titleFade = still ? 1 : 0;
      }
    } else this.titleFade = Math.min(1, this.titleFade + dt * 3);

    // The springs need short steps; everything else is exact at any pace.
    if (!still) for (let left = dt; left > 1e-4; left -= 1 / 60) this.fly(Math.min(left, 1 / 60));
    return still && this.title !== this.titleNext;
  }

  private fly(dt: number) {
    const k = this.kite;
    const t = this.time;
    const p = this.pointer;
    const follow = p.active && this.e < 0.1 && this.explode < 0.1;
    const tx = follow ? p.x : this.aspect * (this.portrait ? 0.3 : 0.62) + Math.sin(t * 0.43) * 0.16 * this.aspect + Math.sin(t * 1.1) * 0.03;
    const ty = follow ? Math.max(p.y + 0.02, -0.28) : 0.42 + Math.sin(t * 0.61) * 0.12;
    // A damped spring, with gusts.
    const ax = (tx - k.x) * 26 - k.vx * 6.4 + Math.sin(t * 2.3) * 0.22 + Math.sin(t * 5.1) * 0.12;
    const ay = (ty - k.y) * 26 - k.vy * 6.4 + Math.sin(t * 3.1 + 1) * 0.2;
    k.vx += ax * dt;
    k.vy += ay * dt;
    k.x += k.vx * dt;
    k.y += k.vy * dt;
    const [hx, hy] = this.land.hand;
    const pull = Math.atan2(k.y - hy, k.x - hx) - Math.PI / 2;
    const want = clamp(pull * 0.35 - k.vx * 0.42 + Math.sin(t * 2.7) * 0.05, -1.25, 1.25);
    k.angle = approach(k.angle, want, 9, dt);

    // The tail is a chain of points held a fixed distance apart (Verlet).
    const s = this.kiteSize();
    const root = this.kitePoint(0, -1.02);
    const gap = s * 0.24;
    this.tail.forEach((n, i) => {
      if (i === 0) {
        n.x = root[0];
        n.y = root[1];
        return;
      }
      const vx = (n.x - n.px) * 0.94;
      const vy = (n.y - n.py) * 0.94;
      n.px = n.x;
      n.py = n.y;
      n.x += vx + (Math.sin(t * 2.4 - i * 0.5) * 0.25 - 0.12) * dt * dt * 9;
      n.y += vy - 1.5 * dt * dt;
    });
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 1; i < this.tail.length; i++) {
        const a = this.tail[i - 1];
        const b = this.tail[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1e-6;
        const m = (d - gap) / d;
        if (i === 1) {
          b.x -= dx * m;
          b.y -= dy * m;
        } else {
          a.x += dx * m * 0.5;
          a.y += dy * m * 0.5;
          b.x -= dx * m * 0.5;
          b.y -= dy * m * 0.5;
        }
      }
    }

    for (const l of this.lanterns) {
      l.age += dt;
      l.y += dt * (0.07 + 0.03 * Math.min(1, l.age));
      l.x += dt * (l.vx + Math.sin(l.age * 0.8 + l.phase) * 0.02);
      l.size *= 1 - dt * 0.03;
    }
    this.lanterns = this.lanterns.filter((l) => l.y < 1.3 && l.age < 24);
  }

  private kiteSize = () => (this.portrait ? 0.085 : 0.095);

  private kitePoint(x: number, y: number): [number, number] {
    const { x: kx, y: ky, angle } = this.kite;
    const s = this.kiteSize();
    const c = Math.cos(angle);
    const n = Math.sin(angle);
    return [kx + (x * c - y * n) * s, ky + (x * n + y * c) * s];
  }

  /** Column-major model-view-projection. At e = 0 the picture fills the view exactly. */
  private matrix(): Float32Array {
    const e = smooth(0, 1, this.e);
    const a = this.aspect;
    const yaw = (-0.72 + this.turn * 0.5 + this.spin.yaw) * e;
    const pitch = (0.36 + this.spin.pitch) * e;
    const fit = this.explodedScale();
    const s = 1 + (fit - 1) * e;
    const ox = this.portrait ? 0 : a * 0.37 * e;
    const oy = this.portrait ? 0.42 * e : 0.02 * e;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // Rotation: pitch after yaw. Rows of R * s.
    const r = [
      [cy * s, 0, sy * s, ox],
      [sp * sy * s, cp * s, -sp * cy * s, oy],
      [-cp * sy * s, sp * s, cp * cy * s, 0],
    ];
    const f = CAMERA;
    const m = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      m[c * 4] = (r[0][c] * f) / a;
      m[c * 4 + 1] = r[1][c] * f;
      m[c * 4 + 2] = 0;
      m[c * 4 + 3] = (c === 3 ? CAMERA : 0) - r[2][c];
    }
    return m;
  }

  private explodedScale = () => (this.portrait ? 0.46 : Math.min(0.42, 0.25 * this.aspect));

  private sheetZ(i: number) {
    const lift = this.focus === i && this.explode > 0.3 ? 0.12 : 0;
    return ((i - 4) * (this.portrait ? 0.2 : 0.4) + lift) * smooth(0, 1, this.e);
  }

  private draw() {
    const gl = this.gl;
    const { palette: P, frame: f } = this;
    const flat = 1 - smooth(0, 1, this.e);
    const mvp = this.matrix();
    const sun = this.orbit2d('sun');
    const moon = this.orbit2d('moon');
    const up = (y: number) => smooth(-0.5, -0.05, y);
    const bright = up(sun[1]) >= up(moon[1]) ? sun : moon;
    const back = mix(P.near, P.far, 0.12 * P.night);
    const line: RGB = [1, 0.957, 0.875];

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(...back, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const begin = (prog: Program, i: number, half: [number, number], depth: number, at: [number, number] = [0, 0]) => {
      gl.useProgram(prog.id);
      gl.bindVertexArray(this.quad);
      const u = prog.at;
      gl.uniformMatrix4fv(u.uMVP, false, mvp);
      gl.uniform2f(u.uHalf, ...half);
      // Nearer sheets shift further, against the pointer.
      gl.uniform2f(u.uShift, at[0] - this.lean.x * depth * 0.075 * flat, at[1] - this.lean.y * depth * 0.026 * flat);
      gl.uniform1f(u.uZ, this.sheetZ(i));
      gl.uniform2f(u.uClip, this.aspect, 1);
      gl.uniform1f(u.uE, 1 - flat);
      gl.uniform1f(u.uVis, this.vis[i]);
      gl.uniform1f(u.uDim, this.dim[i]);
      gl.uniform3f(u.uLine, ...line);
      return u;
    };
    const strip = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const full: [number, number] = [f.halfW, f.halfH];

    // 0: sky
    let u = begin(this.sky, 0, full, 0);
    gl.uniform3f(u.uTop, ...P.top);
    gl.uniform3f(u.uHorizon, ...P.horizon);
    gl.uniform3f(u.uGlow, ...P.glow);
    gl.uniform3f(u.uSun, sun[0], sun[1], up(sun[1]));
    gl.uniform3f(u.uMoon, moon[0], moon[1], up(moon[1]));
    gl.uniform1f(u.uNight, P.night);
    gl.uniform1f(u.uT, this.time);
    strip();

    // 1: sun and moon
    const r = this.portrait ? 0.085 : 0.12;
    for (const [at, isMoon] of [[sun, 0], [moon, 1]] as const) {
      if (at[1] < -0.75) continue;
      u = begin(this.orb, 1, full, 0);
      gl.uniform2f(u.uCentre, ...at);
      gl.uniform3f(u.uColor, ...(isMoon ? ([1, 0.955, 0.84] as RGB) : mix(P.glow, [1, 0.83, 0.36], 0.55)));
      gl.uniform3f(u.uShade, ...P.top);
      gl.uniform1f(u.uR, isMoon ? r * 0.8 : r);
      gl.uniform1f(u.uMoon, isMoon);
      gl.uniform1f(u.uHot, this.sunHot ? 1 : 0);
      strip();
    }

    const dx = bright[0];
    const dy = bright[1] + 0.3;
    const dl = Math.hypot(dx, dy) || 1;
    const lightColor = mix(P.glow, P.horizon, 0.2);
    const paper = (i: number, tex: string, color: RGB, depth: number, o: { fog?: number; drift?: number; alpha?: number; shadow?: number } = {}) => {
      const u = begin(this.paper, i, full, depth);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[tex]);
      gl.uniform1i(u.uTex, 0);
      gl.uniform3f(u.uColor, ...color);
      gl.uniform3f(u.uFog, ...mix(P.horizon, color, 0.35));
      gl.uniform3f(u.uWindow, 1, 0.8, 0.42);
      gl.uniform2f(u.uPx, 1 / f.w, 1 / f.h);
      gl.uniform2f(u.uLight, dx / dl, dy / dl);
      gl.uniform3f(u.uLightColor, ...lightColor);
      gl.uniform1f(u.uLit, 0.12 + 0.88 * P.night);
      gl.uniform1f(u.uFogAmount, o.fog ?? 0);
      gl.uniform1f(u.uDrift, o.drift ?? 0);
      gl.uniform1f(u.uAlpha, o.alpha ?? 1);
      gl.uniform1f(u.uShadow, o.shadow ?? 0.5);
      strip();
    };

    paper(2, 'clouds', mix(P.horizon, mix(P.glow, P.top, 0.25), 0.4), 0.25, { drift: this.drift, alpha: 0.92 - 0.45 * P.night, shadow: 0.28 });
    paper(3, 'range', mix(P.far, P.horizon, 0.16), 0.3, { fog: 0.6, shadow: 0.35 });
    paper(4, this.title, P.title, 0.5, { alpha: this.titleFade, shadow: 0.5 });
    paper(5, 'far', P.mid, 0.75, { fog: 0.18 });
    paper(6, 'near', mix(P.mid, P.near, 0.52), 1.1);
    this.drawPoints(mvp, flat, P);
    paper(7, 'ground', P.near, 1.7, { shadow: 0.6 });
    this.outline(begin);
    this.drawKite(mvp, flat);

    if (this.effect) this.drawEffect();
  }

  /** The kite's own sheet, seen only when the sheets are apart. */
  private outline(begin: (p: Program, i: number, half: [number, number], depth: number) => Program['at']) {
    if (this.e < 0.01) return;
    const u = begin(this.orb, 8, [this.frame.halfW, this.frame.halfH], 0);
    this.gl.uniform2f(u.uCentre, 99, 99);
    this.gl.uniform1f(u.uR, 0.1);
    this.gl.uniform3f(u.uColor, 0, 0, 0);
    this.gl.uniform3f(u.uShade, 0, 0, 0);
    this.gl.uniform1f(u.uMoon, 0);
    this.gl.uniform1f(u.uHot, 0);
    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
  }

  private drawPoints(mvp: Float32Array, flat: number, P: Palette) {
    const gl = this.gl;
    const v: number[] = [];
    const t = this.time;
    const a = this.aspect;
    const z6 = this.sheetZ(6);
    const z2 = this.sheetZ(2);

    if (P.night < 0.6) {
      const day = (1 - P.night / 0.6) * this.vis[2] * this.dim[2];
      for (const b of this.birds) {
        const x = (((b[0] * 0.5 + t * (0.011 + b[1] * 0.004)) % 1.3) - 0.15) * 2 * a - a;
        const y = 0.52 + b[2] * 0.3 + Math.sin(t * 0.4 + b[3] * TAU) * 0.03;
        if (Math.abs(x) < a) v.push(x, y, z2 + 0.01, 0.035 + b[4] * 0.02, 1, t * (6 + b[1] * 3) + b[3] * TAU, day * 0.8);
      }
    }
    if (P.night > 0.05) {
      for (const n of this.flies) {
        let x = (n[0] * 2 - 1) * a + Math.sin(t * (0.2 + n[1] * 0.4) + n[2] * TAU) * 0.1;
        let y = -0.72 + n[3] * 0.72 + Math.sin(t * (0.3 + n[4] * 0.5) + n[5] * TAU) * 0.05;
        // They make way for the pointer.
        const dx = x - this.pointer.x;
        const dy = y - this.pointer.y;
        const push = this.pointer.active ? Math.exp(-(dx * dx + dy * dy) * 26) * 0.12 : 0;
        const d = Math.hypot(dx, dy) || 1;
        x += (dx / d) * push;
        y += (dy / d) * push;
        const glow = 0.2 + 0.8 * Math.pow(0.5 + 0.5 * Math.sin(t * (0.7 + n[6] * 1.4) + n[7] * TAU), 3);
        v.push(x, y, z6 + 0.02, 0.05 + n[8] * 0.05, 0, 0, glow * P.night * this.vis[6] * this.dim[6]);
      }
    }
    for (const l of this.lanterns) {
      v.push(l.x, l.y, z6 + 0.03, l.size, 2, 0, Math.min(1, l.age * 5) * smooth(24, 18, l.age) * flat);
    }
    if (!v.length) return;
    gl.useProgram(this.points.id);
    gl.bindVertexArray(this.pointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
    const u = this.points.at;
    gl.uniformMatrix4fv(u.uMVP, false, mvp);
    const scale = this.explodedScale();
    gl.uniform1f(u.uPxPerUnit, (this.canvas.height / 2) * (flat + (1 - flat) * scale));
    gl.uniform3f(u.uInk, ...mix(P.near, P.top, 0.25));
    gl.drawArrays(gl.POINTS, 0, v.length / 7);
  }

  private drawKite(mvp: Float32Array, flat: number) {
    const gl = this.gl;
    const v: number[] = [];
    const z = this.sheetZ(8);
    const tri = (a: number[], b: number[], c: number[], color: number[], zs = [z, z, z]) =>
      [a, b, c].forEach((p, i) => v.push(p[0], p[1], zs[i], ...color));
    const ribbon = (pts: number[][], width: (k: number) => number, color: number[], zAt: (k: number) => number) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i], pts[i + 1]];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l = Math.hypot(dx, dy) || 1e-6;
        const ka = i / (pts.length - 1);
        const kb = (i + 1) / (pts.length - 1);
        const na = [(-dy / l) * width(ka), (dx / l) * width(ka)];
        const nb = [(-dy / l) * width(kb), (dx / l) * width(kb)];
        const za = zAt(ka);
        const zb = zAt(kb);
        const p1 = [a[0] + na[0], a[1] + na[1]];
        const p2 = [a[0] - na[0], a[1] - na[1]];
        const p3 = [b[0] + nb[0], b[1] + nb[1]];
        const p4 = [b[0] - nb[0], b[1] - nb[1]];
        tri(p1, p2, p3, color, [za, za, zb]);
        tri(p2, p4, p3, color, [za, zb, zb]);
      }
    };

    // The hand rides on the ground sheet; follow its parallax.
    const hx = this.land.hand[0] - this.lean.x * 1.7 * 0.075 * flat;
    const hy = this.land.hand[1] - this.lean.y * 1.7 * 0.026 * flat;
    const [bx, by] = this.kitePoint(0, 0.05);
    const dist = Math.hypot(bx - hx, by - hy);
    const sag = 0.05 + 0.1 * dist + clamp(-this.kite.vy * 0.08, -0.05, 0.12);
    const z7 = this.sheetZ(7);
    const line = Array.from({ length: 25 }, (_, i) => {
      const k = i / 24;
      return [hx + (bx - hx) * k, hy + (by - hy) * k - Math.sin(k * Math.PI) * sag];
    });
    const px = 2 / this.canvas.clientHeight;
    ribbon(line, () => px * 0.65, [1, 0.957, 0.875, 0.75], (k) => z7 + (z - z7) * k);

    const pink = [0.93, 0.18, 0.44, 1];
    const pinkDark = [0.76, 0.1, 0.35, 1];
    const gold = [1, 0.77, 0.18, 1];
    const goldDark = [0.93, 0.62, 0.1, 1];
    ribbon(this.tail.map((n) => [n.x, n.y]), (k) => 0.0045 * (1 - k * 0.6), pink, () => z);
    for (const i of [4, 8, 12]) {
      const n = this.tail[i];
      const m = this.tail[i + 1];
      const l = Math.hypot(m.x - n.x, m.y - n.y) || 1e-6;
      const [dx, dy] = [((m.x - n.x) / l) * 0.014, ((m.y - n.y) / l) * 0.014];
      const wide = 1.25;
      tri([n.x, n.y], [n.x - dy * wide + dx * 0.6, n.y + dx * wide + dy * 0.6], [n.x - dy * wide - dx * 0.6, n.y + dx * wide - dy * 0.6], gold);
      tri([n.x, n.y], [n.x + dy * wide + dx * 0.6, n.y - dx * wide + dy * 0.6], [n.x + dy * wide - dx * 0.6, n.y - dx * wide - dy * 0.6], goldDark);
    }
    // An Indian fighter kite: a diamond, a bowed cross-spar, a small fin.
    const K = (x: number, y: number) => this.kitePoint(x, y);
    tri(K(0, -0.72), K(-0.2, -1.08), K(0.2, -1.08), gold);
    tri(K(0, 1), K(-0.92, 0.1), K(0, 0.1), pink);
    tri(K(0, 1), K(0.92, 0.1), K(0, 0.1), pinkDark);
    tri(K(0, -0.86), K(-0.92, 0.1), K(0, 0.1), gold);
    tri(K(0, -0.86), K(0.92, 0.1), K(0, 0.1), goldDark);
    const bow = Array.from({ length: 9 }, (_, i) => {
      const x = -0.92 + (i / 8) * 1.84;
      return K(x, 0.1 + 0.34 * (1 - (x / 0.92) ** 2));
    });
    ribbon(bow, () => 0.0022, [1, 0.957, 0.875, 0.95], () => z);
    ribbon([K(0, 1), K(0, -0.9)], () => 0.0022, [1, 0.957, 0.875, 0.95], () => z);

    gl.useProgram(this.solid.id);
    gl.bindVertexArray(this.solidVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.solidBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
    gl.uniformMatrix4fv(this.solid.at.uMVP, false, mvp);
    gl.uniform1f(this.solid.at.uAlpha, this.vis[8] * this.dim[8]);
    gl.drawArrays(gl.TRIANGLES, 0, v.length / 7);
  }

  private drawEffect() {
    const gl = this.gl;
    const { width, height } = this.canvas;
    gl.activeTexture(gl.TEXTURE0);
    if (!this.copy) {
      this.copy = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this.copy);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    } else gl.bindTexture(gl.TEXTURE_2D, this.copy);
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, width, height, 0);
    const { id, at } = this.effect!;
    gl.useProgram(id);
    gl.bindVertexArray(this.quad);
    if (at.uScene) gl.uniform1i(at.uScene, 0);
    if (at.res) gl.uniform2f(at.res, width, height);
    if (at.mouse) gl.uniform2f(at.mouse, (this.pointer.x / this.aspect + 1) / 2, (this.pointer.y + 1) / 2);
    if (at.t) gl.uniform1f(at.t, this.time);
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND);
  }
}
