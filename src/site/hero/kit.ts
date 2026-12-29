/**
 * The mask workshop. Every mask is modelled in the pixel coordinates of the portrait photo
 * (x right, y DOWN, z towards the viewer), so a number here is a place on the face.
 */
import * as THREE from 'three';
import { CX, PIVOT } from './layers';
import { canvas2d } from './offpage';

export { CX, LAYERS, PIVOT, VIEW } from './layers';
export type P = [number, number];
/** One horizontal slice of a head shell: height, half width, how far the front stands out. */
export type Slice = [y: number, halfWidth: number, depth: number];

/** Photo coordinates to 3D, relative to the neck pivot. */
export const at = (x: number, y: number, z: number) => new THREE.Vector3(x - PIVOT.x, PIVOT.y - y, z);
export const mirror = (pts: P[]): P[] => pts.map(([x, y]) => [2 * CX - x, y] as P).reverse();
/** A shape across the centre line, described by its right half from top to bottom. */
export const sym = (right: P[]): P[] => [...right, ...mirror(right)];
export const pair = (pts: P[]): P[][] => [pts, mirror(pts)];
export const ngon = (cx: number, cy: number, rx: number, ry: number, n: number, turn = 0): P[] =>
  Array.from({ length: n }, (_, i) => { const a = turn + i / n * Math.PI * 2; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as P; });

export interface Surface { z: (x: number, y: number) => number; half: (y: number) => number; slices: Slice[]; square: number }

/** A rounded head shape from a handful of slices. `square` above 2 gives flatter, more armoured sides. */
export function surface(slices: Slice[], square = 2.4): Surface {
  const lerp = (y: number, i: 1 | 2) => {
    if (y <= slices[0][0]) return slices[0][i];
    for (let s = 1; s < slices.length; s++) {
      const a = slices[s - 1], b = slices[s];
      if (y <= b[0]) {
        const p = slices[Math.max(0, s - 2)], n = slices[Math.min(slices.length - 1, s + 1)];
        const t = (y - a[0]) / (b[0] - a[0]), m0 = (b[i] - p[i]) / 2, m1 = (n[i] - a[i]) / 2, t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * a[i] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[i] + (t3 - t2) * m1;
      }
    }
    return slices[slices.length - 1][i];
  };
  const half = (y: number) => Math.max(1, lerp(y, 1));
  return {
    half, slices, square,
    z: (x, y) => { const u = Math.min(.985, Math.abs(x - CX) / half(y)); return lerp(y, 2) * Math.pow(1 - Math.pow(u, square), 1 / square); }
  };
}

/** A folded blade: a surface that falls away on both sides of a spine and leans back as it rises. For horns, fins and wings. */
export const folded = (spine: (y: number) => number, base: number, lean: number, fall: number): Surface => ({
  half: () => 1, slices: [], square: 2,
  z: (x, y) => { const d = Math.abs(x - CX) - spine(y); return base - (240 - y) * lean - Math.sqrt(d * d + 9) * fall; }
});

