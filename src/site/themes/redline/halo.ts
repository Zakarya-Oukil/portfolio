/** Halo: a full lacquered helmet with one hexagonal eye of light, a keel and folded horns, and side rigs. */
import * as THREE from 'three';
import { Mask, P, CX, at, blade, disc, dome, folded, glass, group, hub, inset, lacquer, light, live, metal, mirror, pair, plate, ring, rubber, satin, screws, shell, strip, surface, sym } from '../../hero/kit';

export default function build(): Mask {
  const s = surface([[112, 18, 20], [128, 70, 72], [160, 100, 104], [215, 115, 132], [280, 117, 142], [345, 104, 140], [400, 76, 128], [432, 52, 114], [452, 30, 92]], 2.25);
  const gloss = lacquer(0x040406), matte = satin(0x16181d), gun = metal(0x7d838f, .32), accent = lacquer(0x8a0610, { wear: .8 }), lens = glass(0x100102), dark = glass(0x010101), seal = rubber();
  const lit = light(0xff1c0c, 5.5), core = light(0xff6a50, 6), white = light(0xfff2ee, 14);
  const g = group(shell(s, gloss));
  const add = (o: P[], material: THREE.Material, lift: number, bevel = 6, thick = 8) => g.add(plate(s, o, material, lift, thick, bevel));

  // Brow, cheeks and jaw.
  pair([[556, 150], [602, 160], [646, 196], [662, 240], [634, 234], [610, 206], [566, 188]]).forEach(o => add(o, matte, 6));
  pair([[634, 262], [664, 270], [662, 338], [640, 380], [626, 352], [640, 306]]).forEach(o => add(o, matte, 7));
  pair([[646, 278], [658, 284], [656, 330], [642, 358], [636, 348], [648, 310]]).forEach(o => add(o, gun, 11, 4, 6));
  add(sym([[549, 384], [586, 378], [618, 360], [614, 398], [584, 430], [549, 443]]), matte, 9, 8, 12);
  add(sym([[549, 397], [574, 395], [566, 424], [549, 431]]), dark, 13, 3, 5);
  for (let i = -3; i <= 3; i++) g.add(plate(s, [[CX + i * 6.2 - 1.5, 399], [CX + i * 6.2 + 1.5, 399], [CX + i * 5.4 + 1.3, 425 - Math.abs(i)], [CX + i * 5.4 - 1.3, 425 - Math.abs(i)]], gun, 15.5, 4, 1.4));
  pair([[579, 396], [600, 385], [586, 418], [575, 422]]).forEach(o => add(o, accent, 14, 3, 5));
  pair([[612, 196], [624, 204], [604, 236], [596, 232]]).forEach(o => add(o, accent, 12, 3, 5));
  add(sym([[549, 130], [560, 134], [556, 178], [549, 188]]), accent, 9, 4, 6);
  pair([[570, 368], [604, 351]]).forEach(o => g.add(strip(s, o, lit, 1.3, 5)));
  g.add(...screws(s, [...pair([[572, 162], [634, 210], [651, 272], [640, 370], [604, 372], [566, 436]]).flat()], gun, dark, 2.4, 9));

  // The eye: a six-sided aperture, dark glass, and a hexagonal track of individual lamps under it.
  const cy = 290, front = s.z(CX, cy);
  /** A point on a pointed hexagon of the given size; `u` runs once round it from 0 to 1. */
  const hexPoint = (u: number, r: number): P => {
    const k = ((u % 1) + 1) % 1 * 6, i = Math.floor(k), f = k - i, corner = (n: number) => [CX + r * Math.cos(Math.PI / 2 + n * Math.PI / 3), cy + r * Math.sin(Math.PI / 2 + n * Math.PI / 3)];
    const [ax, ay] = corner(i), [bx, by] = corner(i + 1);
    return [ax + (bx - ax) * f, ay + (by - ay) * f];
  };
  const hexRing = (r: number, tube: number, z: number, material: THREE.Material) => { const mesh = ring(CX, cy, z, r, tube, material, 6); mesh.rotation.z = Math.PI / 2; return mesh; };
  g.add(hexRing(72, 9, front + 1, matte), hexRing(66, 4.2, front + 8, gun), hexRing(60, 2.6, front + 10, seal), dome(CX, cy, front + 2, 57, 57, 20, lens, 6), hexRing(33, 1.1, front + 20, gun), hexRing(15, .9, front + 24, gun));
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(2.3, 14, 10), core, 36), spot = new THREE.Object3D();
  const setLamp = (i: number, size: number) => { const [x, y] = hexPoint(i / 36, 50); spot.position.copy(at(x, y, front + 16)); spot.scale.setScalar(size); spot.updateMatrix(); lamps.setMatrixAt(i, spot.matrix); };
  for (let i = 0; i < 36; i++) setLamp(i, 1);
  lamps.frustumCulled = false;
  g.add(lamps);
  const scan = live(disc(CX, cy, front + 24, 3.4, 3, white, 6));
  g.add(scan, disc(CX, 166, s.z(CX, 166) + 6, 11, 8, gun, 4), disc(CX, 166, s.z(CX, 166) + 10, 5, 5, lit, 4));

  // Horns and wings: folded steel in layers, each with its own spine.
  add(sym([[549, 66], [561, 96], [565, 140], [549, 154]]), matte, 16, 7, 16);
  add(sym([[549, 80], [555, 98], [556, 118], [549, 125]]), gun, 20, 4, 6);
  const layered = (spine: (y: number) => number, base: number, lean: number, outline: P[], glow: P[]) => {
    const fold = folded(spine, base, lean, .58);
    pair(outline).forEach(o => g.add(plate(fold, o, matte, 0, 14, 5)));
    pair(inset(outline, 5)).forEach(o => g.add(plate(fold, o, gun, 4, 6, 3)));
    pair(inset(outline, 8.5)).forEach(o => g.add(plate(fold, o, gloss, 7, 6, 3)));
    pair(glow).forEach(o => g.add(strip(fold, o, lit, .9, 2.4)));
  };
  layered(y => 70 + (186 - y) * .4, 128, .34, [[596, 172], [640, 136], [662, 92], [669, 54], [684, 104], [680, 156], [644, 206], [612, 200]], [[683, 108], [679, 154], [646, 202]]);
  layered(y => 100 + (254 - y) * .97, 62, .2, [[644, 238], [700, 212], [734, 176], [756, 140], [742, 222], [704, 262], [654, 276]], [[741, 220], [703, 259], [657, 272]]);
  layered(y => 101 + (y - 354) * 2.05, 40, -.1, [[648, 338], [694, 344], [724, 370], [744, 404], [694, 388], [650, 378]], [[741, 402], [695, 385], [654, 375]]);

  [-1, 1].forEach(side => {
    g.add(strip(s, [[CX + side * 84, 214], [CX + side * 98, 236]], lit, 1.2, 9.6));
    // Side rigs: a hub, an antenna and a cable looping under the jaw.
    const x = CX + side * 114;
    g.add(hub(x, 316, 68, 25, { body: matte, rim: gun, dark, lamp: lit }));
    const cable = new THREE.CatmullRomCurve3([at(x, 336, 60), at(x + side * 14, 378, 66), at(CX + side * 82, 408, 104), at(CX + side * 46, 420, 114)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(cable, 60, 3.4, 12), seal));
    g.add(blade([[x + side * 15, 300], [x + side * 23, 300], [x + side * 21, 232], [x + side * 17, 232]], gun, 46, 5), disc(x + side * 19, 229, 46, 3.2, 7, lit, 14));
  });

  return {
    group: g,
    marks: c => {
      const line = (width: number, paths: P[][]) => { c.strokeStyle = '#00f'; c.lineWidth = width; paths.forEach(p => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }); };
      const both = (...paths: P[][]) => paths.flatMap(p => [p, mirror(p)]);
      line(1.1, both([[568, 194], [590, 206], [598, 226]], [[628, 246], [650, 254], [664, 252]], [[622, 384], [604, 416], [574, 434]], [[626, 356], [618, 342], [628, 318]]));
      c.fillStyle = '#f00'; c.textBaseline = 'middle'; c.font = '700 7px "JetBrains Mono Variable", monospace';
      c.save(); c.translate(468, 214); c.rotate(-.86); c.fillText('HL-02', -12, 0); c.restore();
      c.font = '600 4.2px "JetBrains Mono Variable", monospace';
      c.save(); c.translate(604, 404); c.rotate(-.72); c.fillText('ONE EYE', -10, -2); c.fillText('OPEN', -10, 3.4); c.restore();
      for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(618 + i * 5.6, 217 + i * 5); c.lineTo(621 + i * 5.6, 219.6 + i * 5); c.lineTo(616 + i * 5.6, 224 + i * 5); c.lineTo(613 + i * 5.6, 221.4 + i * 5); c.fill(); }
    },
    update: t => {
      // One bright point runs round the ring, like a scan.
      const u = t * .33 % 1, [x, y] = hexPoint(u, 33);
      scan.position.copy(at(x, y, front + 23));
      for (let i = 0; i < 36; i++) { const d = ((i / 36 - u) % 1 + 1) % 1; setLamp(i, 1 + Math.max(0, 1 - d / .18) * .55); }
      lamps.instanceMatrix.needsUpdate = true;
      lit.emissiveIntensity = 5.5 + Math.sin(t * 3) * .9;
    }
  };
}
