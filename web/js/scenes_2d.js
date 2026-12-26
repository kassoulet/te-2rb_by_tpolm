// scenes_2d.js - the 2D compositor of te-2rb: every picture of the demo as a function of (run, picture number n) (3D layers: hooks).
// The original draws in a free loop (no retrace wait, no frame cap); positions come from a 70 Hz clock and the music row, some state goes per picture.
// A Run says at which clock ticks pictures are drawn. The player uses NATIVE (one picture per clock tick, 70/s, see "held" below); the node tools use
// Run({step: 7, held: false}) = the 10 pictures/s of the reference recordings, bit-exact against re/golden*, and short recordings at 1 tick per picture (tools/ratecheck.py).
// The 3D layers are plugged through `hooks.sN = (acc, clk, ...) => {add the 3D layer into acc, mod 256}`; all are set below.
import {W, H, WH, tex, sprite, addSlide, copySlide, digits, loadDigits, Palette, greyOf, initDac} from './layers.js';
import {grainForCall} from './noise.js';
import {layer as tvLayer} from './scenes_3d.js';
import {drawDo} from './scene_do.js';
import {s3 as s3Layer, s4 as s4Layer, s5 as s5Layer} from './scenes_3d_b.js';
import {pallo as palloLayer, exe as exeLayer} from './scenes_3d_c.js';
import {bom as bomLayer} from './scenes_3d_d.js';
import {s9 as s9Layer, s10 as s10Layer} from './scenes_3d_e.js';
import {s11 as s11Layer, s12 as s12Layer} from './scenes_3d_f.js';
const isNode = typeof window === 'undefined';
const rows = JSON.parse(isNode ? (await import('fs')).readFileSync(new URL('../data/xmrows.json', import.meta.url), 'utf8') : await (await fetch(new URL('../data/xmrows.json', import.meta.url))).text());

export const hooks = {s2: drawDo, s3: s3Layer, s4: s4Layer, s5: s5Layer, s6: palloLayer, s7: exeLayer, s8: bomLayer, s9: s9Layer, s10: s10Layer, s11: s11Layer, s12: s12Layer};   // 3D layers of the later scenes (external); null = missing, the 2D part still renders
// Exit gates of S0..S12: a scene loop ends at the first picture whose music position is >= [order, row] (0x1e044); the next scene starts with that picture
const GATE = [[1, 0xb], [4, 8], [5, 0x17], [8, 0], [10, 0x23], [13, 0x14], [16, 0x13], [20, 0], [22, 4], [24, 6], [26, 5], [27, 4], [29, 0x16]];
const OLD = 7;                                                  // ticks per picture of the reference recordings; the held effects keep moving on this grid
export function pos(tick) {                                     // [order,row] of the music at a clock tick
  const t = tick / 70; let lo = 0, hi = rows.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (rows[m][2] <= t) lo = m; else hi = m - 1; }
  return [rows[lo][0], rows[lo][1]];
}
// step = clock ticks per picture; from = that many pictures are first drawn at 7 ticks each (recordings that start from a 7-tick checkpoint).
// held = true: the effects that the original advances once per picture (trails, S2 flash, S6 pulse) keep the speed they have at 10 pictures/s (35 for the pulse).
// held = false: once per picture, as the original's code does.
export class Run {
  constructor({step = 1, from = 0, held = true, palloG0 = 2521.349365234375} = {}) {
    Object.assign(this, {step, from, held, palloG0}); this.trails = {}; this.last = {};
    this.start = [0]; let n = 0;                                // first picture of each scene (displayed black, except picture 0)
    for (const [o, r] of GATE) { while (!this.reached(n, o, r)) n++; this.start.push(n); }
    this.count = this.start.pop();                              // pictures of the whole demo
    n = this.start[10]; while (!this.reached(n, 25, 5)) n++;
    this.clkA8 = this.tick(n);                                  // S10 (0x20674): clk_first = clock of the first picture with order*64+row > 1604
  }
  tick(n) { return n <= this.from ? OLD * n : OLD * this.from + (n - this.from) * this.step; }
  at(tick) { const n = tick <= OLD * this.from ? tick / OLD : this.from + (tick - OLD * this.from) / this.step; return Math.max(0, Math.min(this.count - 1, Math.floor(n + 1e-6))); }   // picture on screen at a clock tick
  pos(n) { return n === 0 ? [0, 1] : pos(this.tick(n)); }       // the very first picture already sees row 1
  reached(n, o, r) { const p = this.pos(n); return p[0] * 64 + p[1] >= o * 64 + r; }
  scene(n) { let s = 0; while (s + 1 < this.start.length && n >= this.start[s + 1]) s++; return s; }
  clk0(s) { return this.tick(this.start[s]); }                  // clock at the entry of scene s
}

