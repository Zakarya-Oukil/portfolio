/** Weaver: a woven plum shell with mint circuit inlays and eight faceted lenses. */
import * as THREE from 'three';
import { Mask, CX, P, artwork, disc, dome, glow, group, light, ngon, paint, plate, ring, shell, strip, surface, sym, pair } from '../../hero/kit';

export default function build(): Mask {
  const s = surface([[116, 20, 22], [132, 72, 74], [164, 98, 102], [220, 110, 128], [285, 108, 137], [345, 92, 134], [400, 64, 122], [434, 40, 106], [452, 20, 84]], 2.05);
  // Woven cloth with fine hexagonal stitching.
  const weave = artwork(g => {
    g.strokeStyle = 'rgba(190,140,255,.20)'; g.lineWidth = .6;
    for (let row = 0; row < 62; row++) for (let col = 0; col < 40; col++) {
      const x = 380 + col * 9 + (row % 2) * 4.5, y = 60 + row * 7.8;
      g.beginPath(); ngon(x, y, 5.1, 5.1, 6, Math.PI / 2).forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); g.stroke();
    }
  }, '#2a1248');
  const cloth = paint(0xffffff, { map: weave, metalness: .25, roughness: .5, clearcoat: .35 });
  const trim = paint(0x140a24, { metalness: .6, roughness: .24 });
  const jewel = paint(0x0a2a2a, { metalness: .4, roughness: .02, emissive: 0x0d4a46, clearcoat: 1 });
  const mint = light(0x4dffd2, 1.9), faint = light(0x4dffd2, .8);
  const g = group(shell(s, cloth));

  // Eight lenses: two forward pairs and two at each temple, the way a jumping spider sees.
  const eyes: [number, number, number, number][] = [[24, 262, 18, 17], [66, 248, 14, 13], [46, 300, 9, 9], [88, 286, 8, 8]];
  eyes.forEach(([dx, y, rx, ry]) => [-1, 1].forEach(side => {
    const x = CX + side * dx, z = s.z(x, y) + 5;
    g.add(plate(s, ngon(x, y, rx + 6, ry + 6, 6, Math.PI / 2), trim, 6, 8, 4));
    g.add(dome(x, y, z + 1, rx, ry, rx * .55, jewel, 6), ring(x, y, z + 3, rx + .5, 1.5, mint, 6), disc(x - rx * .28, y - ry * .3, z + rx * .55, rx * .13, 3, mint, 10));
    g.add(glow(x, y, z + rx + 10, rx * 4.6, ry * 4.6, 0x35ffc8, .34));
  }));

  // Brow armour, centre spine and mandible guards.
  g.add(plate(s, sym([[549, 140], [560, 146], [556, 212], [549, 232]]), trim, 7, 7, 4));
  pair([[562, 158], [604, 172], [640, 206], [652, 244], [632, 232], [604, 208], [564, 198]]).forEach(o => g.add(plate(s, o, trim, 6, 7, 5)));
  pair([[558, 342], [580, 336], [590, 372], [574, 408], [560, 392], [568, 370]]).forEach(o => g.add(plate(s, o, trim, 9, 9, 6)));
  g.add(plate(s, sym([[549, 372], [558, 378], [556, 418], [549, 430]]), trim, 7, 7, 4));

  // Circuit threads radiating from the centre of the face.
  const threads: P[][] = [
    [[549, 150], [549, 206]], [[558, 228], [566, 206], [588, 190]], [[574, 236], [600, 222], [628, 224]],
    [[596, 262], [618, 270], [644, 262]], [[560, 318], [590, 320], [616, 340], [636, 338]], [[558, 332], [574, 326], [602, 356], [600, 386]],
    [[565, 402], [560, 424]], [[650, 286], [656, 316], [642, 352]]
  ];
  threads.forEach((t, i) => pair(t).slice(0, i === 0 || i === 0 ? 1 : 2).forEach(p => {
    g.add(strip(s, p, i % 3 === 2 ? faint : mint, 1.2, 4));
    const [x, y] = p[p.length - 1];
    g.add(disc(x, y, s.z(x, y) + 5, 2.6, 4, mint, 6));
  }));
  [-1, 1].forEach(side => {
    const x = CX + side * 106;
    g.add(disc(x, 322, 70, 22, 18, trim, 6), ring(x, 322, 81, 13, 2, mint, 6), disc(x, 322, 81, 7, 8, jewel, 6));
  });
  return { group: g, update: t => { mint.emissiveIntensity = 1.7 + Math.sin(t * 1.8) * .4; (faint as THREE.MeshStandardMaterial).emissiveIntensity = .7 + Math.sin(t * 1.8 + 2) * .4; } };
}
