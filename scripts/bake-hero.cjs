/**
 * Bakes the images the 3D hero needs from the owner's photo and its cut-out:
 *   portrait.webp  colour and a clean edge; the shirt becomes black cloth that keeps its real folds
 *   relief.webp    red and green: which way the surface faces (right, up); blue: how open it is to light
 *   depth.webp     red: how far each pixel stands out, green: how much it turns with the head, blue: shirt
 * Usage: node scripts/bake-hero.cjs
 * Coordinates are pixels of the 1080x720 source photo, so masks stay registered on the face.
 */
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'public', 'hero');
const PHOTO = path.join(root, 'design-assets/source/portrait-original.jpeg'), CUTOUT = path.join(root, 'design-assets/source/portrait-cutout.png');
const FRAME = { x: 228, y: 96, w: 600, h: 624 }, w = FRAME.w, h = FRAME.h, N = w * h;
const crop = { left: FRAME.x, top: FRAME.y, width: w, height: h };
const CX = 549;

const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, v));
const byte = v => clamp(Math.round(v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const bump = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
const map = fn => { const o = new Float32Array(N); for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) o[k] = fn(k, x + FRAME.x, y + FRAME.y); return o; };

/** Three box blurs: close to a Gaussian, in floating point. The bottom edge is the crop, so edges repeat. */
function blur(src, radius) {
  let a = Float32Array.from(src), b = new Float32Array(N);
  const r = Math.max(1, Math.round(radius)), size = 2 * r + 1;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) { let sum = 0; const row = y * w; for (let i = -r; i <= r; i++) sum += a[row + clamp(i, 0, w - 1)]; for (let x = 0; x < w; x++) { b[row + x] = sum / size; sum += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let sum = 0; for (let i = -r; i <= r; i++) sum += b[clamp(i, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = sum / size; sum += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}
/** Averages `src` over only the pixels that `weight` trusts: carries clean colour across an edge. */
const spread = (src, weight, radius) => { const a = blur(src.map((v, i) => v * weight[i]), radius), b = blur(weight, radius); return a.map((v, i) => v / Math.max(b[i], 1e-4)); };

/** Inflates a silhouette like a balloon, so that every limb gets a round section of its own width. */
function inflate(solid) {
  const s = 2, W = w / s, H = h / s, u = new Float32Array((W + 2) * (H + 2)), inside = new Uint8Array((W + 2) * (H + 2));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) inside[(y + 1) * (W + 2) + x + 1] = solid[y * s * w + (s >> 1) * w + x * s + (s >> 1)] > .5 ? 1 : 0;
  for (let i = 0; i < 1700; i++) {
    for (let x = 1; x <= W; x++) u[(H + 1) * (W + 2) + x] = u[H * (W + 2) + x];      // the body goes on below the crop
    for (let y = 1; y <= H; y++) for (let x = 1; x <= W; x++) {
      const k = y * (W + 2) + x;
      if (inside[k]) u[k] += 1.975 * ((u[k - 1] + u[k + 1] + u[k - W - 2] + u[k + W + 2] + 2) / 4 - u[k]);
    }
  }
  const tall = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = clamp((x + .5) / s + .5, 0, W + .999), fy = clamp((y + .5) / s + .5, 0, H + .999), x0 = Math.floor(fx), y0 = Math.floor(fy), k = y0 * (W + 2) + x0, tx = fx - x0, ty = fy - y0;
    tall[y * w + x] = s * Math.sqrt(Math.max(0, mix(mix(u[k], u[k + 1], tx), mix(u[k + W + 2] ?? 0, u[k + W + 3] ?? 0, tx), ty)));
  }
  return tall;
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const photo = await sharp(PHOTO).extract(crop).removeAlpha().raw().toBuffer();
  const cut = await sharp(CUTOUT).extract(crop).ensureAlpha().extractChannel(3).raw().toBuffer();
  let [R, G, B] = [0, 1, 2].map(c => map(k => photo[k * 3 + c]));
  const luma = (r, g, b) => .299 * r + .587 * g + .114 * b;
  const rough = map(k => cut[k] / 255), raw = map(k => luma(R[k], G[k], B[k]));

  // The edge. Hair is keyed against the bright wall and trees behind it; the rest takes the cut-out, drawn in a little.
  const core = blur(rough, 3).map(v => (v > .985 ? 1 : 0)), beyond = blur(rough, 3).map(v => (v < .015 ? 1 : 0));
  const hair = spread(raw, core, 6), wall = spread(raw, beyond, 7), band = blur(rough, 4);
  const alpha = map((k, x, y) => {
    const plain = smooth(.42, .96, rough[k]);
    const gap = wall[k] - hair[k], key = clamp((wall[k] - 18 - raw[k]) / Math.max(20, gap - 34), 0, 1);
    const trust = smooth(38, 70, gap) * (1 - smooth(244, 262, y)) * (1 - smooth(628, 640, x) * smooth(165, 180, y)) * smooth(.02, .1, band[k]) * (1 - smooth(.94, .995, band[k]));
    return mix(plain, Math.max(key * smooth(.08, .42, band[k]), smooth(.9, 1, band[k])), trust);
  });

  // Block noise from the JPEG goes; then clean colour is carried outwards so no background is left in the edge.
  const calm = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x; let sum = 0, total = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = clamp(y + j, 0, h - 1) * w + clamp(x + i, 0, w - 1), d = raw[q] - raw[k], v = Math.exp(-(i * i + j * j) / 3.4 - d * d / 70); sum += raw[q] * v; total += v; }
    calm[k] = sum / total;
  }
  const solid = blur(rough, 2).map(v => (v > .97 ? 1 : 0)), firm = blur(solid, 1);
  const clean = c => { const soft = blur(c.map((v, i) => v - raw[i]), 1).map((v, i) => v + calm[i]), far = spread(soft, solid, 3); return soft.map((v, i) => mix(far[i], v, smooth(.55, 1, firm[i]))); };
  R = clean(R); G = clean(G); B = clean(B);
  // Where the hair is, by shape: above the hairline and down the temples. Specks of wall seen through the curls go dark.
  const locks = map((k, x, y) => Math.max(1 - smooth(176, 200, y + ((x - 552) / 11) ** 2 * .42), smooth(70, 80, Math.abs(x - 553)) * (1 - smooth(252, 276, y))));
  const fringe = blur(rough, 6).map(v => 1 - smooth(.9, .998, v));
  for (let k = 0; k < N; k++) {
    const l = luma(R[k], G[k], B[k]), over = locks[k] * mix(smooth(50, 80, l), smooth(30, 48, l), fringe[k] * (1 - smooth(560, 600, FRAME.x + k % w)));
    R[k] = mix(R[k], 24, over); G[k] = mix(G[k], 25, over); B[k] = mix(B[k], 34, over);
  }
  const light = map(k => luma(R[k], G[k], B[k]));

  // The collar, traced from the photo: everything outside this line and below the jaw is shirt.
  const throat = [[466, 414], [465.6, 427], [469, 444], [476, 462], [486, 478], [496, 493], [507, 506.5], [518, 518], [530, 529], [544, 542.6], [558, 532.5], [574, 520.5], [586, 510.5], [598, 497.5], [609, 481.5], [617.6, 464], [621.6, 450], [622.8, 438], [620.4, 427], [619.6, 415]];
  const curve = throat.map((p, i) => {
    if (!i) return `L${p}`;
    const a = throat[Math.max(0, i - 2)], b = throat[i - 1], d = throat[Math.min(throat.length - 1, i + 1)];
    if (i === 10 || i === 9) return `L${p}`;                                                    // the point of the V stays sharp
    return `C${b[0] + (p[0] - a[0]) / 6},${b[1] + (p[1] - a[1]) / 6} ${p[0] - (d[0] - b[0]) / 6},${p[1] - (d[1] - b[1]) / 6} ${p[0]},${p[1]}`;
  }).join('');
  const matte = async scale => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="${FRAME.x} ${FRAME.y} ${w} ${h}"><rect x="0" y="0" width="2000" height="2000" fill="#fff"/><rect x="0" y="0" width="2000" height="409" fill="#000"/><path fill="#000" d="M466,400 ${curve} L619.6,400 Z"/></svg>`))
    .flatten({ background: '#fff' }).extractChannel(0).blur(.3 + .35 * scale).raw().toBuffer();
  const shirt = Float32Array.from(await matte(1), v => v / 255);

  // Colour. Skin loses the blue cast of open shade; the shirt becomes black cloth lit only by its own folds.
  const broad = blur(light, 26), fold = map(k => clamp(light[k] / Math.max(12, broad[k]), .45, 1.6));
  const skin = (c, gain) => c.map(v => 255 * Math.pow(clamp(v * gain / 255, 0, 1), .74));
  const cloth = map(k => 38 * Math.pow(fold[k], 2.1) * Math.pow(clamp(broad[k] / 125, .5, 1.3), .5));
  const twice = async (c, kernel = 'lanczos3') => sharp(Buffer.from(Uint8Array.from(c, byte)), { raw: { width: w, height: h, channels: 1 } }).resize(w * 2, h * 2, { kernel }).extractChannel(0).raw().toBuffer();
  const [r2, g2, b2, c2, a2, s2] = await Promise.all([twice(skin(R, 1.06)), twice(skin(G, .93)), twice(skin(B, .73)), twice(cloth), twice(alpha.map(v => v * 255), 'cubic'), matte(2)]);
  const rgba = Buffer.alloc(N * 16);
  for (let k = 0; k < N * 4; k++) {
    const s = s2[k] / 255;
    rgba[k * 4] = byte(mix(r2[k], c2[k] * .97, s)); rgba[k * 4 + 1] = byte(mix(g2[k], c2[k] * .99, s)); rgba[k * 4 + 2] = byte(mix(b2[k], c2[k] * 1.05, s)); rgba[k * 4 + 3] = a2[k];
  }
  await sharp(rgba, { raw: { width: w * 2, height: h * 2, channels: 4 } }).sharpen({ sigma: .8, m1: .6, m2: 1.4 }).webp({ quality: 91, alphaQuality: 100, smartSubsample: true }).toFile(path.join(out, 'portrait.webp'));

  // The surface: an inflated body, a modelled face, and folds and hair read from the photo's own light.
  const tall = blur(inflate(alpha), 3);
  const face = map((k, x, y) => 40 * Math.pow(Math.max(0, 1 - ((x - 547) / 108) ** 2 - ((y - 296) / 150) ** 2), 1.4));
  const boxy = v => { const u = Math.sqrt(Math.max(0, 1 - clamp(v / 112, 0, 1) ** 2)); return 112 * Math.cbrt(1 - u ** 3); };
  const feature = map((k, x, y) => 15 * bump(x, y, 549, 296, 11, 26) + 13 * bump(x, y, 549, 309, 13, 11) + 6 * (bump(x, y, 536, 313, 7, 7) + bump(x, y, 563, 313, 7, 7))
    + 5 * (bump(x, y, 507, 244, 30, 9) + bump(x, y, 592, 243, 30, 9)) - 8 * (bump(x, y, 508, 268, 25, 14) + bump(x, y, 591, 266, 25, 14)) + 4 * (bump(x, y, 508, 268, 12, 8) + bump(x, y, 590, 266, 12, 8))
    + 8 * (bump(x, y, 489, 306, 26, 22) + bump(x, y, 607, 305, 26, 22)) + 4.5 * bump(x, y, 546, 340, 26, 5) - 3 * bump(x, y, 546, 346, 28, 2.6) + 6 * bump(x, y, 546, 352, 22, 6) - 4 * bump(x, y, 546, 366, 22, 6) + 9 * bump(x, y, 546, 396, 26, 18));
  const jaw = y => smooth(400, 475, y);
  const form = blur(map((k, x, y) => mix(boxy(tall[k]) * .92, tall[k] * .5, jaw(y)) + face[k] + feature[k]), 1);
  const fine = blur(light, 1), folds = map(k => fine[k] - broad[k]), strand = (() => { const b = blur(light, 5); return map(k => fine[k] - b[k]); })();
  const grain = blur(map((k, x, y) => shirt[k] * folds[k] * .24 + (1 - shirt[k]) * strand[k] * mix(.03, .42, locks[k])), 1);
  const relief = Buffer.alloc(N * 3);
  const slope = (f, k, x, y) => [(f[y * w + Math.min(w - 1, x + 1)] - f[y * w + Math.max(0, x - 1)]) / 2, (f[Math.min(h - 1, y + 1) * w + x] - f[Math.max(0, y - 1) * w + x]) / 2];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, [ax, ay] = slope(form, k, x, y), [bx, by] = slope(grain, k, x, y), edge = smooth(.5, 1, firm[k]);
    const nx = -(ax + bx * edge), ny = ay + by * edge, l = Math.hypot(nx, ny, 1);
    relief[k * 3] = byte(127.5 + 127.5 * nx / l); relief[k * 3 + 1] = byte(127.5 + 127.5 * ny / l);
    relief[k * 3 + 2] = byte(255 * clamp(mix(1, .55 + .45 * smooth(.62, 1.02, fold[k]), shirt[k]), 0, 1));
  }
  await sharp(relief, { raw: { width: w, height: h, channels: 3 } }).resize(w * 2, h * 2, { kernel: 'cubic' }).webp({ quality: 90, smartSubsample: true }).toFile(path.join(out, 'relief.webp'));

  // Depth, at frame resolution: smoother than the relief, because it moves the picture when the head turns.
  const depth = Buffer.alloc(N * 3);
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) {
    const sx = FRAME.x + x, sy = FRAME.y + y;
    const z = Math.min(tall[k], 112) * mix(.6, .52, jaw(sy)) + face[k] * 1.05 + 22 * bump(sx, sy, CX, 306, 17, 30);
    const turn = (1 - smooth(405, 505, sy)) * (1 - smooth(120, 175, Math.abs(sx - CX)) * smooth(380, 430, sy));
    depth[k * 3] = byte(z / 140 * 255); depth[k * 3 + 1] = byte(turn * 255); depth[k * 3 + 2] = byte(shirt[k] * 255);
  }
  await sharp(depth, { raw: { width: w, height: h, channels: 3 } }).blur(1.8).webp({ quality: 95, smartSubsample: true }).toFile(path.join(out, 'depth.webp'));
  console.log('baked portrait, relief and depth');
})();
