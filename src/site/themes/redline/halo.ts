/** Halo: a full gloss helmet with one hexagonal eye of light, a keel and horned crest, and side rigs. */
import * as THREE from 'three';
import { Mask, P, CX, at, blade, disc, dome, glow, group, light, mirror, paint, plate, ring, shell, strip, surface, sym, pair } from '../../hero/kit';

export default function build(): Mask {
  const s = surface([[112, 18, 20], [128, 70, 72], [160, 100, 104], [215, 115, 132], [280, 117, 142], [345, 104, 140], [400, 76, 128], [432, 52, 114], [452, 30, 92]], 2.25);
  const gloss = paint(0x09090c, { metalness: .5, roughness: .09, clearcoat: 1, clearcoatRoughness: .05 });
  const matte = paint(0x1a1b21, { metalness: .45, roughness: .55, clearcoat: .2 });
  const gun = paint(0x4a4e5a, { metalness: 1, roughness: .34 });
  const accent = paint(0xe0121f, { metalness: .3, roughness: .3, emissive: 0x5a0208 });
  const lens = paint(0x2a0208, { metalness: .35, roughness: .03, emissive: 0x3a0209, clearcoat: 1 });
  const lit = light(0xff2a3c, 2.6), core = light(0xffd9dd, 1.8), white = light(0xffffff, 2.2);
  const g = group(shell(s, gloss));
  const add = (o: P[], material: THREE.Material, lift: number, bevel = 6, thick = 8) => g.add(plate(s, o, material, lift, thick, bevel));

  // Brow, cheeks and jaw.
  pair([[556, 150], [602, 160], [646, 196], [662, 240], [634, 234], [610, 206], [566, 188]]).forEach(o => add(o, matte, 6));
  pair([[634, 262], [664, 270], [662, 338], [640, 380], [626, 352], [640, 306]]).forEach(o => add(o, matte, 7));
  add(sym([[549, 386], [586, 380], [616, 362], [612, 398], [582, 428], [549, 440]]), matte, 8, 8);
  add(sym([[549, 398], [572, 396], [564, 424], [549, 430]]), gun, 13, 4);
  pair([[578, 396], [598, 386], [584, 418], [574, 422]]).forEach(o => add(o, accent, 13, 2, 4));
  pair([[612, 196], [624, 204], [604, 236], [596, 232]]).forEach(o => add(o, accent, 12, 2, 4));
  add(sym([[549, 130], [560, 134], [556, 178], [549, 188]]), accent, 9, 3, 4);
  pair([[566, 366], [606, 346], [608, 354], [570, 374]]).forEach(o => g.add(strip(s, [...o, o[0]], accent, 1.6, 12)));

  // The eye: a six-sided aperture, a red glass dome, and a hexagonal track of individual lamps.
  const cy = 290, front = s.z(CX, cy);
  /** A point on a pointed hexagon of the given size; `u` runs once round it from 0 to 1. */
  const hexPoint = (u: number, r: number): [number, number] => {
    const k = ((u % 1) + 1) % 1 * 6, i = Math.floor(k), f = k - i;
    const corner = (n: number) => [CX + r * Math.cos(Math.PI / 2 + n * Math.PI / 3), cy + r * Math.sin(Math.PI / 2 + n * Math.PI / 3)];
    const [ax, ay] = corner(i), [bx, by] = corner(i + 1);
    return [ax + (bx - ax) * f, ay + (by - ay) * f];
  };
  const hexRing = (r: number, tube: number, z: number, material: THREE.Material) => {
    const mesh = ring(CX, cy, z, r, tube, material, 6);
    mesh.rotation.z = Math.PI / 2;
    return mesh;
  };
  g.add(hexRing(72, 9, front + 2, gloss), hexRing(63, 3.6, front + 9, gun), dome(CX, cy, front + 2, 56, 56, 20, lens, 6), hexRing(30, 1.4, front + 21, gun), hexRing(14, 1.2, front + 25, accent));
  const lamps: THREE.Mesh[] = [];
  const bead = new THREE.OctahedronGeometry(4.2);
  for (let i = 0; i < 36; i++) {
    const [x, y] = hexPoint(i / 36, 51), mesh = new THREE.Mesh(bead, core);
    mesh.position.copy(at(x, y, front + 17));
    lamps.push(mesh); g.add(mesh);
  }
  g.add(hexRing(51, 2.4, front + 15, lit), glow(CX, cy, front + 40, 232, 232, 0xff1430, .55));
  const scan = disc(CX, cy, front + 24, 5, 3, white, 6);
  g.add(scan, disc(CX, 166, s.z(CX, 166) + 6, 11, 8, gun, 4), disc(CX, 166, s.z(CX, 166) + 10, 6, 5, lit, 4), glow(CX, 166, s.z(CX, 166) + 22, 60, 60, 0xff2a3c, .45));

  // Crest: one raised central keel, horns curving up and out, and two long blades swept down and back.
  const both = (right: P[], material: THREE.Material, z: number, thick: number, yaw: number) =>
    g.add(blade(right, material, z, thick, yaw), blade(mirror(right), material, z, thick, -yaw));
  add(sym([[549, 70], [562, 96], [566, 140], [549, 152]]), matte, 16, 6, 14);
  both([[600, 168], [650, 126], [668, 62], [680, 108], [674, 158], [640, 200]], gloss, 66, 16, -.3);
  both([[646, 236], [704, 212], [752, 150], [736, 224], [700, 258], [654, 270]], matte, 30, 8, -.18);
  both([[652, 344], [700, 352], [736, 398], [692, 380], [650, 372]], matte, 18, 8, -.12);
  [-1, 1].forEach(side => {
    for (let i = 0; i < 4; i++) g.add(disc(CX + side * (58 + i * 7), 112 - i * 10, 96, 2, 5, lit, 8));
    g.add(strip(s, [[CX + side * 84, 214], [CX + side * 98, 236]], lit, 1.5, 10));
    // Side rigs: hub, bolts, antenna and a cable looping under the jaw.
    const x = CX + side * 114;
    g.add(disc(x, 316, 78, 27, 26, matte, 8), ring(x, 316, 93, 19, 3, gun), disc(x, 316, 92, 13, 10, gloss), ring(x, 316, 99, 7, 1.6, lit), disc(x, 316, 99, 3, 6, gun, 12));
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; g.add(disc(x + 22 * Math.cos(a), 316 + 22 * Math.sin(a), 93, 3, 6, gun, 6)); }
    const cable = new THREE.CatmullRomCurve3([at(x, 336, 84), at(x + side * 14, 378, 78), at(CX + side * 82, 408, 104), at(CX + side * 46, 420, 114)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(cable, 40, 3.6, 10), matte));
    g.add(blade([[x + side * 14, 300], [x + side * 24, 300], [x + side * 22, 232], [x + side * 17, 232]], gun, 62, 5));
    g.add(disc(x + side * 19.5, 229, 62, 4, 8, lit, 10));
  });

  return {
    group: g,
    update: t => {
      // One bright point runs round the ring, like a scan.
      const u = t * .33 % 1;
      const [x, y] = hexPoint(u, 30);
      scan.position.copy(at(x, y, front + 24));
      lamps.forEach((lamp, i) => { const d = ((i / 36 - u) % 1 + 1) % 1; lamp.scale.setScalar(1 + Math.max(0, 1 - d / .18) * .45); });
      lit.emissiveIntensity = 2.4 + Math.sin(t * 3) * .4;
    }
  };
}
