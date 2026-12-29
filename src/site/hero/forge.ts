/**
 * Joins the parts of a modelled mask into a single object that can still move part by part. Every vertex
 * remembers which part it belongs to and what that part is made of, so a mask is drawn in one go, by one
 * shader, and its plates fold away, spin or splinter entirely on the graphics card.
 */
import * as THREE from 'three';
import { CX, Mask, PIVOT, Skin } from './kit';

/** Ways a part can leave: around the head into the ear, as part of the ear hub itself, or as a splinter. */
const FOLD = 0, HUB = 1, SPLINTER = 2;
/** The head's own upright axis, in front of the neck's. */
export const AXIS = 6;
const HOME = new THREE.Vector3(103, 84, 12);
const KINDS = { breathe: 1, comet: 2, leds: 3 };
/** Room for this many materials on one mask. Fixed, so that all masks share their shaders. */
export const SKINS = 16;

interface Chunk { position: Float32Array; normal: Float32Array; phase: Float32Array; uv: Float32Array; index: ArrayLike<number>; skin: number; hub?: THREE.Vector3; spins?: boolean; edge?: boolean; heart?: THREE.Vector3 }

/** Cuts a part along the centre line of the face, so that the mask can open like a pair of doors. */
function halves(c: Chunk): Chunk[] {
  return [-1, 1].map(side => {
    const position: number[] = [], normal: number[] = [], phase: number[] = [], uv: number[] = [], index: number[] = [], seen = new Map<number, number>();
    const copy = (i: number) => {
      let k = seen.get(i);
      if (k === undefined) { k = phase.length; seen.set(i, k); position.push(c.position[i * 3], c.position[i * 3 + 1], c.position[i * 3 + 2]); normal.push(c.normal[i * 3], c.normal[i * 3 + 1], c.normal[i * 3 + 2]); phase.push(c.phase[i]); uv.push(c.uv[i * 2], c.uv[i * 2 + 1]); }
      return k;
    };
    const between = (i: number, j: number) => {
      const a = c.position[i * 3], b = c.position[j * 3], t = a / (a - b), mix = (list: Float32Array, n: number, d: number) => list[i * n + d] + (list[j * n + d] - list[i * n + d]) * t;
      position.push(0, mix(c.position, 3, 1), mix(c.position, 3, 2)); normal.push(mix(c.normal, 3, 0), mix(c.normal, 3, 1), mix(c.normal, 3, 2)); phase.push(mix(c.phase, 1, 0)); uv.push(mix(c.uv, 2, 0), mix(c.uv, 2, 1));
      return phase.length - 1;
    };
    for (let i = 0; i < c.index.length; i += 3) {
      const corner = [c.index[i], c.index[i + 1], c.index[i + 2]], on = corner.map(k => c.position[k * 3] * side >= -.01);
      if (on[0] && on[1] && on[2]) { index.push(copy(corner[0]), copy(corner[1]), copy(corner[2])); continue; }
      if (!on[0] && !on[1] && !on[2]) continue;
      const kept: number[] = [];
      corner.forEach((k, n) => { const m = (n + 1) % 3; if (on[n]) kept.push(copy(k)); if (on[n] !== on[m]) kept.push(between(k, corner[m])); });
      for (let n = 2; n < kept.length; n++) index.push(kept[0], kept[n - 1], kept[n]);
    }
    return { ...c, position: new Float32Array(position), normal: new Float32Array(normal), phase: new Float32Array(phase), uv: new Float32Array(uv), index };
  }).filter(h => h.index.length);
}