/** The continuous shell under the plates. */
export function shell(s: Surface, material: THREE.Material, rows = 104, cols = 84): THREE.Mesh {
  const top = s.slices[0][0], bottom = s.slices[s.slices.length - 1][0];
  const position: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    // Rows crowd towards the crown, where the outline curves fastest.
    const y = top + (bottom - top) * Math.pow(j / rows, 1.5), w = s.half(y), d = s.z(CX, y);
    for (let i = 0; i <= cols; i++) {
      const a = (i / cols - .5) * Math.PI * 1.08, sin = Math.sin(a), cos = Math.cos(a);
      const x = CX + w * Math.sign(sin) * Math.pow(Math.abs(sin), 2 / s.square);
      const z = d * Math.sign(cos) * Math.pow(Math.abs(cos), 2 / s.square);
      const v = at(x, y, z);
      position.push(v.x, v.y, v.z);
      uv.push((x - 380) / 340, 1 - (y - 60) / 420);
      if (i < cols && j < rows) { const k = j * (cols + 1) + i; index.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

const MAX_EDGE = 11;
const reach = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const middle = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const fromEdge = (p: P, a: P, b: P) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
export const inside = ([x, y]: P, o: P[]) => o.reduce((hit, [ax, ay], i) => {
  const [bx, by] = o[(i + 1) % o.length];
  return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !hit : hit;
}, false);

/** Where each corner sits after the outline shrinks by one unit, and which way each corner faces. */
function corners(o: P[]) {
  const area = o.reduce((sum, [x, y], i) => { const [bx, by] = o[(i + 1) % o.length]; return sum + x * by - bx * y; }, 0), flip = area > 0 ? 1 : -1;
  const normal = (a: P, b: P): P => { const l = reach(a, b) || 1; return [(b[1] - a[1]) / l * flip, -(b[0] - a[0]) / l * flip]; };
  return o.map((p, i) => {
    const m = normal(o[(i + o.length - 1) % o.length], p), n = normal(p, o[(i + 1) % o.length]), k = Math.max(.22, 1 + m[0] * n[0] + m[1] * n[1]);
    return [(m[0] + n[0]) / k, (m[1] + n[1]) / k] as P;
  });
}
/** The same outline, drawn a little smaller: for inlays. */
export const inset = (o: P[], by: number): P[] => shrink(o, corners(o), by);
const shrink = (o: P[], away: P[], by: number): P[] => o.map(([x, y], i) => [x - away[i][0] * by, y - away[i][1] * by]);

/**
 * A raised armour plate: a front-view outline laid over the head, with machined edges and side walls.
 * Its shading comes from the shape itself rather than from its triangles, so edges catch light in one clean line.
 */
export function plate(s: Surface, outline: P[], material: THREE.Material, lift = 3, thickness = 6, bevel = 5): THREE.Mesh {
  const o = outline.filter((p, i) => reach(p, outline[(i + 1) % outline.length]) > .4), away = corners(o);
  // The widest edge this outline has room for: corners must not cross each other.
  let cut = bevel * .62;
  for (; cut > .15; cut *= .8) {
    const inner = shrink(o, away, cut);
    if (o.every((p, i) => { const q = o[(i + 1) % o.length], a = inner[i], b = inner[(i + 1) % o.length]; return (q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1]) > .12 * reach(p, q) ** 2; })
      && inner.every(p => inside(p, o) && Math.min(...o.map((a, i) => fromEdge(p, a, o[(i + 1) % o.length]))) > cut * .55)) break;
  }
  const top = shrink(o, away, cut), position: number[] = [], normals: number[] = [], uv: number[] = [], index: number[] = [];
  const slope = ([x, y]: P) => new THREE.Vector3(-(s.z(x + 1, y) - s.z(x - 1, y)) / 2, (s.z(x, y + 1) - s.z(x, y - 1)) / 2, 1).normalize();
  const push = (p: P, z: number, n: THREE.Vector3) => { const v = at(p[0], p[1], z); position.push(v.x, v.y, v.z); normals.push(n.x, n.y, n.z); uv.push((p[0] - 380) / 340, 1 - (p[1] - 60) / 420); return position.length / 3 - 1; };

  // Top face: split by length alone, so neighbouring triangles always agree and no cracks open.
  const ids = new Map<number, number>(), points: P[] = [];
  const id = (p: P) => { const key = Math.round(p[0] * 100) * 1e6 + Math.round(p[1] * 100); let k = ids.get(key); if (k === undefined) { k = push(p, s.z(p[0], p[1]) + lift, slope(p)); points[k] = p; ids.set(key, k); } return k; };
  const long = (a: P, b: P) => reach(a, b) > MAX_EDGE;
  const split = (a: P, b: P, c: P): void => {
    const [x, y, z] = [long(a, b), long(b, c), long(c, a)];
    if (!x && !y && !z) { index.push(id(a), id(b), id(c)); return; }
    if (x && y && z) { const d = middle(a, b), e = middle(b, c), f = middle(c, a); split(a, d, f); split(d, b, e); split(f, e, c); split(d, e, f); return; }
    if (x && !y && !z) { const d = middle(a, b); split(a, d, c); split(d, b, c); return; }
    if (y && !x && !z) { split(b, c, a); return; }
    if (z && !x && !y) { split(c, a, b); return; }
    if (x && y) { const d = middle(a, b), e = middle(b, c); split(d, b, e); split(a, d, e); split(a, e, c); return; }
    if (y && z) { split(b, c, a); return; }
    split(c, a, b);
  };
  THREE.ShapeUtils.triangulateShape(top.map(([x, y]) => new THREE.Vector2(x, y)), []).forEach(([a, b, c]) => split(top[a], top[b], top[c]));
  // Triangles must face the viewer: in this flipped space that means clockwise in photo coordinates.
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [points[index[i]], points[index[i + 1]], points[index[i + 2]]];
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  }

  // Edge and wall: rows of points around the outline, from the rim of the top face outwards and down.
  const ROWS = 3;
  o.forEach((a, i) => {
    const j = (i + 1) % o.length, b = o[j], l = reach(a, b) || 1, sign = away[i][0] * (b[1] - a[1]) - away[i][1] * (b[0] - a[0]) > 0 ? 1 : -1, out = new THREE.Vector3((b[1] - a[1]) / l * sign, (b[0] - a[0]) / l * sign, 0);
    const steps: number[] = [0], halve = (p: P, q: P, from: number, to: number) => { if (long(p, q)) { const m = middle(p, q), t = (from + to) / 2; halve(p, m, from, t); halve(m, q, t, to); } else steps.push(to); };
    halve(top[i], top[j], 0, 1);
    const grid = steps.map(t => {
      const rim: P = [top[i][0] + (top[j][0] - top[i][0]) * t, top[i][1] + (top[j][1] - top[i][1]) * t], edge: P = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], column: number[] = [];
      for (let r = 0; r <= ROWS; r++) {
        const turn = r / ROWS * Math.PI / 2, k = Math.sin(turn), p: P = [rim[0] + (edge[0] - rim[0]) * k, rim[1] + (edge[1] - rim[1]) * k];
        column.push(push(p, s.z(p[0], p[1]) + lift - cut * .8 * (1 - Math.cos(turn)), slope(p).multiplyScalar(Math.cos(turn)).addScaledVector(out, k).normalize()));
      }
      const z = s.z(edge[0], edge[1]) + lift - cut * .8;
      column.push(push(edge, z, out), push(edge, z - thickness, out));
      return column;
    });
    for (let c = 1; c < grid.length; c++) for (let r = 0; r < ROWS + 2; r++) {
      if (r === ROWS) continue;                                  // the wall starts again with its own, flat shading
      const [p, q, u, v] = [grid[c - 1][r], grid[c][r], grid[c - 1][r + 1], grid[c][r + 1]];
      if (sign > 0) index.push(p, u, q, q, u, v); else index.push(p, q, u, q, v, u);
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return new THREE.Mesh(geometry, material);
}

/** A tube of light (or cable) following the head surface. */
export function strip(s: Surface, pts: P[], material: THREE.Material, radius = 1.6, lift = 8, closed = false): THREE.Mesh {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const all = closed ? [...pts, pts[0]] : pts;
  for (let i = 1; i < all.length; i++) {
    const a = all[i - 1], b = all[i], steps = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
    let prev: THREE.Vector3 | null = null;
    for (let k = 0; k <= steps; k++) {
      const x = a[0] + (b[0] - a[0]) * k / steps, y = a[1] + (b[1] - a[1]) * k / steps, v = at(x, y, s.z(x, y) + lift);
      if (prev) path.add(new THREE.LineCurve3(prev, v));
      prev = v;
    }
  }
  return new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(12, Math.round(path.curves.length * .7)), radius, 6, false), material);
}

/** A swept blade or fin: a flat outline with bevelled thickness, standing at a given depth and angle. */
export function blade(outline: P[], material: THREE.Material, z: number, thickness = 7, yaw = 0): THREE.Mesh {
  const [ox, oy] = outline[0];
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x - ox, oy - y)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelSize: 1.8, bevelThickness: 2, bevelSegments: 3 });
  geometry.translate(0, 0, -thickness / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(at(ox, oy, z));
  mesh.rotation.y = yaw;
  return mesh;
}

