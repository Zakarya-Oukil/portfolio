/**
 * The mask workshop. Every mask is modelled in the pixel coordinates of the portrait photo
 * (x right, y DOWN, z towards the viewer), so a number here is a place on the face.
 */
import * as THREE from 'three';

export const CX = 549;                       // the face's centre line
export const PIVOT = { x: CX, y: 405 };      // where the neck turns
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

/** The continuous shell under the plates. */
export function shell(s: Surface, material: THREE.Material): THREE.Mesh {
  const rows = 72, cols = 96, top = s.slices[0][0], bottom = s.slices[s.slices.length - 1][0];
  const position: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const y = top + (bottom - top) * j / rows, w = s.half(y), d = s.z(CX, y);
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

const MAX_EDGE = 6;
const segmentDistance = (p: P, a: P, b: P) => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

/** A raised armour plate: a front-view outline laid over the head, with a rounded edge and side walls. */
export function plate(s: Surface, outline: P[], material: THREE.Material, lift = 3, thickness = 6, bevel = 5): THREE.Mesh {
  const points: P[] = [], index: number[] = [], position: number[] = [], uv: number[] = [];
  const ids = new Map<string, number>();
  const id = (p: P) => {
    const key = `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
    let k = ids.get(key);
    if (k === undefined) { k = points.push(p) - 1; ids.set(key, k); }
    return k;
  };
  const long = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]) > MAX_EDGE;
  const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  // Edges are split by length alone, so neighbouring triangles always agree and no cracks open.
  const split = (a: P, b: P, c: P): void => {
    const [x, y, z] = [long(a, b), long(b, c), long(c, a)];
    if (!x && !y && !z) { index.push(id(a), id(b), id(c)); return; }
    if (x && y && z) { const d = mid(a, b), e = mid(b, c), f = mid(c, a); split(a, d, f); split(d, b, e); split(f, e, c); split(d, e, f); return; }
    if (x && !y && !z) { const d = mid(a, b); split(a, d, c); split(d, b, c); return; }
    if (y && !x && !z) { split(b, c, a); return; }
    if (z && !x && !y) { split(c, a, b); return; }
    if (x && y) { const d = mid(a, b), e = mid(b, c); split(d, b, e); split(a, d, e); split(a, e, c); return; }
    if (y && z) { split(b, c, a); return; }
    split(c, a, b);
  };
  const contour = outline.map(([x, y]) => new THREE.Vector2(x, y));
  THREE.ShapeUtils.triangulateShape(contour, []).forEach(([a, b, c]) => split(outline[a], outline[b], outline[c]));

  const height = (p: P) => {
    const edge = Math.min(...outline.map((a, i) => segmentDistance(p, a, outline[(i + 1) % outline.length])));
    const t = Math.min(1, edge / bevel);
    return s.z(p[0], p[1]) + lift - bevel * .7 * (1 - Math.sqrt(1 - (1 - t) * (1 - t)));
  };
  const push = (p: P, z: number) => { const v = at(p[0], p[1], z); position.push(v.x, v.y, v.z); uv.push((p[0] - 380) / 340, 1 - (p[1] - 60) / 420); };
  points.forEach(p => push(p, height(p)));
  // Triangles must face the viewer: in this flipped space that means clockwise in photo coordinates.
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [points[index[i]], points[index[i + 1]], points[index[i + 2]]];
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  }
  const ring: P[] = [];
  const edge = (a: P, b: P) => { if (long(a, b)) { const m = mid(a, b); edge(a, m); edge(m, b); } else ring.push(a); };
  outline.forEach((a, i) => edge(a, outline[(i + 1) % outline.length]));
  const base = position.length / 3;
  ring.forEach(p => { const z = height(p); push(p, z); push(p, z - thickness); });
  ring.forEach((_, i) => { const a = base + i * 2, b = base + ((i + 1) % ring.length) * 2; index.push(a, a + 1, b, b, a + 1, b + 1); });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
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
  return new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(16, path.curves.length), radius, 8, false), material);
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
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 16, segments), material);
  mesh.position.copy(at(x, y, z));
  return mesh;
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

let soft: THREE.Texture | null = null;
/** The soft light spilling around anything that glows. */
export function glow(x: number, y: number, z: number, width: number, height: number, color: number, strength = .8): THREE.Mesh {
  if (!soft) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!, fill = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    fill.addColorStop(0, 'rgba(255,255,255,1)'); fill.addColorStop(.35, 'rgba(255,255,255,.34)'); fill.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fill; g.fillRect(0, 0, 128, 128);
    soft = new THREE.CanvasTexture(c);
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: soft, color, transparent: true, opacity: strength, blending: THREE.AdditiveBlending, depthWrite: false }));
  mesh.position.copy(at(x, y, z));
  mesh.renderOrder = 2;
  return mesh;
}

export const paint = (color: number, options: THREE.MeshPhysicalMaterialParameters = {}) =>
  new THREE.MeshPhysicalMaterial({ color, metalness: .55, roughness: .34, clearcoat: .7, clearcoatRoughness: .18, side: THREE.DoubleSide, ...options });
export const light = (color: number, intensity = 1.6) =>
  new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: intensity, roughness: .4, side: THREE.DoubleSide });

/** Draws a texture in photo coordinates, matching the shell and plate UVs. */
export function artwork(draw: (g: CanvasRenderingContext2D) => void, background: string): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1020; c.height = 1260;
  const g = c.getContext('2d')!;
  g.fillStyle = background; g.fillRect(0, 0, c.width, c.height);
  g.setTransform(3, 0, 0, 3, -380 * 3, -60 * 3);
  draw(g);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export interface Mask { group: THREE.Group; update?: (time: number) => void }
export const group = (...parts: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...parts); return g; };