/** Breaks a face into splinters that are small near the wound and large away from it. `phase` runs from 0 on a crack to 1 inside. */
function splinters(c: Chunk): Chunk[] {
  let s = 11; const roll = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const wound = (y: number) => { const along = (264 - .285 * 716 + .285 * 210 - (PIVOT.y - y)) / -(.285 * 1090); return CX + (905 - 485 * along - 607) * .285 - PIVOT.x; };
  const seeds: [number, number, number][] = [];
  for (let i = 0; seeds.length < 84 && i < 4000; i++) {
    const x = (roll() - .5) * 230, y = -40 + roll() * 352, near = Math.exp(-Math.abs(x - wound(y)) / 34), gap = 30 - near * 19;
    if (seeds.every(([a, b]) => Math.hypot(a - x, b - y) > gap)) seeds.push([x, y, 1 + (roll() - .5) * .3]);
  }
  const n = c.index.length / 3, cell = new Int32Array(n), touch = Array.from({ length: c.phase.length }, () => -1), torn = new Uint8Array(c.phase.length);
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0; for (let k = 0; k < 3; k++) { x += c.position[c.index[i * 3 + k] * 3] / 3; y += c.position[c.index[i * 3 + k] * 3 + 1] / 3; }
    x += Math.sin(y * .21) * 2.4 + Math.sin(y * .57 + x * .3) * 1.4; y += Math.sin(x * .24) * 2.4;
    let best = 1e9; seeds.forEach(([a, b, w], q) => { const d = Math.hypot(a - x, b - y) * w; if (d < best) { best = d; cell[i] = q; } });
    for (let k = 0; k < 3; k++) { const v = c.index[i * 3 + k]; if (touch[v] < 0) touch[v] = cell[i]; else if (touch[v] !== cell[i]) torn[v] = 1; }
  }
  return seeds.map((_, q) => {
    const seen = new Map<number, number>(), position: number[] = [], normal: number[] = [], phase: number[] = [], uv: number[] = [], index: number[] = [];
    for (let i = 0; i < n; i++) if (cell[i] === q) for (let k = 0; k < 3; k++) {
      const v = c.index[i * 3 + k]; let at = seen.get(v);
      if (at === undefined) { at = phase.length; seen.set(v, at); position.push(...c.position.subarray(v * 3, v * 3 + 3)); normal.push(...c.normal.subarray(v * 3, v * 3 + 3)); phase.push(torn[v] ? 0 : 1); uv.push(c.uv[v * 2], c.uv[v * 2 + 1]); }
      index.push(at);
    }
    return { ...c, position: new Float32Array(position), normal: new Float32Array(normal), phase: new Float32Array(phase), uv: new Float32Array(uv), index, edge: true };
  }).filter(p => p.index.length);
}

export interface Forged { geometry: THREE.BufferGeometry; parts: THREE.DataTexture; /** Eight vec4 per skin. */ skins: Float32Array; /** Where the right ear hub sits. */ hub: THREE.Vector2; picture: THREE.Texture | null; triangles: number; dispose(): void }

