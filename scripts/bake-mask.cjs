/**
 * Bakes the hero artwork: the graded portrait cut-out and the robotic mask maps the shader lights.
 * Usage: node scripts/bake-mask.cjs <cutout.png>   (a transparent cut-out of design-assets/source/portrait-original.jpeg)
 * All coordinates are pixels of the 1080x720 source photo, so the mask stays registered on the face.
 */
const sharp = require('sharp');
const path = require('path');
const out = path.join(__dirname, '..', 'public', 'redline');
require('fs').mkdirSync(out, { recursive: true });

const FRAME = { x: 228, y: 96, w: 600, h: 624 };   // portrait window
const BOX = { x: 394, y: 160, w: 310, h: 300 };    // mask window
const CX = 549, S = 4;

const mirror = pts => pts.map(([x, y]) => [2 * CX - x, y]).reverse();
const sym = right => [...right, ...mirror(right)];          // one shape across the centre line
const pair = pts => [pts, mirror(pts)];                     // two mirrored shapes
const circle = (cx, cy, r, n = 40) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i / n * 2 * Math.PI), cy + r * Math.sin(i / n * 2 * Math.PI)]);

const STEEL = [44, 46, 56], DARK = [14, 14, 18], RED = [150, 12, 24], GLASS = [16, 5, 8], BRIGHT = [96, 100, 112];
const parts = [];
const add = (shapes, color, level, gloss, bevel = 5) => shapes.forEach(pts => parts.push({ pts, color, level, gloss, bevel }));

add([sym([[549, 180], [592, 178], [628, 190], [648, 216], [655, 262], [655, 302], [649, 346], [633, 387], [606, 418], [577, 437], [549, 441]])], DARK, 0, 0.25, 9);
add(pair([[552, 186], [592, 183], [626, 196], [642, 220], [648, 244], [604, 238], [570, 246], [552, 264]]), STEEL, 4, 0.55, 7);
add(pair([[570, 190], [592, 188], [618, 199], [628, 214], [590, 212], [566, 228]]), BRIGHT, 6, 0.7, 4);
add([sym([[549, 182], [563, 184], [557, 236], [549, 256]])], RED, 9, 0.8, 5);
add([sym([[549, 260], [564, 253], [598, 241], [650, 245], [655, 276], [628, 298], [580, 303], [560, 288], [549, 281]])], STEEL, 7, 0.6, 4);
add([sym([[549, 265], [566, 259], [598, 248], [644, 251], [647, 273], [624, 291], [583, 295], [563, 280], [549, 274]])], GLASS, 9, 1.0, 9);
add(pair([[566, 303], [582, 307], [628, 302], [651, 284], [649, 336], [632, 374], [608, 357], [584, 321], [568, 314]]), STEEL, 5, 0.55, 8);
add(pair([[612, 312], [642, 305], [640, 334], [628, 354], [614, 340]]), RED, 7, 0.75, 6);
add([sym([[549, 283], [557, 284], [566, 314], [549, 325]])], BRIGHT, 10, 0.75, 6);
add(pair([[609, 366], [632, 381], [608, 416], [578, 435], [552, 440], [552, 411], [585, 400]]), STEEL, 5, 0.55, 7);
add([sym([[549, 323], [578, 327], [605, 361], [584, 397], [549, 408]])], DARK, 8, 0.45, 10);
add([sym([[549, 330], [574, 333], [595, 361], [578, 388], [549, 397]])], STEEL, 11, 0.6, 7);
for (let i = 0; i < 4; i++) { const y = 345 + i * 11, hw = 31 - Math.abs(i - 1.2) * 5; add([sym([[549, y], [549 + hw, y], [549 + hw - 4, y + 4.5], [549, y + 4.5]])], DARK, 7, 0.2, 2); }
[CX + 98, CX - 98].forEach(x => {
  add([circle(x, 322, 29)], STEEL, 12, 0.6, 8);
  add([circle(x, 322, 20)], DARK, 9, 0.5, 4);
  add([circle(x, 322, 11)], BRIGHT, 16, 0.85, 8);
});

