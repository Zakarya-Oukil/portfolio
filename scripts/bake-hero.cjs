/**
 * Bakes the layers of the 3D portrait from the owner's photo. At rest they add up to the photo itself:
 *   body.webp      shirt and neck, with the neck continued behind the jaw so that the head can turn over it.
 *                  The shirt is dyed black here; set BLACK_SHIRT to false for the light blue one in the photo
 *   head.webp      hair, face and ears, with the skin restored where the glasses frame was
 *   glasses.webp   the frame alone, which floats in front of the face
 * Usage: node scripts/bake-hero.cjs
 * Coordinates are pixels of the 1080x720 source photo, the same ones the masks are modelled in.
 */
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const matte = require('./lib/matte.cjs');
const root = path.join(__dirname, '..'), out = path.join(root, 'src', 'site', 'hero', 'art');
const PHOTO = path.join(root, 'design-assets/source/portrait-original.jpeg'), CUTOUT = path.join(root, 'design-assets/source/portrait-cutout.png'), GRADED = path.join(root, 'public/img/portrait-color.webp');
const X0 = 228, Y0 = 96, w = 600, h = 624, N = w * h, crop = { left: X0, top: Y0, width: w, height: h };
/** Where each layer sits in the photo, and how many pixels it gets per photo pixel. Keep in step with LAYERS in src/site/hero/layers.ts. */
const LAYERS = { body: [228, 330, 600, 390, 2], head: [424, 108, 252, 336, 3], glasses: [440, 238, 212, 64, 4] };

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const map = fn => { const o = new Float32Array(N); for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) o[k] = fn(k, x + X0, y + Y0); return o; };