// S0 (0x1edb0): apup slide index + fade arg by order/row (ranges are [from,to))
const S0 = [[0, 3, 0, 1], [3, 6, 0, 20], [6, 10, 0, 42], [10, 13, 1, 1], [13, 16, 1, 20], [16, 20, 1, 42], [20, 23, 2, 1], [23, 26, 2, 20], [26, 28, 2, 43],
  [28, 31, 3, 1], [31, 34, 3, 20], [34, 36, 3, 43], [36, 39, 4, 1], [39, 42, 4, 20], [42, 54, 4, 43], [54, 57, 5, 1], [57, 60, 5, 20], [60, 99, 5, 43]];
export function s0(order, row) {                                // -> [apup index, arg]
  if (order === 0) { for (const [a, b, s, g] of S0) if (row >= a && row < b) return [s, g]; return [5, 43]; }
  if (order === 1) return [6, row < 3 ? 1 : row < 6 ? 20 : 43];
  return [6, 0];
}
// fade argument given to 0x1e63c at the end of a loop iteration of scene s (see 0x1f604 / 0x1f7c4 / 0x1f990)
export function argOf(s, o, r) {
  switch (s) {
    case 0: return s0(o, r)[1];
    case 1: return 0;
    case 2: return -7;
    case 3: return o === 7 && r >= 0x16 ? Math.trunc(1 + (r - 0x16) * 1.5238095238095237) : 0;
    case 4: return o === 10 && r >= 3 ? Math.trunc(1 + (r - 3) * 2.0) : 0;
    case 5: return o === 13 && r >= 0 ? Math.trunc(1 + r * 3.2) : 0;
    case 6: return o === 16 && r >= 0 ? Math.trunc(1 + r * 3.3684210526315788) : 0;   // 0x1fe5b: (1 + row*3.368), order 16 (= fade out over rows 0..18)
    case 8: return o === 21 && r >= 0x30 ? Math.trunc(1 + (r - 0x30) * 3.2) : o === 22 && r <= 4 ? Math.trunc(1 + (r + 16) * 3.0476190476190474) : 0;   // S8 (0x20226..): fade out at the end of order 21, fade in again at order 22 rows 0..4
    case 9: return o === 23 && r >= 0x32 ? Math.trunc(1 + (r - 0x32) * 3.0476190476190474) : o === 24 && r <= 6 ? Math.trunc(1 + (r + 14) * 3.0476190476190474) : 0;   // S9 (0x2043e..): fade out at the end of order 23, hold until 24.6
    case 10: return o === 25 && r >= 4 || o === 26 && r <= 5 ? Math.trunc(1 + (r - 0x1c) * 0.9846153846153847) : 0;   // S10 (0x20673..): arg 0 until order 25 row 4 (then 1+(row-0x1c)*0.9846, unverified/not needed before frame 2500)
    case 11: return o === 27 ? Math.trunc(1 + r * 16) : 0;   // S11 (0x20888..): fade out over order 27 rows 0..3 (1+row*16, 0x1016d9)
    case 12: return o === 29 ? Math.trunc(1 + r * 2.909090909090909) : 0;   // S12 (0x20a4c..): fade out at order 29 (0x1016f1), end not verified (> frame 2799)
    default: return o === 19 && r >= 0x2c ? Math.trunc(1 + (r - 0x2c) * 3.0476190476190474) : -6;   // S7 (0x2005f..): palette flicker (-6) until order 19 row 0x2c, then fade out
  }
}
const FLASH = [0, 4, 8, 0xb, 0x13, 0x16, 0x26, 0x28, 0x3b];    // 0x1ecc8: rows that restart the flash at x2
const f32 = Math.fround;
// scale used by the flash call of S2's picture n. Original: 2 on the rows above, else its square root, once per picture.
// Held: the same curve on the clock, one square root per 7 ticks (2^(1/2^m), m = ticks since the last flash row / 7), so a flash still takes about 0.6 s to die.
function flashScale(run, n) {
  const n0 = run.start[2], hit = (j) => FLASH.includes(run.pos(j)[1]);
  let j = n; while (j >= n0 && !hit(j)) j--;
  if (j < n0) return 1;
  if (run.held) return f32(2 ** (2 ** ((run.tick(j) - run.tick(n)) / OLD)));
  let s = 2; for (; j < n; j++) s = f32(Math.sqrt(s)); return s;
}
// DAC in force when picture n is shown: the palette set by the 0x1e63c call at the end of picture n-1 (clock already advanced to tick(n)).
// LAG 1: the loops of S0..S2 poll the music position before drawing, the later ones after.
const LAG = [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
export function dacAt(run, n) {
  if (n === 0) return initDac();
  if (run.start.includes(n)) return new Uint8Array(768);        // scene opening picture: black palette
  const s = run.scene(n - 1), [o, r] = run.pos(n - LAG[s]), arg = argOf(s, o, r), p = new Palette();
  if (arg === -7) p.scale = s === 2 ? flashScale(run, n - 1) : 2;   // S10 reaches -7 once (row 0x13, in the FLASH list -> scale 2.0)
  if (arg === -6) p.clk0 = run.clk0(7);
  return p.dac(arg, run.tick(n), r);
}

// ---- per scene buffers (the framebuffer "acc" before the palette) ----
const addRect = (acc, L, x0, y0, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y0 + y) * W + x0 + x; acc[p] = (acc[p] + L[y * w + x]) & 255; } };
const S7SLIDE = ['cred1', 'cred2', 'cred3', 'cred4', 'cred5', 'cred6', 'cred7', 'cred8', 'love', 'love', 'love'];
const halve = (buf, slide) => { for (let i = 0; i < WH; i++) buf[i] = (buf[i] + slide[i]) >> 1; };
// Trail scenes (S4, S6, S9..S12), original: once per picture buf = (buf + slide) >> 1, then the 3D layer is added in place; the first picture averages the previous
// scene's last buffer (0x1fc28 loop / S4's). Replays forward from the scene start after a backward seek (held: from the last copy kept).
async function trail(run, s, n, slide, draw) {
  const d = (await tex(slide)).d, n0 = run.start[s];
  if (run.held) return heldTrail(run, s, n, d, draw);
  let t = run.trails[s];
  if (!t || t.n > n) t = {n: n0 - 1, acc: await accOf(run, n0 - 1)};
  while (t.n < n) { t.n++; halve(t.acc, d); draw(t.acc, run.tick(t.n)); }
  run.trails[s] = t;
  return t.acc.slice();
}
// Held: at 70 pictures/s that trail would fade 7 times faster. The echoes stay on the 7-tick grid counted from the scene start: echo j = the picture at tick t0 + 7j,
// halved once per 7 ticks. Between two grid points the background goes linearly from one state to the next (the newest echo comes in, the older ones fade)
// and the 3D layer is drawn on top at the picture's own tick. On the grid points the picture is the one of the original's rule at 7 ticks per picture.
async function heldTrail(run, s, n, d, draw) {
  const t0 = run.clk0(s), tick = run.tick(n), j = Math.floor((tick - t0) / OLD), f = (tick - t0) % OLD;
  let t = run.trails[s];                                        // {j, back: background at grid point j, full: back + 3D layer}; background at j + 1 = (full + slide) >> 1
  if (!t) t = run.trails[s] = {j: -1, back: new Uint8Array(WH), full: await accOf(run, run.start[s] - 1), saved: []};
  if (!t.saved.length) t.saved.push(t.full.slice());            // copies of `full` before the grid points 0, 32, 64...: a backward seek, or one past a copy, restarts there
  const c = Math.min(j >> 5, t.saved.length - 1);
  if (t.j > j || t.j < 32 * c - 1) { t.j = 32 * c - 1; t.full.set(t.saved[c]); }
  while (t.j < j) {
    t.j++; if (t.j === 32 * t.saved.length) t.saved.push(t.full.slice());
    halve(t.full, d); t.back.set(t.full); draw(t.full, t0 + OLD * t.j);
  }
  if (!f) return t.full.slice();
  const out = new Uint8Array(WH), {back, full} = t, g = OLD - f;
  for (let i = 0; i < WH; i++) out[i] = (back[i] * g + ((full[i] + d[i]) >> 1) * f) * 9363 >> 16;   // = floor(x / 7) for every x <= 7 * 255
  draw(out, tick);
  return out;
}
export async function accOf(run, n) {                            // the 640x480 byte buffer of picture n, before the palette
  const s = run.scene(n), clk = run.tick(n), clk0 = run.clk0(s), acc = new Uint8Array(WH);
  const grain = (first, useA) => grainForCall(acc, first + n - run.start[s], useA);   // one rand() per picture; S3..S7 draw no grain and never call it
  if (s === 0) { const [o, r] = run.pos(n); grain(0); addSlide(acc, await tex('apup' + (s0(o, r)[0] + 1))); }
  else if (s === 1) {
    grain(run.start[1]); addSlide(acc, await tex('alku')); addRect(acc, tvLayer(n > run.start[1] ? run.tick(n - 1) - clk0 : 0), 189, 55, 273, 300);
    digits(acc, Number(BigInt.asUintN(32, BigInt(clk >> 2) * 0x23ec3fn) % 0xf423fn), 190, 377, await loadDigits());   // 0x1e078
  } else if (s === 2) { grain(run.start[2]); addSlide(acc, await tex('donot')); hooks.s2(acc, clk, clk0); }
  else if (s === 3) { copySlide(acc, await tex('500yr')); const o = await tex('8996'); sprite(acc, o, 0, H - o.h); hooks.s3(acc, clk); }
  else if (s === 4) return trail(run, 4, n, 'kikka1', (c, t) => hooks.s4(c, t, clk0));
  else if (s === 5) { copySlide(acc, await tex('odwar')); const o = await tex('6998'); sprite(acc, o, W - o.w, 0); hooks.s5(acc, clk, clk0); }
  else if (s === 6) return trail(run, 6, n, 'middle', (c, t) => hooks.s6(c, t, run.held ? undefined : pulsePhase(run, t)));
  else if (s === 7) { const i = (clk - clk0) >> 8; copySlide(acc, await tex(S7SLIDE[i % 11])); hooks.s7(acc, clk, i & 1 ? 4 : 2); }   // 0x1ff01: (clk-clk0)>>8 mod 11 picks the slide, parity the mode
  else if (s === 8) { grain(run.start[3], true); const o = await tex('6998'); sprite(acc, o, W - o.w, 0); hooks.s8(acc, clk); }   // 0x1dd08(0,0) grain A + 0x1de34 sprite + BOM
  else if (s === 9) return trail(run, 9, n, 'nowhere', hooks.s9);
  else if (s === 10) return trail(run, 10, n, 'nowh2', (c, t) => hooks.s10(c, t, run.clkA8));
  else if (s === 11) return trail(run, 11, n, 'creds', hooks.s11);
  else return trail(run, 12, n, 'copyrigh', hooks.s12);
  return acc;
}
// S6, original: the vertex pulse phase grows by 0.18 (float32) per render call, two calls per picture
function pulsePhase(run, tick) {
  let g = f32(run.palloG0); for (let j = run.start[6]; run.tick(j) < tick; j++) for (let c = 0; c < 2; c++) g = f32(g + f32(0.18));
  return g;
}
export async function frame(run, n) {                           // -> Uint8Array(640*480) display grey
  const acc = await accOf(run, n), g = greyOf(dacAt(run, n)); for (let i = 0; i < WH; i++) acc[i] = g[acc[i]];
  return acc;
}