/** Light strips: polylines with a width and strength. */
const lights = [];
const strip = (pts, width, power = 1) => lights.push({ pts, width, power });
pair([[568, 266], [601, 262], [638, 256], [630, 270], [594, 278], [574, 276]]).forEach(p => strip([...p, p[0]], 2.2, 1));
pair([[578, 270], [622, 263]]).forEach(p => strip(p, 5.5, 1));
pair([[574, 325], [603, 353], [620, 368]]).forEach(p => strip(p, 2, 0.85));
pair([[601, 385], [582, 420], [560, 430]]).forEach(p => strip(p, 1.6, 0.7));
pair([[566, 197], [562, 234]]).forEach(p => strip(p, 1.4, 0.7));
strip([[549, 190], [549, 244]], 1.6, 1);
[CX + 98, CX - 98].forEach(x => strip(circle(x, 322, 15.5), 2, 0.9));

const segDist = (px, py, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
};
/** Signed distance to a polygon, positive inside. */
const sdf = (px, py, pts) => {
  let d = 1e9, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    d = Math.min(d, segDist(px, py, a, b));
    if ((a[1] > py) !== (b[1] > py) && px < (b[0] - a[0]) * (py - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside ? d : -d;
};
const bounds = (pts, pad) => ({ x0: Math.min(...pts.map(p => p[0])) - pad, x1: Math.max(...pts.map(p => p[0])) + pad, y0: Math.min(...pts.map(p => p[1])) - pad, y1: Math.max(...pts.map(p => p[1])) + pad });
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const clamp = v => Math.max(0, Math.min(255, Math.round(v)));

async function bakeMask() {
  const W = BOX.w * S, H = BOX.h * S, N = W * H;
  const height = new Float32Array(N), alpha = new Float32Array(N), col = new Float32Array(N * 3), gloss = new Float32Array(N), ao = new Float32Array(N).fill(1), glow = new Float32Array(N);
  const each = (pts, pad, fn) => {
    const b = bounds(pts, pad);
    for (let j = Math.max(0, Math.floor((b.y0 - BOX.y) * S)); j < Math.min(H, Math.ceil((b.y1 - BOX.y) * S)); j++)
      for (let i = Math.max(0, Math.floor((b.x0 - BOX.x) * S)); i < Math.min(W, Math.ceil((b.x1 - BOX.x) * S)); i++)
        fn(j * W + i, BOX.x + (i + 0.5) / S, BOX.y + (j + 0.5) / S);
  };
  for (const part of parts) each(part.pts, 4, (k, x, y) => {
    const d = sdf(x, y, part.pts);
    const a = Math.max(0, Math.min(1, d * S + 0.5));
    if (!a) { if (d > -3.5) ao[k] = Math.min(ao[k], 0.55 + 0.45 * (-d / 3.5)); return; }   // shadow cast onto the layer below
    const t = Math.min(1, Math.max(0, d) / part.bevel);
    const h = part.level + part.bevel * 0.75 * Math.sqrt(1 - (1 - t) * (1 - t));
    height[k] += (h - height[k]) * a;
    for (let c = 0; c < 3; c++) col[k * 3 + c] += (part.color[c] - col[k * 3 + c]) * a;
    gloss[k] += (part.gloss - gloss[k]) * a;
    ao[k] += (1 - ao[k]) * a;
    alpha[k] = Math.max(alpha[k], a);
  });
  for (const l of lights) for (let s = 0; s < l.pts.length - 1; s++) each([l.pts[s], l.pts[s + 1]], l.width * 4, (k, x, y) => {
    const d = segDist(x, y, l.pts[s], l.pts[s + 1]);
    const core = Math.max(0, Math.min(1, (l.width / 2 - d) * S + 0.5));
    const halo = Math.exp(-d * d / (l.width * l.width * 2.2)) * 0.42;
    glow[k] = Math.max(glow[k], l.power * Math.max(core, halo));
  });
  // Curve the whole face plate like a head.
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = BOX.x + i / S, y = BOX.y + j / S;
    const r = ((x - CX) / 118) ** 2 + ((y - 305) / 165) ** 2;
    height[j * W + i] += 85 * Math.sqrt(Math.max(0, 1 - r)) + 12 * Math.exp(-(((x - CX) / 16) ** 2) - (((y - 310) / 38) ** 2));
  }
  const albedo = Buffer.alloc(N * 4), normal = Buffer.alloc(N * 3), surf = Buffer.alloc(N * 3);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    const dx = (height[j * W + Math.min(W - 1, i + 2)] - height[j * W + Math.max(0, i - 2)]) * S / 4;
    const dy = (height[Math.min(H - 1, j + 2) * W + i] - height[Math.max(0, j - 2) * W + i]) * S / 4;
    const len = Math.hypot(dx, dy, 1);
    const grain = 0.93 + 0.1 * hash(Math.floor(i / 9), j) + 0.04 * hash(i, j);
    for (let c = 0; c < 3; c++) albedo[k * 4 + c] = clamp(col[k * 3 + c] * grain);
    albedo[k * 4 + 3] = clamp(alpha[k] * 255);
    normal[k * 3] = clamp((-dx / len) * 127 + 128);
    normal[k * 3 + 1] = clamp((-dy / len) * 127 + 128);
    normal[k * 3 + 2] = clamp((1 / len) * 127 + 128);
    surf[k * 3] = clamp(glow[k] * alpha[k] * 255);
    surf[k * 3 + 1] = clamp(gloss[k] * 255);
    surf[k * 3 + 2] = clamp(ao[k] * 255);
  }
  await sharp(albedo, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(out, 'mask-albedo.webp'));
  await sharp(normal, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 94 }).toFile(path.join(out, 'mask-normal.webp'));
  await sharp(surf, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 94 }).toFile(path.join(out, 'mask-surface.webp'));
}

