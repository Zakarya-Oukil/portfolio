/**
 * Fracture: the owner's own artwork (../../hero/art/ember.webp, cut out by scripts/bake-ember.cjs)
 * wrapped around a 3D head, with live reflections and a fire that lights what is around it.
 */
import * as THREE from 'three';
import { Mask, Slice, CX, PIVOT, artwork, paint, shell, surface } from '../../hero/kit';
import art from '../../hero/art/ember.webp';
import { picture } from '../../hero/offpage';

const face = picture(art);

/** Artwork pixels to photo coordinates: its eyes land on the eyes in the portrait. */
const SIZE = .285, LEFT = CX - 607 * SIZE, TOP = 264 - 716 * SIZE;
const X = (x: number) => LEFT + x * SIZE, Y = (y: number) => TOP + y * SIZE;

/** The artwork's outline, row by row: height and width in its own pixels, and how far that row stands out. */
const OUTLINE: [y: number, width: number, depth: number][] = [
  [66, 72, 24], [78, 183, 52], [105, 306, 80], [158, 491, 108], [238, 634, 128], [358, 698, 140], [530, 743, 148],
  [730, 763, 150], [903, 703, 148], [1063, 637, 142], [1196, 509, 130], [1289, 388, 116], [1355, 272, 98], [1394, 94, 72]
];

export default async function build(): Promise<Mask> {
  const image = await face;
  const s = surface(OUTLINE.map(([y, width, depth]) => [Y(y), width / 2 * SIZE, depth] as Slice), 2.05);
  // Fitted to the head in the portrait. Height: hairline to chin, measured from the eyes, which stay put.
  const EYES = 264, rise = (y: number) => EYES + (y - EYES) * (y < EYES ? .9 : .86);
  // Width: along the cheeks, eased out only over the widest part of the hair and a touch at the jaw; the ears are tucked away.
  const near = (y: number, centre: number, spread: number) => Math.exp(-(((y - centre) / spread) ** 2));
  const fit = (dx: number, y: number) => dx * (1 + (-.02 + .08 * near(rise(y), 205, 34) + .08 * near(rise(y), 372, 40)) * Math.min(1, Math.abs(dx) / s.half(y)));
  const skin = artwork(g => {
      const w = image.width * SIZE, h = image.height * SIZE;
      // Soft, slightly larger copies first, so the sides seen in a turn continue the edge instead of going black.
      g.filter = 'blur(6px)';
      for (const grow of [1.12, 1.08, 1.04]) g.drawImage(image, CX - (CX - LEFT) * grow, TOP - h * (grow - 1) / 2, w * grow, h * grow);
      g.filter = 'none';
      g.drawImage(image, LEFT, TOP, w, h);
    }, '#08080a');

  // The picture carries its own light; on top of it lies real polish, which reflects the set as the head turns.
  const head = shell(s, paint(0x030304, { picture: skin, rough: .4, coat: 1, polish: .02 }, { smudge: .5, scratch: .7, peel: .25 }), 110, 90);      // fine enough to break along natural-looking cracks

  // Relief under the picture: nose and brow forward, eye sockets and the wound sunk in.
  const p = head.geometry.attributes.position;
  const hill = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
  for (let i = 0; i < p.count; i++) {
    const x = (p.getX(i) + PIVOT.x - LEFT) / SIZE, y = (PIVOT.y - p.getY(i) - TOP) / SIZE;
    const along = (y - 210) / 1090, wound = along > 0 && along < 1 ? Math.exp(-(((x - (905 - 485 * along)) / 34) ** 2)) * Math.sin(along * Math.PI) : 0;
    const relief = 20 * hill(x, y, 607, 900, 70, 130) + 8 * hill(x, y, 607, 640, 300, 60)
      - 9 * (hill(x, y, 413, 715, 100, 55) + hill(x, y, 790, 715, 100, 55)) - 6 * wound;
    if (p.getZ(i) > 40) p.setZ(i, p.getZ(i) + relief);
    const y0 = PIVOT.y - p.getY(i);
    p.setX(i, fit(p.getX(i), y0));
    p.setY(i, PIVOT.y - rise(y0));
  }
  head.geometry.computeVertexNormals();

  const g = new THREE.Group();
  g.add(head);

  return { group: g, tuck: true, burn: true, shatter: true };
}
