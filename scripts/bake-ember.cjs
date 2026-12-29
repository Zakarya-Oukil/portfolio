/** Cuts the owner's ember mask artwork out of its grey backdrop: node scripts/bake-ember.cjs */
const sharp = require('sharp');
const SRC = 'design-assets/source/ember-mask.webp', OUT = 'src/site/hero/art/ember.webp';
(async () => {
  const { data, info: { width: w, height: h } } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const lum = i => (data[i * 3] + data[i * 3 + 1] + data[i * 3 + 2]) / 3;
  // The mask is the only near-black thing in the picture; its silhouette is the convex hull of that.
  const pts = [];
  for (let y = 0; y < h; y++) {
    let a = -1, b = -1;
    for (let x = 4; x < w - 4; x++) if (lum(y * w + x) < 62) { if (a < 0) a = x; b = x; }
    if (b - a > 40) pts.push([a, y], [b, y]);
  }
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const chain = list => list.reduce((c, p) => { while (c.length > 1 && cross(c[c.length - 2], c[c.length - 1], p) <= 0) c.pop(); c.push(p); return c; }, []);
  const hull = [...chain(pts).slice(0, -1), ...chain([...pts].reverse()).slice(0, -1)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><polygon fill="#fff" points="${hull.map(p => p.join()).join(' ')}"/></svg>`;
  const alpha = await sharp(Buffer.from(svg)).ensureAlpha().extractChannel(0).raw().toBuffer();
  await sharp(data, { raw: { width: w, height: h, channels: 3 } }).joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } }).webp({ quality: 90 }).toFile(OUT);
  const rows = [];
  for (let y = 0; y < h; y += 1) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (alpha[y * w + x] > 127) { if (a < 0) a = x; b = x; } if (a >= 0) rows.push([y, a, b]); }
  const pick = [0, .01, .03, .07, .13, .22, .35, .5, .63, .75, .85, .92, .97, 1].map(t => rows[Math.round(t * (rows.length - 1))]);
  console.log(JSON.stringify({ w, h, top: rows[0][0], bottom: rows[rows.length - 1][0], pick }));
})();
