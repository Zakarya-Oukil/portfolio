/** Tracer: a half-face respirator that leaves the eyes free, with gill vents, six-sided filters and data running along its circuit traces. */
import * as THREE from 'three';
import { Mask, P, CX, at, carbon, disc, glass, light, live, metal, mirror, pair, plate, ring, rubber as sealRubber, satin, screws, strip, surface, sym, turned } from '../../hero/kit';

/** Circuit traces for the right half; each ends in a solder pad. */
const ICE: P[][] = [
  [[656, 318], [634, 324], [622, 318], [594, 322]],
  [[652, 338], [636, 342], [626, 336], [606, 338], [592, 348]],
  [[628, 412], [616, 416], [600, 416], [590, 426]]
];
const MINT: P[][] = [
  [[588, 334], [582, 346], [586, 362], [582, 384], [590, 398], [604, 404]],
  [[650, 352], [644, 364], [645, 380], [636, 396]]
];

export default function build(): Mask {
  const s = surface([[266, 96, 132], [296, 111, 147], [330, 111, 154], [364, 103, 154], [396, 87, 144], [424, 64, 128], [446, 44, 108]], 2.1);
  const gloss = carbon({ smudge: .5 }), matte = satin(0x0e1014), steel = metal(0xaab1bc, .28), rubber = sealRubber();
  const pit = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
  const ice = light(0x128cff, 4.2), mint = light(0x14e08a, 3), dark = glass(0x010101);
  const g = new THREE.Group();
  const add = (o: P[], material: THREE.Material, lift: number, bevel = 4, thick = 8) => g.add(plate(s, o, material, lift, thick, bevel));

  // Soft seal, then the gloss body, cut low so the glasses sit clear of it.
  add(sym([[549, 278], [566, 284], [582, 304], [614, 311], [660, 298], [660, 344], [648, 386], [620, 420], [584, 442], [549, 448]]), rubber, 0, 4, 22);
  add(sym([[549, 284], [563, 289], [579, 309], [614, 316], [655, 305], [655, 343], [643, 382], [616, 415], [582, 436], [549, 442]]), gloss, 7, 7, 12);

  // Centre keel: a raised spine with stacked gills either side of it.
  add(sym([[549, 292], [560, 298], [570, 320], [574, 352], [568, 404], [560, 424], [549, 427]]), matte, 17, 5, 14);
  [336, 352, 368, 384, 400].forEach((y, i) => {
    pair([[553, y + 5], [568 - i * .8, y - 3], [567 - i * .8, y + 4], [553, y + 12]]).forEach(o => add(o, pit, 18.5, .5, 2));
    pair([[555, y + 11], [566 - i * .8, y + 4]]).forEach(o => g.add(strip(s, o, ice, 1.1, 18)));
  });
  add(sym([[549, 298], [556, 303], [560, 320], [549, 328]]), steel, 21, 3, 6);

  // Filters: machined canisters angled away from the mouth, with a ribbed grip and a mesh face.
  [-1, 1].forEach(side => {
    const x = CX + side * 66, y = 372, can = new THREE.Group();
    can.position.copy(at(x, y, s.z(x, y) + 7));
    can.rotation.y = side * .42;
    const move = (m: THREE.Mesh) => { m.position.sub(at(CX, 405, 0)); can.add(m); };
    move(turned(CX, 405, 0, [[25, -2], [26, 0], [26, 4], [23.5, 5.4], [23.5, 14], [22, 15.5]], matte, 56));
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, rib = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.7, 8), matte); rib.position.set(23.9 * Math.cos(a), 23.9 * Math.sin(a), 9.6); rib.rotation.z = a; can.add(rib); }
    move(turned(CX, 405, 0, [[22, 15.5], [21, 18.4], [18.4, 19], [17.4, 17], [17.2, 13]], steel, 6));
    move(turned(CX, 405, 0, [[17.4, 13], [0, 12.6]], dark, 6));
    move(ring(CX, 405, 15.4, 14.2, .8, mint, 6));
    // The mesh: small holes in a steel face.
    for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) if (Math.abs(q + r) <= 2) move(ring(CX + (q + r / 2) * 4.7, 405 + r * 4.05, 14.4, 1.9, .55, steel, 8));
    g.add(can);

    // Straps: buckled at the edge and looped behind the ear.
    [[312, 296], [372, 346]].forEach(([from, to]) => {
      const edge = CX + side * (from > 340 ? 99 : 108);
      const path = new THREE.CatmullRomCurve3([at(edge, from, 62), at(edge + side * 9, (from + to) / 2, 34), at(CX + side * 116, to, -8)]);
      const strap = new THREE.Mesh(new THREE.TubeGeometry(path, 24, 3.6, 10), rubber);
      g.add(strap, disc(edge, from, 65, 5.6, 5, steel, 6), disc(edge, from, 68, 2, 2, dark, 6));
    });
  });

  const spark = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 11, 14) });
  // Traces with their pads, and a bead of data running along each.
  const runs: { path: P[]; length: number; bead: THREE.Mesh; offset: number }[] = [];
  const lay = (paths: P[][], material: THREE.Material) => paths.forEach((right, n) => pair(right).forEach((o, k) => {
    const way = k ? [...o].reverse() : o, end = way[way.length - 1];
    g.add(strip(s, way, material, .75, 7.2), ring(end[0], end[1], s.z(end[0], end[1]) + 7.6, 2.4, .8, steel, 20), disc(end[0], end[1], s.z(end[0], end[1]) + 7.4, 1.7, 1.6, material, 16));
    const bead = live(new THREE.Mesh(new THREE.SphereGeometry(1.35, 12, 8), spark));
    g.add(bead);
    runs.push({ path: way, length: way.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - way[i][0], p[1] - way[i][1]), 0), bead, offset: n * .31 + k * .13 });
  }));
  lay(ICE, ice); lay(MINT, mint);
  g.add(strip(s, [...mirror([[579, 309], [614, 316], [650, 306]]), [549, 286], [579, 309], [614, 316], [650, 306]], ice, .8, 7.6));
  g.add(...screws(s, [...pair([[560, 312], [568, 414], [646, 330], [634, 402], [600, 430]]).flat()], steel, dark, 2.1, 9));

  const settle = (t: number) => runs.forEach(({ path, length, bead, offset }) => {
    let left = ((t * .38 + offset) % 1) * length;
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (left <= d || i === path.length - 1) { const u = Math.min(1, left / d), x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u; bead.position.copy(at(x, y, s.z(x, y) + 9)); return; }
      left -= d;
    }
  });
  settle(0);
  // Modelled roomy, then fitted: from the bridge of the nose to the chin, no wider than the cheekbones.
  g.scale.setScalar(.85); g.position.y = 13;

  return {
    group: g,
    marks: c => {
      // Drawn on the mask as modelled, so it follows the same fitting as the parts.
      c.translate(CX, 405); c.scale(.85, .85); c.translate(-CX, -405 - 13 / .85);
      const line = (width: number, paths: P[][]) => { c.strokeStyle = '#00f'; c.lineWidth = width; paths.forEach(p => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }); };
      const both = (...paths: P[][]) => paths.flatMap(p => [p, mirror(p)]);
      line(1.2, both([[574, 312], [580, 350], [574, 402], [562, 436]], [[655, 326], [626, 330]], [[640, 396], [612, 400]]));
      c.fillStyle = '#f00'; c.textBaseline = 'middle'; c.font = '700 6.4px "JetBrains Mono Variable", monospace';
      c.save(); c.translate(470, 400); c.rotate(.75); c.fillText('TR-04', -10, 0); c.restore();
      c.font = '600 4.2px "JetBrains Mono Variable", monospace';
      c.save(); c.translate(612, 414); c.rotate(-.62); c.fillText('FILTER 1337', -13, 0); c.restore();
    },
    update: t => {
      settle(t);
      // The gills and filters brighten slowly, like breathing.
      ice.emissiveIntensity = 4.2 + Math.sin(t * 1.5) * 1.2;
      mint.emissiveIntensity = 3 + Math.sin(t * 1.5 + 1) * .8;
    }
  };
}