/** A round part facing forwards: hubs, bolts, lenses. */
export function disc(x: number, y: number, z: number, radius: number, depth: number, material: THREE.Material, sides = 36): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * .86, radius, depth, sides), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.copy(at(x, y, z));
  return mesh;
}

export function ring(x: number, y: number, z: number, radius: number, tube: number, material: THREE.Material, segments = 72): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, tube > 3 ? 12 : 7, Math.min(segments, 56)), material);
  mesh.position.copy(at(x, y, z));
  return mesh;
}

/** A turned part: a profile of [radius, height] pairs spun around its own axis, facing forwards. */
export function turned(x: number, y: number, z: number, profile: P[], material: THREE.Material, sides = 48): THREE.Mesh {
  const geometry = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), sides);
  geometry.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(at(x, y, z));
  return mesh;
}
/** Socket-head screws, each turned a little differently, as if by hand. */
export function screws(s: Surface, spots: P[], material: THREE.Material, dark: THREE.Material, size = 2.4, lift = 8): THREE.Mesh[] {
  return spots.flatMap(([x, y], i) => {
    const z = s.z(x, y) + lift, tilt = new THREE.Vector3(-(s.z(x + 1, y) - s.z(x - 1, y)) / 2, (s.z(x, y + 1) - s.z(x, y - 1)) / 2, 1).normalize();
    const cap = turned(x, y, z, [[size, -1.4], [size, .5], [size * .82, 1], [size * .5, 1], [size * .5, -.2], [0, -.2]], material, 20), hole = disc(x, y, z + .1, size * .5, .4, dark, 6);
    hole.rotation.set(Math.PI / 2, i * 1.3, 0);
    const lean = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tilt);
    [cap, hole].forEach(m => m.quaternion.premultiply(lean));
    return [cap, hole];
  });
}
/** An ear hub: a bolted housing, a slim ring of light and, behind it, a turbine of fine swept blades. */
export function hub(x: number, y: number, z: number, r: number, m: { body: THREE.Material; rim: THREE.Material; dark: THREE.Material; lamp: THREE.Material }, blades = 22): THREE.Group {
  const g = new THREE.Group(), add = (part: THREE.Object3D) => { g.add(part); return part; };
  g.userData.hub = at(x, y, z);
  // Housing: eight flats outside, turned steps inside.
  add(turned(x, y, z, [[r * .8, -15], [r, -11], [r, -1], [r * .93, 2.6], [r * .8, 2.6], [r * .78, 1]], m.body, 8));
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * Math.PI * 2 + Math.PI / 8; add(turned(x + r * .85 * Math.cos(a), y - r * .85 * Math.sin(a), z + 2.4, [[1.7, 0], [1.7, 1], [1.2, 1.5], [.7, 1.5], [.7, .5], [0, .5]], m.rim, 14)); }
  add(turned(x, y, z, [[r * .77, .6], [r * .75, 3.8], [r * .7, 4.4], [r * .67, 3.4], [r * .66, .5]], m.rim, 72));
  add(ring(x, y, z + .6, r * .62, r * .02, m.lamp, 72));
  add(turned(x, y, z, [[r * .66, .5], [r * .58, -1], [r * .56, -7], [0, -8]], m.dark, 56));
  for (let i = 0; i < blades; i++) {
    const a = i / blades * Math.PI * 2, shape = new THREE.Shape();
    shape.moveTo(r * .2, -r * .03); shape.quadraticCurveTo(r * .4, r * .02, r * .57, r * .16); shape.lineTo(r * .55, r * .22); shape.quadraticCurveTo(r * .38, r * .08, r * .2, r * .03); shape.closePath();
    const vane = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: false, curveSegments: 5 }), m.body);
    vane.position.copy(at(x, y, z - 4)); vane.rotation.z = a; vane.userData.spins = true; add(vane);
  }
  add(turned(x, y, z, [[r * .27, -6], [r * .27, .2], [r * .22, 1.8], [r * .06, 2.6], [0, 2.6]], m.rim, 40));
  return g;
}

