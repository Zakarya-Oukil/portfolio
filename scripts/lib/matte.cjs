// Closed-form matting (Levin et al.): finds how much of every edge pixel is the person, and their true colour there.
// Returns { alpha, F: [r,g,b] } as Float32Arrays in 0..1.
module.exports = function matte(rgb, w, h, known /* 1 person, 0 background, -1 unknown */, { eps = 1e-5, iterations = 900 } = {}) {
  const N = w * h, I = [0, 1, 2].map(c => { const o = new Float64Array(N); for (let k = 0; k < N; k++) o[k] = rgb[k * 3 + c] / 255; return o; });
  // Windows that touch an unknown pixel.
  const need = new Uint8Array(N);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x; let u = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (known[k + j * w + i] < 0) u = 1; need[k] = u; }
  const win = []; for (let k = 0; k < N; k++) if (need[k]) win.push(k);
  const W = win.length, mean = new Float64Array(W * 3), inv = new Float64Array(W * 6), around = [-w - 1, -w, -w + 1, -1, 0, 1, w - 1, w, w + 1];
  for (let q = 0; q < W; q++) {
    const k = win[q]; let mr = 0, mg = 0, mb = 0, rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0;
    for (const d of around) { const r = I[0][k + d], g = I[1][k + d], b = I[2][k + d]; mr += r; mg += g; mb += b; rr += r * r; rg += r * g; rb += r * b; gg += g * g; gb += g * b; bb += b * b; }
    mr /= 9; mg /= 9; mb /= 9; const e = eps / 9;
    rr = rr / 9 - mr * mr + e; rg = rg / 9 - mr * mg; rb = rb / 9 - mr * mb; gg = gg / 9 - mg * mg + e; gb = gb / 9 - mg * mb; bb = bb / 9 - mb * mb + e;
    const A = gg * bb - gb * gb, B = rb * gb - rg * bb, C = rg * gb - rb * gg, det = rr * A + rg * B + rb * C;
    mean.set([mr, mg, mb], q * 3); inv.set([A / det, B / det, C / det, (rr * bb - rb * rb) / det, (rg * rb - rr * gb) / det, (rr * gg - rg * rg) / det], q * 6);
  }
  const L = (v, out) => {
    out.fill(0);
    for (let q = 0; q < W; q++) {
      const k = win[q], mr = mean[q * 3], mg = mean[q * 3 + 1], mb = mean[q * 3 + 2]; let m = 0, cr = 0, cg = 0, cb = 0;
      for (let d = 0; d < 9; d++) { const p = k + around[d], a = v[p]; m += a; cr += (I[0][p] - mr) * a; cg += (I[1][p] - mg) * a; cb += (I[2][p] - mb) * a; }
      m /= 9; cr /= 9; cg /= 9; cb /= 9;
      const o = q * 6, ar = inv[o] * cr + inv[o + 1] * cg + inv[o + 2] * cb, ag = inv[o + 1] * cr + inv[o + 3] * cg + inv[o + 4] * cb, ab = inv[o + 2] * cr + inv[o + 4] * cg + inv[o + 5] * cb;
      for (let d = 0; d < 9; d++) { const p = k + around[d]; out[p] += v[p] - m - ar * (I[0][p] - mr) - ag * (I[1][p] - mg) - ab * (I[2][p] - mb); }
    }
  };
  // Conjugate gradients over the unknown pixels only.
  const x = new Float64Array(N), r = new Float64Array(N), p = new Float64Array(N), Ap = new Float64Array(N), free = new Uint8Array(N);
  for (let k = 0; k < N; k++) { x[k] = known[k] < 0 ? .5 : known[k]; free[k] = known[k] < 0 && need[k] ? 1 : 0; }
  L(x, Ap); let rs = 0; for (let k = 0; k < N; k++) { r[k] = free[k] ? -Ap[k] : 0; p[k] = r[k]; rs += r[k] * r[k]; }
  const first = rs; let it = 0;
  for (; it < iterations && rs > first * 1e-9; it++) {
    L(p, Ap); let pap = 0; for (let k = 0; k < N; k++) if (free[k]) pap += p[k] * Ap[k];
    const a = rs / pap; let next = 0;
    for (let k = 0; k < N; k++) if (free[k]) { x[k] += a * p[k]; r[k] -= a * Ap[k]; next += r[k] * r[k]; }
    const b = next / rs; for (let k = 0; k < N; k++) p[k] = free[k] ? r[k] + b * p[k] : 0; rs = next;
  }
  const alpha = Float32Array.from(x, v => Math.max(0, Math.min(1, v)));
  // True colours on both sides: smooth where the matte is, and adding up to the photo.
  const F = I.map(c => Float32Array.from(c)), B = I.map(c => Float32Array.from(c));
  const seedF = [], seedB = []; for (let k = 0; k < N; k++) { seedF[k] = alpha[k] > .97; seedB[k] = alpha[k] < .03; }
  const grow = (C, seed) => { let done = Uint8Array.from(seed, v => (v ? 1 : 0)); for (let pass = 0; pass < 40; pass++) { const next = done.slice(); let left = 0; for (let y = 1; y < h - 1; y++) for (let X = 1; X < w - 1; X++) { const k = y * w + X; if (done[k]) continue; let n = 0, s = [0, 0, 0]; for (const d of around) if (done[k + d]) { n++; for (let c = 0; c < 3; c++) s[c] += C[c][k + d]; } if (n) { for (let c = 0; c < 3; c++) C[c][k] = s[c] / n; next[k] = 1; } else left++; } done = next; if (!left) break; } };
  grow(F, seedF); grow(B, seedB);
  const mix = []; for (let y = 1; y < h - 1; y++) for (let X = 1; X < w - 1; X++) { const k = y * w + X; if (!seedF[k] && !seedB[k]) mix.push(k); }
  for (let pass = 0; pass < 260; pass++) for (const k of mix) {
    const a = alpha[k]; let ws = 0; const f = [0, 0, 0], b = [0, 0, 0];
    for (const d of [-1, 1, -w, w]) { const wt = Math.abs(a - alpha[k + d]) + .004; ws += wt; for (let c = 0; c < 3; c++) { f[c] += wt * F[c][k + d]; b[c] += wt * B[c][k + d]; } }
    // Minimise (aF + (1-a)B - I)^2 + ws*|F - f|^2 + ws*|B - b|^2
    const m11 = a * a + ws, m12 = a * (1 - a), m22 = (1 - a) * (1 - a) + ws, det = m11 * m22 - m12 * m12;
    for (let c = 0; c < 3; c++) { const v1 = a * I[c][k] + f[c], v2 = (1 - a) * I[c][k] + b[c]; F[c][k] = Math.max(0, Math.min(1, (m22 * v1 - m12 * v2) / det)); B[c][k] = Math.max(0, Math.min(1, (m11 * v2 - m12 * v1) / det)); }
  }
  return { alpha, F, steps: it, windows: W };
};
