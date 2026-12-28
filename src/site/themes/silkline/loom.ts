/** Loom: a stitched teal fabric hood, raised silver cord in an orb pattern from the brow, four mesh lenses. */
import * as THREE from 'three';
import { Mask, CX, P, artwork, glow, group, light, ngon, paint, plate, shell, strip, surface } from '../../hero/kit';

export default function build(): Mask {
  const s = surface([[110, 20, 22], [126, 72, 74], [158, 101, 103], [214, 114, 130], [282, 112, 140], [345, 94, 136], [400, 66, 124], [436, 40, 108], [456, 20, 86]], 2.05);

  // Knitted cloth: rows of tiny stitches, used both as colour and as relief.
  const knit = (background: string, up: string, down: string) => artwork(g => {
    g.lineWidth = .75; g.lineCap = 'round';
    for (let y = 62; y < 476; y += 2.6) for (let x = 382; x < 720; x += 2.8) {
      g.strokeStyle = up; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1.2, y + 1.7); g.stroke();
      g.strokeStyle = down; g.beginPath(); g.moveTo(x + 2.5, y); g.lineTo(x + 1.3, y + 1.7); g.stroke();
    }
  }, background);
  const relief = knit('#606060', '#d0d0d0', '#9a9a9a');
  relief.colorSpace = THREE.NoColorSpace;
  const fabric = paint(0xffffff, {
    map: knit('#06333b', '#0b515a', '#04272e'), bumpMap: relief, bumpScale: 1.4,
    metalness: 0, roughness: .82, clearcoat: 0, sheen: .4, sheenRoughness: .45, sheenColor: new THREE.Color(0x3fd8c8), envMapIntensity: .6
  });
  const cord = paint(0xdfe6ee, { metalness: .9, roughness: .3, clearcoat: .5 });
  const frame = paint(0x0b0d12, { metalness: .5, roughness: .1, clearcoat: 1, clearcoatRoughness: .05 });
  const mesh = paint(0xffffff, {
    map: artwork(g => {
      g.fillStyle = '#3b2a08';
      for (let row = 0; row < 110; row++) for (let col = 0; col < 82; col++) { g.beginPath(); g.arc(382 + col * 4.1 + (row % 2) * 2.05, 62 + row * 3.6, 1.15, 0, Math.PI * 2); g.fill(); }
    }, '#f6d98f'),
    metalness: .35, roughness: .34, emissive: 0x241804
  });
  const gold = paint(0xf2b33d, { metalness: 1, roughness: .22 });
  const spark = light(0xffc247, 1.4);
  const g = group(shell(s, fabric));

  // The orb web: spokes from a point high on the brow, joined by sagging rings.
  const hub: P = [CX, 182];
  const inside = ([x, y]: P): P => {
    const yy = Math.max(114, Math.min(452, y)), limit = s.half(yy) * .93;
    return [Math.max(CX - limit, Math.min(CX + limit, x)), yy];
  };
  const spokes = 14;
  const point = (i: number, r: number): P => { const a = -Math.PI / 2 + i / spokes * Math.PI * 2; return [hub[0] + Math.cos(a) * r * .82, hub[1] + Math.sin(a) * r]; };
  /** Draws a run of cord, keeping only the parts that lie on the face. */
  const lay = (pts: P[], radius: number) => {
    const onFace = ([x, y]: P) => y > 114 && y < 452 && Math.abs(x - CX) < s.half(y) * .95;
    for (let k = 1; k < pts.length; k++) {
      if (!onFace(pts[k - 1]) && !onFace(pts[k])) continue;
      g.add(strip(s, [inside(pts[k - 1]), inside(pts[k])], cord, radius, 1));
    }
  };
  for (let i = 0; i < spokes; i++) lay(Array.from({ length: 16 }, (_, k) => point(i, 8 + k * 19)), 1.35);
  [22, 48, 80, 118, 162, 212, 266].forEach(r => {
    for (let i = 0; i < spokes; i++) {
      const a = point(i, r), b = point(i + 1, r), sag = point(i + .5, r * .86);
      lay(Array.from({ length: 9 }, (_, k) => {
        const t = k / 8, u = 1 - t;
        return [u * u * a[0] + 2 * u * t * sag[0] + t * t * b[0], u * u * a[1] + 2 * u * t * sag[1] + t * t * b[1]] as P;
      }), 1);
    }
  });
  g.add(plate(s, ngon(hub[0], hub[1], 9, 10, 6, Math.PI / 2), gold, 5, 6, 3));

  // Four lenses: a wide pair to see forward, a small pair for the edges.
  const lens = (outline: P[], grow: number, lift: number) => {
    const cx = outline.reduce((a, p) => a + p[0], 0) / outline.length, cy = outline.reduce((a, p) => a + p[1], 0) / outline.length;
    const inner = outline.map(([x, y]) => [cx + (x - cx) * grow, cy + (y - cy) * grow] as P);
    g.add(plate(s, outline, frame, lift, 9, 6), plate(s, inner, mesh, lift + 5, 6, 5), strip(s, inner, gold, 1.5, lift + 6, true));
  };
  [-1, 1].forEach(side => {
    const at = (pts: P[]) => pts.map(([dx, y]) => [CX + side * dx, y] as P);
    lens(at([[13, 263], [30, 234], [70, 228], [94, 250], [86, 289], [54, 306], [23, 292]]), .8, 7);
    lens(at(ngon(88, 320, 14, 13, 6)), .66, 6);
    g.add(glow(CX + side * 50, 264, 172, 130, 100, 0xffc247, .1));
  });
  // A small knot of gold thread where a mouth would be.
  g.add(plate(s, ngon(CX, 386, 8, 11, 4, Math.PI / 2), gold, 5, 6, 3), plate(s, ngon(CX, 386, 3, 5, 4, Math.PI / 2), spark, 7, 4, 1.5));
  return { group: g, update: t => { mesh.emissiveIntensity = 1 + Math.sin(t * 1.4) * .35; } };
}