export function forge(mask: Mask): Forged {
  const skins: Skin[] = [], chunks: Chunk[] = [], v = new THREE.Vector3(), turn = new THREE.Matrix3(), seat = mask.seat ?? -20;
  mask.group.updateMatrixWorld(true);
  mask.group.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const from = mesh.geometry, P = from.getAttribute('position'), N = from.getAttribute('normal'), U = from.getAttribute('uv'), count = P.count, skin = mesh.material as Skin;
    let id = skins.indexOf(skin); if (id < 0) id = skins.push(skin) - 1;
    const c: Chunk = { position: new Float32Array(count * 3), normal: new Float32Array(count * 3), phase: new Float32Array(count), uv: new Float32Array(count * 2), index: from.index ? from.index.array : Array.from({ length: count }, (_, i) => i), skin: id, spins: !!mesh.userData.spins };
    const fixed = mesh.userData.phase as number | undefined;
    turn.getNormalMatrix(mesh.matrixWorld);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld); c.position.set([v.x, v.y, v.z + seat], i * 3); lo = Math.min(lo, v.x); hi = Math.max(hi, v.x);
      v.fromBufferAttribute(N, i).applyMatrix3(turn).normalize(); c.normal.set([v.x, v.y, v.z], i * 3);
      const u = U ? U.getX(i) : 0; c.phase[i] = fixed ?? u; if (U) { c.uv[i * 2] = u; c.uv[i * 2 + 1] = U.getY(i); }
    }
    for (let up: THREE.Object3D | null = mesh; up; up = up.parent) if (up.userData.hub) { c.hub = (up.userData.hub as THREE.Vector3).clone().applyMatrix4(mask.group.matrixWorld); c.hub.z += seat; }
    if (mask.shatter && skin.stuff.picture) chunks.push(...splinters(c));
    else if (!c.hub && lo < -3 && hi > 3) chunks.push(...halves(c));
    else chunks.push(c);
    from.dispose();
  });

  const vertices = chunks.reduce((sum, c) => sum + c.phase.length, 0), indices = chunks.reduce((sum, c) => sum + c.index.length, 0);
  const position = new Float32Array(vertices * 3), normal = new Int16Array(vertices * 4), info = new Float32Array(vertices * 2), index = new Uint32Array(indices), uv = mask.shatter || skins.some(s => s.stuff.picture) ? new Float32Array(vertices * 2) : null;
  const table = new Float32Array(chunks.length * 12);
  let s = 5; const roll = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const hubs = chunks.filter(c => c.hub).map(c => c.hub!);
  let at = 0, face = 0;
  chunks.forEach((c, id) => {
    const n = c.phase.length, lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate();
    position.set(c.position, at * 3); uv?.set(c.uv, at * 2);
    for (let i = 0; i < n; i++) {
      v.fromArray(c.position, i * 3); lo.min(v); hi.max(v);
      const l = 32767 / (Math.hypot(c.normal[i * 3], c.normal[i * 3 + 1], c.normal[i * 3 + 2]) || 1);
      normal[(at + i) * 4] = c.normal[i * 3] * l; normal[(at + i) * 4 + 1] = c.normal[i * 3 + 1] * l; normal[(at + i) * 4 + 2] = c.normal[i * 3 + 2] * l;
      info[(at + i) * 2] = id + c.skin * 1024; info[(at + i) * 2 + 1] = c.spins ? -1 : c.phase[i];
    }
    for (let i = 0; i < c.index.length; i++) index[face + i] = c.index[i] + at;
    at += n; face += c.index.length;

    const mid = lo.add(hi).multiplyScalar(.5), side = Math.abs(mid.x) < .5 ? (id % 2 ? 1 : -1) : Math.sign(mid.x), angle = Math.atan2(Math.abs(mid.x), mid.z - AXIS), front = 1 - Math.min(1, angle / 1.6);
    const own = hubs.find(h => Math.sign(h.x) === side), home = c.hub || (own ? own.clone() : HOME.clone().setX(HOME.x * side));
    const order = THREE.MathUtils.clamp(Math.abs(mid.x) / 130 * .7 + Math.abs(mid.y - 110) / 260 * .3, 0, 1), k = id * 12;
    if (c.edge) {
      // Splinters fly from the wound outwards, those beside it first.
      const out = new THREE.Vector3(mid.x * .9 + (roll() - .5) * 60, (mid.y - 110) * .7 + 34 + roll() * 40, 60 + roll() * 60).normalize();
      table.set([mid.x, mid.y, mid.z, 2.4 + roll() * 3.4, .32 * Math.min(1, Math.hypot(mid.x - 20, mid.y - 130) / 170) + roll() * .06, SPLINTER, roll(), 3 + roll() * 3, out.x, out.y, out.z, order], k);
    } else if (c.hub) table.set([mid.x, mid.y, mid.z, 0, 0, HUB, roll(), c.spins ? 1 : 0, home.x, home.y, home.z, order], k);
    else table.set([mid.x, mid.y, mid.z, Math.max(0, 1.74 - angle) * side, .26 * (1 - front) + roll() * .05, FOLD, roll(), 3 + 7 * front, home.x, home.y, home.z - 4, order], k);
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true)); geometry.setAttribute('info', new THREE.BufferAttribute(info, 2));
  if (uv) geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const float = (data: Float32Array<ArrayBuffer>, w: number, h: number) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };

  // See `Skin` in kit.ts and the shader in finish.ts.
  const look = new Float32Array(skins.length * 24), c = new THREE.Color();
  skins.forEach((skin, i) => {
    const { stuff: f, look: l, beat: b, tint, glow } = skin, n = (i + 1) * .618034, k = i * 24;
    look.set([tint.r, tint.g, tint.b, f.metal ?? 0, f.rough ?? .4, f.coat ?? 0, f.polish ?? .02, f.shine ?? 1, glow.r, glow.g, glow.b, f.picture ? 1 : 0], k);
    look.set([b.kind ? KINDS[b.kind] : 0, b.speed ?? 1, b.depth ?? .2, b.eye ? 1 : 0, l.wear ?? 0, l.smudge ?? 0, l.scratch ?? 0, l.weave ?? 0, l.brush ?? 0, l.dirt ?? 0, l.peel ?? 0, n % 1], k + 12);
  });
  if (skins.length > SKINS) throw new Error(`A mask can have ${SKINS} materials, this one has ${skins.length}`);
  const bare = new Float32Array(SKINS * 32);
  skins.forEach((skin, i) => { bare.set(look.subarray(i * 24, i * 24 + 24), i * 32); c.setHex(skin.look.bare ?? 0x8b9099); bare.set([c.r, c.g, c.b, 0], i * 32 + 24); c.setHex(skin.look.dust ?? 0x14110f); bare.set([c.r, c.g, c.b, 0], i * 32 + 28); });
  const parts = float(table, 3, chunks.length), picture = skins.find(s => s.stuff.picture)?.stuff.picture || null, ear = hubs.find(h => h.x > 0) || HOME;
  return { geometry, parts, skins: bare, hub: new THREE.Vector2(ear.x, ear.y), picture, triangles: indices / 3, dispose() { geometry.dispose(); parts.dispose(); picture?.dispose(); skins.forEach(k => k.dispose()); } };
}