async function bakePortrait(cutout) {
  const { data, info } = await sharp(cutout).extract({ left: FRAME.x, top: FRAME.y, width: FRAME.w, height: FRAME.h })
    .resize(FRAME.w * 2, FRAME.h * 2, { kernel: 'lanczos3' }).sharpen({ sigma: 0.9 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // Where the shirt is: blue-ish pixels below the chin, softened so no speckle reaches the neck.
  const blue = Buffer.alloc(info.width * info.height);
  for (let k = 0; k < blue.length; k++) {
    const y = FRAME.y + Math.floor(k / info.width) / 2;
    const x = FRAME.x + (k % info.width) / 2;
    // Inside the open collar only clearly blue cloth counts, so the shaded neck keeps its skin tone.
    const neck = sdf(x, y, [[466, 370], [632, 370], [625, 432], [592, 492], [545, 540], [502, 492], [463, 432]]) > 0;
    blue[k] = clamp(255 * Math.min(1, Math.max(0, (data[k * 4 + 2] - data[k * 4] - (neck ? 24 : 1)) / (neck ? 14 : 9))) * Math.min(1, Math.max(0, (y - 410) / 16)));
  }
  const soft = await sharp(blue, { raw: { width: info.width, height: info.height, channels: 1 } }).median(9).blur(1.4).extractChannel(0).raw().toBuffer();
  for (let k = 0; k < info.width * info.height; k++) {
    const p = k * 4;
    let [r, g, b] = [data[p], data[p + 1], data[p + 2]];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const shirt = soft[k] / 255;
    // Lift the shaded face a little; recolour the blue shirt to charcoal.
    const lift = v => 255 * Math.pow(v / 255, 0.86);
    const dark = lum * 0.24;
    data[p] = clamp(lift(r) * (1 - shirt) + dark * shirt);
    data[p + 1] = clamp(lift(g) * (1 - shirt) + dark * shirt);
    data[p + 2] = clamp(lift(b) * (1 - shirt) + dark * 1.12 * shirt);
  }
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(out, 'portrait.webp'));
}

(async () => {
  await bakeMask();
  if (process.argv[2]) await bakePortrait(process.argv[2]);
  console.log('baked', JSON.stringify({ FRAME, BOX }));
})();