/** Three box blurs: close to a Gaussian. Edges repeat. */
function blur(src, radius) {
  let a = Float32Array.from(src), b = new Float32Array(N);
  const r = Math.max(1, Math.round(radius)), size = 2 * r + 1;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) { let sum = 0; const row = y * w; for (let i = -r; i <= r; i++) sum += a[row + clamp(i, 0, w - 1)]; for (let x = 0; x < w; x++) { b[row + x] = sum / size; sum += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let sum = 0; for (let i = -r; i <= r; i++) sum += b[clamp(i, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = sum / size; sum += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}
/** Distance to the nearest pixel where `solid` equals `want`. */
function distance(solid, want) {
  const d = new Float32Array(N).fill(1e4), go = (k, o, c) => { if (d[o] + c < d[k]) d[k] = d[o] + c; }, D = Math.SQRT2;
  for (let k = 0; k < N; k++) if (solid[k] === want) d[k] = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (x) go(k, k - 1, 1); if (y) go(k, k - w, 1); if (x && y) go(k, k - w - 1, D); if (y && x < w - 1) go(k, k - w + 1, D); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const k = y * w + x; if (x < w - 1) go(k, k + 1, 1); if (y < h - 1) go(k, k + w, 1); if (x < w - 1 && y < h - 1) go(k, k + w + 1, D); if (y < h - 1 && x) go(k, k + w - 1, D); }
  return d;
}
/** Draws SVG shapes in photo coordinates and returns their coverage. */
const drawn = async (shapes, soft = 0) => {
  let image = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${X0} ${Y0} ${w} ${h}"><rect x="0" y="0" width="2000" height="2000" fill="#000"/>${shapes}</svg>`)).flatten().extractChannel(0);
  if (soft) image = image.blur(soft);
  return Float32Array.from(await image.raw().toBuffer(), v => v / 255);
};
/** A smooth line through points. */
const curve = pts => pts.map((p, i) => {
  if (!i) return `M${p}`;
  const a = pts[Math.max(0, i - 2)], b = pts[i - 1], d = pts[Math.min(pts.length - 1, i + 1)];
  return `C${b[0] + (p[0] - a[0]) / 6},${b[1] + (p[1] - a[1]) / 6} ${p[0] - (d[0] - b[0]) / 6},${p[1] - (d[1] - b[1]) / 6} ${p[0]},${p[1]}`;
}).join('');

/** Fills the `hole` smoothly from what surrounds it. */
function heal(channels, hole, passes = 1500) {
  const list = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (hole[y * w + x]) list.push(y * w + x);
  channels.forEach(c => { for (let p = 0; p < passes; p++) for (const k of list) c[k] += 1.86 * ((c[k - 1] + c[k + 1] + c[k - w] + c[k + w]) / 4 - c[k]); });
}

/** Carries colour outwards from the pixels that are `sure`, so that no wall or ground is left in an edge. */
function carry(channels, sure, passes) {
  let done = Uint8Array.from(sure);
  for (let p = 0; p < passes; p++) {
    const next = done.slice();
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const k = y * w + x; if (done[k]) continue;
      let n = 0, a = 0, b = 0, c = 0;
      for (const q of [k - 1, k + 1, k - w, k + w, k - w - 1, k - w + 1, k + w - 1, k + w + 1]) if (done[q]) { n++; a += channels[0][q]; b += channels[1][q]; c += channels[2][q]; }
      if (n) { channels[0][k] = a / n; channels[1][k] = b / n; channels[2][k] = c / n; next[k] = 1; }
    }
    done = next;
  }
}

/** The colours of the picture on the original site, as a smooth function of the photo's own. */
async function grade(photo, alpha) {
  const target = await sharp(GRADED).resize(576, 720, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer(), M = 10;
  const terms = (r, g, b) => [r, g, b, r * r, g * g, b * b, r * g, g * b, r * b, 1];
  const A = Array.from({ length: M }, () => new Float64Array(M)), T = [0, 1, 2].map(() => new Float64Array(M));
  for (let k = 0; k < N; k += 1) {
    const x = k % w + X0 - 252, y = Math.floor(k / w) + Y0;
    if (alpha[k] < .99 || x < 1 || x > 574) continue;
    const f = terms(photo[k * 3] / 255, photo[k * 3 + 1] / 255, photo[k * 3 + 2] / 255);
    for (let i = 0; i < M; i++) { for (let j = 0; j < M; j++) A[i][j] += f[i] * f[j]; for (let c = 0; c < 3; c++) T[c][i] += f[i] * target[(y * 576 + x) * 3 + c] / 255; }
  }
  const solve = t => { const m = A.map((r, i) => [...r, t[i]]); for (let i = 0; i < M; i++) { let p = i; for (let j = i + 1; j < M; j++) if (Math.abs(m[j][i]) > Math.abs(m[p][i])) p = j; [m[i], m[p]] = [m[p], m[i]]; for (let j = 0; j < M; j++) if (j !== i) { const f = m[j][i] / m[i][i]; for (let q = i; q <= M; q++) m[j][q] -= f * m[i][q]; } } return m.map((r, i) => r[M] / r[i]); };
  const fit = T.map(solve);
  return (r, g, b) => { const f = terms(r, g, b); return fit.map(s => clamp(s.reduce((sum, v, i) => sum + v * f[i], 0))); };
}

const BLACK_SHIRT = true;
// Where the collar opens on the neck, down to the point of the V and up again.
const NECKLINE = [[466, 414], [465.6, 427], [469, 444], [476, 462], [486, 478], [496, 493], [507, 506.5], [518, 518], [530, 529], [544, 542.6]];
const NECKLINE_RIGHT = [[544, 542.6], [558, 532.5], [574, 520.5], [586, 510.5], [598, 497.5], [609, 481.5], [617.6, 464], [621.6, 450], [622.8, 438], [620.4, 427], [619.6, 415]];
// Outlines traced from the photo. The shirt has a clean edge, so a drawn line beats any guess.
const SHIRT = [[468, 414], [464.2, 425], [458, 435], [454.2, 440.5], [449, 441.8], [440.5, 443.2], [428, 447.5], [415.5, 452.5], [403, 457.7], [390.5, 463.7], [378, 470], [368, 475.4], [358, 480.6], [348, 485.6], [338, 490.4], [328, 495.2], [315.5, 501], [305.5, 505.7], [300, 508.6], [295.5, 510.2], [291.7, 512], [288.7, 516.4], [284.2, 527.5], [279.2, 540], [274.2, 552.8], [269.2, 567.2], [264.4, 582.5], [260.4, 597.5], [256.4, 612.5], [253.2, 627.5], [250.4, 642.5], [248, 656], [245.7, 670], [244.1, 682.5], [243, 695], [242, 707], [235.5, 711.4], [228, 718.6]];
const SHIRT_RIGHT = [[620, 424.6], [623, 428.7], [626.7, 435], [629.2, 442.5], [631.7, 452.5], [633.7, 459], [639.2, 460.9], [648, 464.7], [656.7, 469.6], [668, 474.2], [680.5, 480.2], [693, 488], [705.5, 495.4], [718, 502.4], [730.5, 509.2], [743, 516.3], [755.5, 523.8], [768, 532], [778, 537.6], [781.6, 540.2], [784.2, 546], [789.2, 559], [794.2, 575], [798, 592.5], [801, 607.5], [804.2, 622.5], [807.3, 640], [810.5, 657.5], [813.7, 675], [816.7, 692.5], [819.2, 707.5], [821, 722]];

(async () => {
  const photo = await sharp(PHOTO).extract(crop).removeAlpha().raw().toBuffer();
  const cut = await sharp(CUTOUT).extract(crop).ensureAlpha().extractChannel(3).raw().toBuffer();
  const solid = Uint8Array.from(cut, v => (v > 127 ? 1 : 0)), away = distance(solid, 1), deep = distance(solid, 0);

  // 1. The edge. The rough cut-out says where to look; the photo itself decides, strand by strand.
  const beside = await drawn('<path fill="#fff" d="M664,234L653.4,238L651,247L648,254.6L644.8,260.4L645.6,267L645.8,274L643.4,281L641.6,289L650,290.6L664,292L670,248Z"/>');      // wall seen past the temple of the glasses
  const cloth = await drawn(`<path fill="#fff" d="${curve(SHIRT)}L228,760L830,760L${curve([...SHIRT_RIGHT].reverse()).slice(1)}Z"/>`, .5);
  const neck = await drawn('<path fill="#fff" d="M467.6,380L467.5,392L466.8,413L466.4,424L480,470L608,470L620,424L620.8,400L622.4,380Z"/>', .5);
  const known = new Int8Array(N);
  for (let k = 0; k < N; k++) {
    const x = k % w + X0, y = Math.floor(k / w) + Y0, hair = y < 272;
    const inner = hair ? (x > 625 ? 9 : 15) : 3.2, outer = hair ? (x > 625 ? 7 : 10) : 3.2;
    known[k] = beside[k] > .5 ? 0 : y > 426 ? (solid[k] ? 1 : 0) : solid[k] ? (deep[k] > inner ? 1 : -1) : away[k] > outer ? 0 : -1;
  }
  const person = matte(photo, w, h, known);
  // Behind the right temple the wall is as dark as the hair, so the matte is too careful there.
  const alpha = map((k, x, y) => {
    const a = clamp((person.alpha[k] - .05) / .92), side = smooth(630, 640, x) * smooth(160, 176, y) * (1 - smooth(258, 268, y));
    // From the neck down the drawn outlines take over.
    return mix(mix(a, smooth(.12, .62, a), side), Math.max(cloth[k], neck[k]), smooth(392, 402, y));
  });

  // 2. Colour: the compression noise goes, then the picture takes on the look it has on the original site.
  const tone = await grade(photo, person.alpha), raw = person.F, inward = distance(Uint8Array.from(alpha, v => (v > .5 ? 1 : 0)), 0);
  carry(raw, map((k, x, y) => (y < 420 || inward[k] > 3 ? 1 : 0)), 9);
  const luma = map(k => .299 * raw[0][k] + .587 * raw[1][k] + .114 * raw[2][k]);
  const calm = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x; let sum = 0, total = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = clamp(y + j, 0, h - 1) * w + clamp(x + i, 0, w - 1), d = (luma[q] - luma[k]) * 255, v = Math.exp(-(i * i + j * j) / 2.6 - d * d / 46); sum += luma[q] * v; total += v; }
    calm[k] = sum / total;
  }
  const flat = raw.map(c => { const hue = blur(c.map((v, i) => v - luma[i]), 1); return hue.map((v, i) => clamp(v + calm[i])); });
  const photoLike = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  for (let k = 0; k < N; k++) { const c = tone(flat[0][k], flat[1][k], flat[2][k]); for (let i = 0; i < 3; i++) photoLike[i][k] = c[i]; }

  if (BLACK_SHIRT) {
    // Dyed, not painted over: black cloth sends back about a twelfth of the light blue cloth does, so every fold, seam and
    // button keeps the light it had. Creases get a little more bite, because dark cotton shows them less.
    const neckline = `${curve(NECKLINE)}${curve(NECKLINE_RIGHT).replace('M', 'L')}L619.6,396L466,396Z`;
    const open = await drawn(`<path fill="#fff" stroke="#000" stroke-width="1.6" d="${neckline}"/>`, .6), rim = await drawn(`<path fill="none" stroke="#fff" stroke-width="8" d="${neckline}"/>`, .8);
    // Right at the collar the colour decides: cloth is bluer than it is red, skin never is. Smoothed, so the edge stays a clean line.
    const dyed = blur(map((k, x, y) => rim[k] * smooth(.006, .04, photoLike[2][k] - photoLike[0][k])), 1);
    const light = map(k => .299 * photoLike[0][k] + .587 * photoLike[1][k] + .114 * photoLike[2][k]), broad = blur(light, 24);
    const linear = v => (v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)), screen = v => (v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055);
    for (let k = 0; k < N; k++) {
      const y = Math.floor(k / w) + Y0, shirt = Math.max(1 - open[k], smooth(.3, .7, dyed[k])) * smooth(411, 418, y); if (shirt < .004) continue;
      const v = screen(linear(light[k]) * .083 * Math.pow(clamp(light[k] / Math.max(.05, broad[k]), .5, 1.7), 1.1) + .0022);
      [.97, .985, 1.07].forEach((tint, i) => { photoLike[i][k] = mix(photoLike[i][k], clamp(v * tint), shirt); });
    }
  }

  // 3. The glasses, lifted off along the traced frame; the skin behind it is healed from both sides.
  const bar = [[467.5, 259], [480, 254.6], [490, 252.4], [500, 251.3], [510, 251.2], [520, 251.7], [530, 253], [539, 254.8], [546, 256.2], [554, 256], [561, 254.4], [568, 252], [576, 250.4], [585, 249.9], [595, 250.1], [606, 251], [616, 253], [627.5, 256.2]];
  const left = [[469.8, 258], [470.4, 268], [471.6, 280], [473.6, 287], [478, 291], [485, 293.2], [494, 294.4], [504, 295], [514, 294.7], [522, 293.6], [528.4, 292], [532.4, 289], [535.4, 284], [538.4, 277], [541.4, 268.6], [543.6, 261], [545, 256.6]];
  const right = [[556.6, 256.6], [558.4, 263], [560.8, 270.6], [563.4, 277.6], [566.6, 284.6], [570, 290], [575, 292.4], [584, 293.6], [594, 293.6], [604, 292.4], [614, 290.8], [621.4, 289.2], [625.4, 286.4], [626.8, 281], [627, 271], [627, 262], [627.2, 256.8]];
  const strokes = (a, b, c) => `<g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="${a}" d="${curve(bar)}"/><path stroke-width="${b}" d="${curve(left)}"/><path stroke-width="${b}" d="${curve(right.slice(0, 13))}"/><path stroke-width="${c}" d="${curve(right.slice(11))}"/></g>`;
  const rim = await drawn(strokes(4.3, 3, 4.4), .55), wide = await drawn(strokes(6.8, 7.2, 7));
  const face = photoLike.map(c => Float32Array.from(c));
  heal(face, Uint8Array.from(wide, v => (v > .3 ? 1 : 0)), 260);

  // 4. The jaw line: above it is head, below it is neck. The neck goes on upwards, into the shadow of the chin.
  const jaw = [[400, 356], [462, 357], [467, 372], [471, 383], [478, 393.5], [486, 403.5], [496, 411.5], [506, 418.5], [515, 424], [525, 428.4], [537, 431.4], [550, 431.8], [563, 429.6], [575, 425.2], [587, 418.8], [597, 411.8], [605, 405], [613, 396.6], [619, 387.4], [622, 379.6], [627, 371], [631, 363.6], [634, 356.5], [700, 356]];
  const above = await drawn(`<path fill="#fff" d="${curve(jaw)}L700,0L400,0Z"/>`, 1.5), certain = await drawn(`<path fill="#fff" d="${curve(jaw)}L700,0L400,0Z"/>`);
  const column = await drawn('<path fill="#fff" d="M467.4,404C466,380 465,360 466,326L623,326C624,360 622.6,380 620.8,404Z"/>', .8);
  const under = Uint8Array.from(certain, v => (v > .5 ? 1 : 0)), depthIn = distance(under, 0), below = distance(under, 1);
  const throat = photoLike.map(c => Float32Array.from(c)), fill = photoLike.map(c => Float32Array.from(c)), hidden = map((k, x, y) => (y < 440 && below[k] < 6 ? 1 : 0));
  for (let y = h - 2; y >= 0; y--) for (let x = 0; x < w; x++) { const k = y * w + x; if (hidden[k]) fill.forEach(c => { c[k] = c[k + w]; }); }
  const even = fill.map(c => blur(c, 3));
  for (let k = 0; k < N; k++) {
    const t = smooth(.9, .99, above[k]), s = mix(.8, .42, smooth(0, 44, depthIn[k]));
    if (t > 0 && hidden[k]) throat.forEach((c, i) => { c[k] = mix(c[k], even[i][k] * s * (i ? .96 : 1), t); });
  }

  const bodyAlpha = map((k, x, y) => mix(column[k] * smooth(330, 344, y), alpha[k], smooth(388, 400, y)));
  const headAlpha = map((k, x, y) => alpha[k] * above[k]);

  // 5. Bigger. Fine contrast is put back after enlarging, and a trace of grain hides that there are no more pixels to find.
  const save = async (name, color, coverage, { crisp = 1.15, clarity = .16, grain = .012 }) => {
    const [x, y, cw, ch, s] = LAYERS[name], W = cw * s, H = ch * s, box = { left: x - X0, top: y - Y0, width: cw, height: ch };
    const big = async (c, kernel) => {
      const data = Uint16Array.from(c, v => Math.round(clamp(v) * 65535));
      const { data: o, info } = await sharp(data, { raw: { width: w, height: h, channels: 1 } }).extract(box).resize(W, H, { kernel }).toColourspace('grey16').raw({ depth: 'ushort' }).toBuffer({ resolveWithObject: true });
      const u = new Uint16Array(o.buffer, o.byteOffset, W * H * info.channels), f = new Float32Array(W * H); for (let i = 0; i < f.length; i++) f[i] = u[i * info.channels] / 65535; return f;
    };
    const rgb = [], light = new Float32Array(W * H);
    for (const c of color) rgb.push(await big(c, 'lanczos3'));
    const a = await big(coverage, 'cubic');
    for (let i = 0; i < light.length; i++) light[i] = .299 * rgb[0][i] + .587 * rgb[1][i] + .114 * rgb[2][i];
    const soft = async sigma => { const o = await sharp(Uint16Array.from(light, v => Math.round(clamp(v) * 65535)), { raw: { width: W, height: H, channels: 1 } }).blur(sigma).toColourspace('grey16').raw({ depth: 'ushort' }).toBuffer({ resolveWithObject: true }); const u = new Uint16Array(o.data.buffer, o.data.byteOffset, W * H * o.info.channels); return Float32Array.from({ length: W * H }, (_, i) => u[i * o.info.channels] / 65535); };
    const near = await soft(.75 * s), far = await soft(2.6 * s), pixels = Buffer.alloc(W * H * 4);
    let seed = 7; const roll = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < W * H; i++) {
      const edge = (light[i] - near[i]) * crisp, body = (near[i] - far[i]) * clarity, limit = .09;
      const add = clamp(edge, -limit, limit) + clamp(body, -limit, limit) + (roll() + roll() - 1) * grain * (.35 + light[i]);
      const k = light[i] > .004 ? (light[i] + add) / light[i] : 1;
      for (let c = 0; c < 3; c++) pixels[i * 4 + c] = Math.round(clamp(rgb[c][i] * mix(1, k, .85) + add * .15) * 255);
      pixels[i * 4 + 3] = Math.round(clamp((a[i] - .5) * 1.22 + .5) * 255);
    }
    const file = path.join(out, `${name}.webp`);
    await sharp(pixels, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: name === 'body' ? 86 : 90, alphaQuality: 92, smartSubsample: true, effort: 6 }).toFile(file);
    console.log(name, `${W}x${H}`, `${Math.round(fs.statSync(file).size / 1024)} kB`);
  };
  fs.mkdirSync(out, { recursive: true });
  await save('body', throat, bodyAlpha, { clarity: .22 });
  await save('head', face, headAlpha, {});
  await save('glasses', photoLike, rim, { crisp: .9 });
})().catch(error => { console.error(error); process.exit(1); });
