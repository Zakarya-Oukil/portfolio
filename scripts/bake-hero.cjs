/**
 * Bakes the two images the 3D hero needs from the portrait cut-out:
 *   portrait.webp  the graded photo
 *   depth.webp     red: how far each pixel stands out, green: how much it turns with the head, blue: shirt
 * Usage: node scripts/bake-hero.cjs design-assets/source/portrait-cutout.png
 * Coordinates are pixels of the 1080x720 source photo, so masks stay registered on the face.
 */
const sharp = require('sharp');
const path = require('path');
const out = path.join(__dirname, '..', 'public', 'hero');
const FRAME = { x: 228, y: 96, w: 600, h: 624 };
const CX = 549;
const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const inside = (x, y, pts) => pts.reduce((hit, a, i) => {
  const b = pts[(i + pts.length - 1) % pts.length];
  return (a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] ? !hit : hit;
}, false);

/** Two-pass chamfer distance from every solid pixel to the nearest empty one. */
function distance(solid, w, h) {
  const d = Float32Array.from(solid, v => (v ? 1e6 : 0));
  const relax = (k, x, y, dx, dy, cost) => {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w) return;               // the bottom edge is where the crop ends, not an outline
    if (ny >= h) return;
    d[k] = Math.min(d[k], d[ny * w + nx] + cost);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; relax(k, x, y, -1, 0, 1); relax(k, x, y, 0, -1, 1); relax(k, x, y, -1, -1, 1.414); relax(k, x, y, 1, -1, 1.414); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const k = y * w + x; relax(k, x, y, 1, 0, 1); relax(k, x, y, 0, 1, 1); relax(k, x, y, 1, 1, 1.414); relax(k, x, y, -1, 1, 1.414); }
  return d;
}

(async () => {
  require('fs').mkdirSync(out, { recursive: true });
  const { data, info } = await sharp(process.argv[2]).extract({ left: FRAME.x, top: FRAME.y, width: FRAME.w, height: FRAME.h })
    .resize(FRAME.w * 2, FRAME.h * 2, { kernel: 'lanczos3' }).sharpen({ sigma: 0.9 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;

  // Where the shirt is: blue-ish pixels below the chin, softened so no speckle reaches the neck.
  const blue = Buffer.alloc(W * H);
  const neck = [[466, 370], [632, 370], [625, 432], [592, 492], [545, 540], [502, 492], [463, 432]];
  for (let k = 0; k < W * H; k++) {
    const x = FRAME.x + (k % W) / 2, y = FRAME.y + Math.floor(k / W) / 2;
    const collar = inside(x, y, neck);
    blue[k] = clamp(255 * Math.min(1, Math.max(0, (data[k * 4 + 2] - data[k * 4] - (collar ? 24 : 1)) / (collar ? 14 : 9))) * smooth(410, 426, y));
  }
  const shirt = await sharp(blue, { raw: { width: W, height: H, channels: 1 } }).median(9).blur(1.4).extractChannel(0).raw().toBuffer();
  for (let k = 0; k < W * H; k++) {
    const p = k * 4, s = shirt[k] / 255;
    const [r, g, b] = [data[p], data[p + 1], data[p + 2]];
    const dark = (0.299 * r + 0.587 * g + 0.114 * b) * 0.24;
    const lift = v => 255 * Math.pow(v / 255, 0.86);
    data[p] = clamp(lift(r) * (1 - s) + dark * s);
    data[p + 1] = clamp(lift(g) * (1 - s) + dark * s);
    data[p + 2] = clamp(lift(b) * (1 - s) + dark * 1.12 * s);
  }
  await sharp(data, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(out, 'portrait.webp'));

  // Depth at frame resolution: an inflated silhouette, plus the shape of a head, face and nose.
  const w = FRAME.w, h = FRAME.h;
  const solid = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) solid[y * w + x] = data[(y * 2 * W + x * 2) * 4 + 3] > 127 ? 1 : 0;
  const dist = distance(solid, w, h);
  const depth = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, sx = FRAME.x + x, sy = FRAME.y + y;
    const t = Math.min(1, dist[k] / 90);
    let z = 62 * Math.sqrt(1 - (1 - t) ** 2);
    const head = 1 - ((sx - CX) / 112) ** 2 - ((sy - 285) / 165) ** 2;
    z += 42 * Math.sqrt(Math.max(0, head));
    z += 22 * Math.exp(-(((sx - CX) / 17) ** 2) - (((sy - 308) / 30) ** 2));
    const turn = (1 - smooth(405, 505, sy)) * (1 - smooth(120, 175, Math.abs(sx - CX)) * smooth(380, 430, sy));
    depth[k * 3] = clamp(z / 140 * 255);
    depth[k * 3 + 1] = clamp(turn * 255);
    depth[k * 3 + 2] = shirt[y * 2 * W + x * 2];
  }
  await sharp(depth, { raw: { width: w, height: h, channels: 3 } }).blur(2.2).webp({ quality: 95 }).toFile(path.join(out, 'depth.webp'));
  console.log('baked portrait and depth');
})();