/** A domed glass lens with any outline radius. */
export function dome(x: number, y: number, z: number, rx: number, ry: number, bulge: number, material: THREE.Material, sides = 48): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(1, sides, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  geometry.rotateX(Math.PI / 2);
  geometry.scale(rx, ry, bulge);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(at(x, y, z));
  return mesh;
}

/** How a surface has been treated, from 0 to 1. `bare` shows where paint has worn off. */
export interface Look { wear?: number; bare?: number; smudge?: number; scratch?: number; weave?: number; brush?: number; dirt?: number; dust?: number; peel?: number }
/** What a surface is made of. `coat` is a layer of clear lacquer, `polish` how rough that layer is; `picture` is a photo that carries its own light. */
export interface Stuff { metal?: number; rough?: number; coat?: number; polish?: number; shine?: number; picture?: THREE.Texture }
/** How a lamp behaves: it breathes, a spark runs along it, or it is one dot of an LED eye. `eye` lamps come on last. */
export interface Beat { kind?: 'breathe' | 'comet' | 'leds'; speed?: number; depth?: number; eye?: boolean }

/** A label on a part, read once by forge.ts. three.js never draws with it. */
export class Skin extends THREE.Material {
  readonly tint: THREE.Color;
  readonly glow = new THREE.Color(0x000000);
  beat: Beat = {};
  constructor(color: number, readonly stuff: Stuff = {}, readonly look: Look = {}) { super(); this.tint = new THREE.Color(color); }
}
export const paint = (color: number, stuff: Stuff = {}, look: Look = {}) => new Skin(color, stuff, look);
/** Sprayed and polished: deep gloss with fingerprints, and metal showing at the corners. */
export const lacquer = (color = 0x040506, look: Look = {}) => paint(color, { rough: .5, shine: .3, coat: 1, polish: 0 }, { wear: .5, smudge: .4, scratch: .6, peel: .16, dirt: .6, ...look });
/** Satin armour paint: takes light softly, chips along its edges. */
export const satin = (color = 0x101216, look: Look = {}) => paint(color, { metal: .25, rough: .46 }, { wear: .85, smudge: .5, scratch: .8, peel: .9, dirt: .9, ...look });
/** Woven carbon under resin. */
export const carbon = (look: Look = {}) => paint(0x0c0d10, { metal: .55, rough: .42, coat: 1, polish: .01 }, { wear: .02, weave: 1, smudge: .35, scratch: .35, dirt: .5, ...look });
export const metal = (color = 0x9aa1ab, rough = .3, look: Look = {}) => paint(color, { metal: 1, rough }, { wear: .5, bare: 0xd4d9e0, smudge: .6, scratch: 1, brush: .7, dirt: 1, ...look });
export const rubber = (look: Look = {}) => paint(0x0b0b0c, { rough: .82 }, { smudge: .3, peel: 1.6, dirt: 1, dust: 0x2a2623, ...look });
/** Dark glass: mirror-smooth, with nothing worn off. */
export const glass = (color = 0x020203, look: Look = {}) => paint(color, { rough: .04, shine: 1.7, coat: 1, polish: 0 }, { smudge: .3, scratch: .25, peel: .12, dirt: .3, ...look });
/** The inside of a vent: nothing comes back out. */
export const pit = () => paint(0x000000, { rough: 1, shine: 0 });
/** A lamp. 1 is white paper; these run far hotter, so the film blooms around them. */
export const light = (color: number, intensity = 5, beat: Beat = {}) => { const s = paint(0x000000, { rough: .5 }); s.glow.setHex(color).multiplyScalar(intensity); s.beat = beat; return s; };

/** Draws a texture in photo coordinates, matching the shell and plate UVs. */
export function artwork(draw: (g: CanvasRenderingContext2D) => void, background: string): THREE.CanvasTexture {
  const g = canvas2d(1020, 1260), c = g.canvas;
  g.fillStyle = background; g.fillRect(0, 0, c.width, c.height);
  g.setTransform(3, 0, 0, 3, -380 * 3, -60 * 3);
  draw(g);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * `seat` moves the mask towards (-) or away from the face. `tuck` hides the ears while it is closed over them,
 * for masks slimmer than the head. `burn` opens it like burning paper under the pointer instead of hexagons, and
 * `shatter` makes it come off in splinters along its cracks instead of folding back into the ears.
 * `marks` paints over the finished mask in photo coordinates, in three inks: red is worn white stencil,
 * green the theme's colour, blue an engraved line.
 */
export interface Mask { group: THREE.Group; seat?: number; tuck?: boolean; burn?: boolean; shatter?: boolean; marks?: (g: CanvasRenderingContext2D) => void }
export const group = (...parts: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...parts); return g; };
