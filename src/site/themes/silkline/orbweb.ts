/** Orb web: a perforated graphite shell, one segmented honeycomb visor and a gold frame. */
import * as THREE from 'three';
import { Mask, CX, P, artwork, disc, glow, group, light, ngon, paint, plate, ring, shell, strip, surface, sym, pair } from '../../hero/kit';

export default function build(): Mask {
  const s = surface([[114, 22, 24], [132, 76, 76], [168, 104, 108], [228, 113, 132], [295, 108, 140], [350, 90, 136], [402, 62, 124], [436, 36, 106], [454, 18, 84]], 2.1);
  // Rows of drilled holes, growing towards the crown and jaw.
  const holes = (background: string, dot: string) => artwork(g => {
    g.fillStyle = dot;
    for (let row = 0; row < 66; row++) for (let col = 0; col < 42; col++) {
      const x = 382 + col * 8.2 + (row % 2) * 4.1, y = 62 + row * 6.6;
      const r = .7 + Math.min(1.9, Math.abs(y - 270) / 90);
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  }, background);
  const mesh = paint(0xffffff, { map: holes('#2a2c33', '#030304'), metalness: .7, roughness: .38 });
  const frame = paint(0x08080a, { metalness: .6, roughness: .16, clearcoat: 1 });
  const gold = paint(0xf2b33d, { metalness: 1, roughness: .26 });
  const visor = paint(0xffffff, { map: holes('#e9dfc6', '#4a4536'), metalness: .3, roughness: .35, emissive: 0x2a2210 });
  const amber = light(0xffc247, 1.7);
  const g = group(shell(s, mesh));

  const outline: P[] = [[549, 244], [574, 232], [606, 214], [648, 204], [662, 244], [652, 296], [624, 320], [590, 316], [566, 292], [549, 278]];
  pair(outline).forEach((o, side) => {
    g.add(plate(s, o, frame, 6, 9, 6));
    const cx = o.reduce((a, p) => a + p[0], 0) / o.length, cy = o.reduce((a, p) => a + p[1], 0) / o.length;
    const inner: P[] = o.map(([x, y]) => [cx + (x - cx) * .78, cy + (y - cy) * .74] as P);
    g.add(plate(s, inner, visor, 11, 6, 6), strip(s, inner, gold, 2, 12, true), glow(CX + (side ? -58 : 58), 266, 170, 150, 110, 0xffc247, .16));
  });
  // Eight small jewels across the brow.
  [[14, 206], [38, 196], [62, 190], [86, 192]].forEach(([dx, y]) => [-1, 1].forEach(side => {
    const x = CX + side * dx, z = s.z(x, y) + 5;
    g.add(disc(x, y, z, 7, 6, gold, 6), disc(x, y, z + 3, 4.4, 4, amber, 6), glow(x, y, z + 14, 30, 30, 0xffc247, .4));
  }));
  // Gold thread: a small orb web on the forehead, and seams down the face.
  const spoke = (r: number): P[] => ngon(CX, 158, r, r * .8, 8, Math.PI / 8);
  g.add(strip(s, spoke(11), gold, .9, 5, true), strip(s, spoke(22), gold, .9, 5, true));
  spoke(30).forEach(end => g.add(strip(s, [[CX, 158], end], gold, .8, 5)));
  pair([[556, 290], [572, 330], [566, 376], [552, 410]]).forEach(p => g.add(strip(s, p, gold, 1.8, 4)));
  pair([[620, 328], [608, 372], [576, 418]]).forEach(p => g.add(strip(s, p, frame, 4, 3)));
  g.add(plate(s, sym([[549, 362], [566, 372], [578, 398], [563, 420], [549, 428]]), frame, 8, 9, 7));
  for (let i = 0; i < 3; i++) g.add(plate(s, sym([[549, 382 + i * 11], [565 - i * 4, 382 + i * 11], [562 - i * 4, 386 + i * 11], [549, 386 + i * 11]]), gold, 12, 4, 1.5));
  [-1, 1].forEach(side => {
    const x = CX + side * 108;
    g.add(disc(x, 320, 68, 24, 18, frame, 8), ring(x, 320, 80, 15, 2.4, gold, 8), disc(x, 320, 80, 6, 8, amber, 8));
  });
  return { group: g, update: t => { amber.emissiveIntensity = 1.6 + Math.sin(t * 2) * .5; (visor as THREE.MeshPhysicalMaterial).emissiveIntensity = 1 + Math.sin(t * 1.3) * .3; } };
}