/**
 * Moves one vertex. `uApart` runs from 0, worn, to 1, gone; `uPop` lifts the plates off their seat just before.
 * Used by every pass that draws a mask, so that all of them agree to the last bit.
 */
export const POSE = `
uniform highp sampler2D uParts; uniform highp float uApart, uPop, uWhirl, uTime;
mat3 around(vec3 a, float t){ float s = sin(t), c = cos(t), k = 1. - c; return mat3(k*a.x*a.x + c, k*a.x*a.y + s*a.z, k*a.x*a.z - s*a.y, k*a.x*a.y - s*a.z, k*a.y*a.y + c, k*a.y*a.z + s*a.x, k*a.x*a.z + s*a.y, k*a.y*a.z - s*a.x, k*a.z*a.z + c); }
void pose(int id, inout vec3 p, inout vec3 n, out float go, out float order){
  vec4 a = texelFetch(uParts, ivec2(0, id), 0), b = texelFetch(uParts, ivec2(1, id), 0), c = texelFetch(uParts, ivec2(2, id), 0);
  go = 0.; order = c.w;
  float q = clamp((uApart - b.x)/.66, 0., 1.);
  if (b.y < .5) {
    if (uApart + uPop <= 0.) return;
    // Around the head like a sliding door, riding over its neighbours, then folding into the ear.
    float turn = a.w*(1. - pow(1. - q, 1.7)), s = sin(turn), k = cos(turn), away = smoothstep(.4, 1., q);
    vec3 r = p - vec3(0., 0., ${AXIS.toFixed(1)}); r.xz *= 1. + b.w*(uPop*.55 + 1.5*sin(q*3.14159))/max(length(r.xz), 20.);
    p = vec3(r.x*k + r.z*s, r.y, r.z*k - r.x*s + ${AXIS.toFixed(1)}); n = vec3(n.x*k + n.z*s, n.y, n.z*k - n.x*s);
    p = mix(p, c.xyz, away*away); go = q;
  } else if (b.y < 1.5) {
    // The ear hubs swallow the rest, then sink away themselves. Their blades never stop turning.
    if (b.w > 0.) { float s = sin(uWhirl*sign(c.x)), k = cos(uWhirl*sign(c.x)); vec2 d = p.xy - c.xy; p.xy = c.xy + vec2(d.x*k - d.y*s, d.x*s + d.y*k); n.xy = vec2(n.x*k - n.y*s, n.x*s + n.y*k); }
    float gone = smoothstep(.8, 1., uApart); p = c.xyz + (p - c.xyz)*(1. - gone)*(1. + .12*sin(clamp(uApart*1.25, 0., 1.)*3.14159)); p.z -= gone*24.; go = gone;
  } else {
    if (uApart + uPop <= 0.) return;
    float e = q*q*(1.7 - .7*q); mat3 spin = around(normalize(vec3(b.z - .5, fract(b.z*7.3) - .5, fract(b.z*3.7) - .3)), a.w*q*(.4 + q));
    p = a.xyz + spin*(p - a.xyz)*(1. - .4*q) + c.xyz*(uPop*b.w*.7 + e*200.) + vec3(sin(uTime*2. + b.z*40.)*5., 70.*q*b.z, 0.)*q; n = spin*n; go = q;
  }
}
/** A long lens. At rest every point lands exactly where it was modelled; only a turn shows the depth. */
vec3 rested(vec3 p){ return vec3((p.xy - vec2(0., 110.))*(1. - p.z/1700.) + vec2(0., 110.), p.z); }
vec3 seen(vec3 p){ return vec3((p.xy - vec2(0., 110.))/(1. - p.z/1700.) + vec2(0., 110.), p.z); }`;
