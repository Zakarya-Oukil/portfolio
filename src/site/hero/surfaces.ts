/**
 * Tiling textures made on the spot, shared by every mask, the cloth and the haze:
 *   grime  red: scratches, green: smudges, blue: fine grain, alpha: blotches
 *   bumps  red and green: slope of scratches and paint, blue and alpha: slope of carbon weave
 */
import * as THREE from 'three';
import { canvas2d } from './offpage';

const SIZE = 512;

/** Small, fast and repeatable, so that a mask wears the same scratches on every visit. */
export function dice(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Cloudy noise that repeats without a seam. Soft, so it is worked out at half size. */
const HALF = SIZE / 2;
function clouds(cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(HALF * HALF), roll = dice(seed);
  let gain = .5, total = 0;
  for (let o = 0; o < octaves; o++, cells *= 2, gain *= .5) {
    const grid = Float32Array.from({ length: cells * cells }, roll), left = new Uint16Array(HALF), right = new Uint16Array(HALF), blend = new Float32Array(HALF);
    for (let x = 0; x < HALF; x++) { const f = x * cells / HALF, i = Math.floor(f), t = f - i; left[x] = i; right[x] = (i + 1) % cells; blend[x] = t * t * (3 - 2 * t); }
    for (let y = 0, k = 0; y < HALF; y++) {
      const a = left[y] * cells, b = right[y] * cells, ty = blend[y];
      for (let x = 0; x < HALF; x++, k++) { const l = left[x], r = right[x], tx = blend[x], top = grid[a + l] + (grid[a + r] - grid[a + l]) * tx, low = grid[b + l] + (grid[b + r] - grid[b + l]) * tx; out[k] += (top + (low - top) * ty) * gain; }
    }
    total += gain;
  }
  for (let k = 0; k < out.length; k++) out[k] /= total;
  return out;
}

/** Hairline scratches: many faint, a few deep, mostly following the way a hand would wipe. */
function scratches(): Float32Array {
  const g = canvas2d(SIZE, SIZE, true), roll = dice(41);
  g.fillStyle = '#000'; g.fillRect(0, 0, SIZE, SIZE); g.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const deep = roll() < .09, x = roll() * SIZE, y = roll() * SIZE, a = (roll() < .7 ? .5 + (roll() - .5) * .9 : roll() * Math.PI), l = (deep ? 50 : 18) + roll() * (deep ? 150 : 90), bend = (roll() - .5) * 26;
    g.strokeStyle = `rgba(255,255,255,${deep ? .75 : .1 + roll() * .3})`; g.lineWidth = deep ? 1.3 : .7;
    for (const ox of [-SIZE, 0, SIZE]) for (const oy of [-SIZE, 0, SIZE]) {
      if (x + ox < -l || x + ox > SIZE + l || y + oy < -l || y + oy > SIZE + l) continue;
      g.beginPath(); g.moveTo(x + ox, y + oy);
      g.quadraticCurveTo(x + ox + Math.cos(a) * l / 2 - Math.sin(a) * bend, y + oy + Math.sin(a) * l / 2 + Math.cos(a) * bend, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
      g.stroke();
    }
  }
  const { data } = g.getImageData(0, 0, SIZE, SIZE);
  return Float32Array.from({ length: SIZE * SIZE }, (_, i) => data[i * 4] / 255);
}

const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
let kept: { grime: Uint8Array<ArrayBuffer>; bumps: Uint8Array<ArrayBuffer> } | null = null;

export function draw() {
  if (kept) return kept;
  const scratch = scratches(), smudge = clouds(5, 5, 7), blotch = clouds(9, 4, 19), peel = clouds(48, 2, 23), roll = dice(3);
  const grime = new Uint8Array(SIZE * SIZE * 4), bumps = new Uint8Array(SIZE * SIZE * 4), wrap = SIZE - 1;
  const height = Float32Array.from(scratch, (v, k) => peel[(k >> 10) * HALF + ((k & wrap) >> 1)] * 1.5 - v * .55);
  for (let y = 0, k = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, k++) {
    const h = (y >> 1) * HALF + (x >> 1), at = k * 4, row = y * SIZE;
    grime[at] = byte(scratch[k]); grime[at + 1] = byte((smudge[h] - .5) * 1.7 + .5); grime[at + 2] = byte(roll()); grime[at + 3] = byte((blotch[h] - .5) * 1.9 + .5);
    // Twill: each thread passes over two and under two, one step further along on every row.
    const tx = x / 8, ty = y / 8, ix = Math.floor(tx), iy = Math.floor(ty), fx = tx - ix - .5, fy = ty - iy - .5, over = ((ix + iy) & 3) < 2;
    bumps[at] = byte(.5 - (height[row + ((x + 2) & wrap)] - height[row + ((x - 2) & wrap)]) * .6); bumps[at + 1] = byte(.5 + (height[((y + 2) & wrap) * SIZE + x] - height[((y - 2) & wrap) * SIZE + x]) * .6);
    bumps[at + 2] = byte(.5 + (over ? fx * 1.25 : fx * .22) * .5); bumps[at + 3] = byte(.5 - (over ? fy * .22 : fy * 1.25) * .5);
  }
  return kept = { grime, bumps };
}

/** The textures exist at once, so that shaders can be built around them; `fill` works them out, which takes a moment. */
export function createSurfaces() {
  const texture = () => {
    const t = new THREE.DataTexture(new Uint8Array(SIZE * SIZE * 4), SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 2;
    return t;
  };
  const made = { grime: texture(), bumps: texture() };
  return {
    ...made,
    fill() { const drawn = draw(); (made.grime.image.data as Uint8Array).set(drawn.grime); (made.bumps.image.data as Uint8Array).set(drawn.bumps); made.grime.needsUpdate = made.bumps.needsUpdate = true; },
    dispose() { made.grime.dispose(); made.bumps.dispose(); }
  };
}
export type Surfaces = ReturnType<typeof createSurfaces>;
