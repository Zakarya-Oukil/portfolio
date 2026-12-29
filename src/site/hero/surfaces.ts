/**
 * Tiling textures made on the spot, shared by every mask, the cloth and the haze:
 *   grime  red: scratches, green: smudges, blue: fine grain, alpha: blotches
 *   bumps  red and green: slope of scratches and paint, blue and alpha: slope of carbon weave
 */
import * as THREE from 'three';

const SIZE = 512;

/** Small, fast and repeatable, so that a mask wears the same scratches on every visit. */
export function dice(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Cloudy noise that repeats without a seam. */
function clouds(cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE), roll = dice(seed);
  let gain = .5, total = 0;
  for (let o = 0; o < octaves; o++, cells *= 2, gain *= .5) {
    const grid = Float32Array.from({ length: cells * cells }, roll), step = cells / SIZE;
    for (let y = 0, k = 0; y < SIZE; y++) {
      const fy = y * step, iy = Math.floor(fy), ty = (fy - iy) ** 2 * (3 - 2 * (fy - iy)), a = iy * cells, b = (iy + 1) % cells * cells;
      for (let x = 0; x < SIZE; x++, k++) {
        const fx = x * step, ix = Math.floor(fx), tx = (fx - ix) ** 2 * (3 - 2 * (fx - ix)), jx = (ix + 1) % cells;
        const top = grid[a + ix] + (grid[a + jx] - grid[a + ix]) * tx, low = grid[b + ix] + (grid[b + jx] - grid[b + ix]) * tx;
        out[k] += (top + (low - top) * ty) * gain;
      }
    }
    total += gain;
  }
  return out.map(v => v / total);
}

/** Hairline scratches: many faint, a few deep, mostly following the way a hand would wipe. */
function scratches(): Float32Array {
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d', { willReadFrequently: true })!, roll = dice(41);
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

function draw() {
  if (kept) return kept;
  const scratch = scratches(), smudge = clouds(5, 5, 7), blotch = clouds(9, 4, 19), peel = clouds(48, 2, 23), roll = dice(3);
  const grime = new Uint8Array(SIZE * SIZE * 4), bumps = new Uint8Array(SIZE * SIZE * 4), wrap = SIZE - 1;
  const height = (x: number, y: number) => { const k = (y & wrap) * SIZE + (x & wrap); return peel[k] * 1.5 - scratch[k] * .55; };
  for (let y = 0, k = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, k++) {
    grime.set([byte(scratch[k]), byte((smudge[k] - .5) * 1.7 + .5), byte(roll()), byte((blotch[k] - .5) * 1.9 + .5)], k * 4);
    // Twill: each thread passes over two and under two, one step further along on every row.
    const tx = x / 8, ty = y / 8, ix = Math.floor(tx), iy = Math.floor(ty), fx = tx - ix - .5, fy = ty - iy - .5, over = ((ix + iy) & 3) < 2;
    const [wx, wy] = over ? [fx * 1.25, fy * .22] : [fx * .22, fy * 1.25];
    bumps.set([byte(.5 - (height(x + 1, y) - height(x - 1, y)) * .9), byte(.5 + (height(x, y + 1) - height(x, y - 1)) * .9), byte(.5 + wx * .5), byte(.5 - wy * .5)], k * 4);
  }
  return kept = { grime, bumps };
}

export function createSurfaces() {
  const texture = (data: Uint8Array<ArrayBuffer>) => {
    const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
    return t;
  };
  const { grime, bumps } = draw(), made = { grime: texture(grime), bumps: texture(bumps) };
  return { ...made, dispose() { made.grime.dispose(); made.bumps.dispose(); } };
}
export type Surfaces = ReturnType<typeof createSurfaces>;