// player contract: scene = {start,end,render(ctx,t)}, t = music seconds. render is async (textures), so calls are queued (the trail scenes keep state) and only the latest is drawn.
export const NATIVE = new Run();                                // one picture per clock tick; a 60 Hz screen shows 60 of the 70
let q = Promise.resolve(), latest = 0, shown = -1, im = null, px = null;
export const scenes = [{name: 'demo', start: 0, end: 307.3, render(ctx, t) {   // after the last picture (300.5 s) it is held
  const my = ++latest, n = NATIVE.at(t * 70);
  if (n === shown) return;                                      // screens faster than 70 Hz: the canvas already holds this picture
  return q = q.then(() => my === latest ? accOf(NATIVE, n) : null).then((acc) => {   // superseded requests are dropped before rendering (else a slow scene backs the queue up forever)
    if (!acc || my !== latest) return;
    if (!im) { im = ctx.createImageData(W, H); px = new Uint32Array(im.data.buffer); }
    const grey = greyOf(dacAt(NATIVE, n)), rgba = Uint32Array.from(grey, (v) => (0xff000000 | v * 0x010101) >>> 0);
    for (let i = 0; i < WH; i++) px[i] = rgba[acc[i]];
    ctx.putImageData(im, 0, 0); shown = n;
  });
} }];
