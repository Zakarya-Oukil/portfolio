/** Relay: a gloss black dome with LED-matrix eyes behind the glass, two vented fins, a steel jaw and trailing cables. */
import * as THREE from 'three';
import { Mask, P, Slice, CX, at, disc, folded, glass, group, hub, inside, lacquer, light, metal, mirror, pair, plate, ring, rubber as hoseRubber, satin, screws, shell, strip, surface, sym } from '../../hero/kit';

/** Ribbed hose. */
function hose(path: THREE.Curve<THREE.Vector3>, radius: number, material: THREE.Material): THREE.Mesh {
  const rings = 180, sides = 10, geometry = new THREE.TubeGeometry(path, rings, radius, sides), p = geometry.attributes.position, centre = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    path.getPointAt(i / rings, centre);
    for (let j = 0; j <= sides; j++) { const k = i * (sides + 1) + j; v.fromBufferAttribute(p, k).sub(centre).multiplyScalar(i % 3 ? 1 : .74).add(centre); p.setXYZ(k, v.x, v.y, v.z); }
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

/** A true half-ellipse over the crown, easing into a narrower chin. */
const DOME: Slice[] = [
  ...[1, .97, .9, .78, .62, .42, .2, 0].map(k => { const r = Math.max(.12, Math.sqrt(1 - k * k)); return [278 - 176 * k, 121 * r, 146 * r] as Slice; }),
  [330, 118, 146], [378, 107, 138], [416, 86, 124], [446, 60, 106], [460, 42, 90], [468, 18, 66]
];

export default function build(): Mask {
  const s = surface(DOME, 2.06);
  const gloss = lacquer(0x030405, { wear: .3, smudge: .45 }), matte = satin(0x14171d), steel = metal(0xa9b0bb, .28), gun = metal(0x666d79, .36), rubber = hoseRubber();
  const pit = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }), lit = light(0x1684ff, 5), dark = glass(0x010101);
  const g = group(shell(s, gloss));
  const add = (o: P[], material: THREE.Material, lift: number, bevel = 5, thick = 8) => g.add(plate(s, o, material, lift, thick, bevel));

  // Fins: three stacked layers folded along a spine. Every part is laid on the same fold, so nothing floats.
  const fold = folded(y => 58 + (y - 64) * .035, 122, .3, .62);
  // The bases stop above the eyes.
  const short = (o: P[]): P[] => o.map(([x, y]) => [x, 64 + (y - 64) * .8]);
  const onFold = (o: P[], material: THREE.Material, lift: number, bevel = 2, thick = 4) => pair(short(o)).forEach(p => g.add(plate(fold, p, material, lift, thick, bevel)));
  onFold([[572, 226], [577, 142], [598, 64], [626, 88], [650, 136], [659, 198], [642, 244], [612, 274]], matte, 0, 5, 18);
  onFold([[584, 178], [586, 144], [600, 84], [620, 100], [638, 140], [645, 182], [612, 190]], gun, 5, 3, 7);
  onFold([[589, 170], [591, 146], [602, 95], [617, 106], [632, 142], [638, 174], [612, 181]], matte, 9, 3, 6);
  for (let i = 0; i < 5; i++) { const y = 118 + i * 12; onFold([[599 - i, y], [619 + i * 3, y + 7], [619 + i * 3, y + 11], [599 - i, y + 4]], pit, 10.5, .5, 1); }
  onFold([[580, 192], [612, 202], [650, 194], [640, 232], [612, 258], [588, 226]], steel, 7, 4, 10);
  onFold([[592, 204], [612, 211], [638, 206], [630, 228], [612, 243], [598, 224]], matte, 12, 3, 6);
  pair(short([[630, 90], [653, 138], [662, 198], [645, 246]])).forEach(o => g.add(strip(fold, o, lit, 1, 1)));
  [-1, 1].forEach(side => short([[587, 202], [644, 203], [612, 251]]).forEach(([x, y]) => { const px = CX + side * (x - CX); g.add(disc(px, y, fold.z(px, y) + 12, 3, 5, gun, 6)); }));

  // Lower face: a muzzle that starts right under the glass, with a lit seam where the two meet.
  add(sym([[549, 344], [574, 338], [604, 346], [622, 378], [612, 424], [586, 454], [549, 464]]), matte, 10, 8, 18);
  add(sym([[549, 366], [580, 360], [602, 374], [594, 414], [576, 430], [549, 434]]), gun, 17, 4, 9);
  add(sym([[549, 373], [577, 368], [593, 378], [586, 410], [572, 423], [549, 426]]), pit, 18.5, .5, 2);
  for (let i = -4; i <= 4; i++) g.add(strip(s, [[CX + i * 8.6, 376 + Math.abs(i)], [CX + i * 7, 420 - Math.abs(i) * 1.6]], i % 2 ? gun : lit, i % 2 ? 1.7 : 1.1, 19));
  g.add(strip(s, [[656, 300], [628, 326], [576, 330], [CX, 337], [CX * 2 - 576, 330], [CX * 2 - 628, 326], [CX * 2 - 656, 300]], lit, 1, 5));
  pair([[612, 338], [640, 326], [664, 306], [664, 348], [654, 392], [630, 430], [604, 448], [620, 416], [630, 378]]).forEach(o => add(o, gun, 9, 5, 16));
  pair([[624, 342], [644, 334], [657, 322], [657, 350], [651, 372], [637, 372]]).forEach(o => add(o, steel, 16, 4, 9));
  pair([[640, 382], [649, 382], [642, 402], [626, 424], [613, 434], [626, 414]]).forEach(o => add(o, steel, 16, 4, 9));
  pair([[634, 377], [652, 377]]).forEach(o => g.add(strip(s, o, lit, 1, 13)));
  g.add(...screws(s, [...pair([[654, 316], [646, 386], [612, 440], [558, 352], [600, 356], [608, 416], [556, 458]]).flat()], steel, dark, 2.2, 13));
  [-1, 1].forEach(side => {
    const x = CX + side * 74, z = s.z(x, 398) + 20;
    g.add(disc(x, 398, z, 13, 8, gun, 24), ring(x, 398, z + 4, 11, 2, steel, 36), disc(x, 398, z + 3.5, 8.5, 2, pit, 24), disc(x, 398, z + 5, 3, 4, steel, 6));
    for (let i = 0; i < 7; i++) {
      const vane = new THREE.Mesh(new THREE.BoxGeometry(7, 1.8, 2), steel), a = i / 7 * Math.PI * 2;
      vane.position.copy(at(x + 6 * Math.cos(a), 398 + 6 * Math.sin(a), z + 5)); vane.rotation.set(.5, 0, -a + .4); g.add(vane);
    }
  });

  // LED eyes: every dot is its own lamp, so the pattern can blink and shimmer.
  const eye: P[] = [[575, 279], [600, 264], [630, 248], [658, 234], [658, 254], [642, 274], [616, 287], [588, 289]];
  const dots: P[] = [];
  for (let row = 0; row < 20; row++) for (let col = 0; col < 24; col++) {
    const p: P = [CX + 18 + col * 5.2 + (row % 2) * 2.6, 220 + row * 4.6];
    if (inside(p, eye)) dots.push(p);
  }
  pair(eye).forEach(o => add(o, glass(0x010204), 1.6, 1.5, 3));
  const all = [...dots, ...dots.map(([x, y]) => [2 * CX - x, y] as P)];
  const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(1.6, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), all.length);
  const place = new THREE.Object3D(), tint = new THREE.Color();
  all.forEach(([x, y], i) => { place.position.copy(at(x, y, s.z(x, y) + 2.6)); place.updateMatrix(); leds.setMatrixAt(i, place.matrix); leds.setColorAt(i, tint.setRGB(.2, 1.4, 4)); });
  leds.frustumCulled = false;
  g.add(leds);

  [-1, 1].forEach(side => {
    // Rear blades, side hub and its light ring.
    const wing: P[] = [[646, 268], [686, 230], [734, 142], [726, 222], [702, 274], [654, 304]], rib: P[] = [[664, 268], [690, 240], [722, 178], [715, 222], [695, 262], [664, 284]];
    const swept = folded(y => 134 + (240 - y) * .42, 48, .25, .5);
    g.add(plate(swept, side > 0 ? wing : mirror(wing), matte, 0, 12, 4), plate(swept, side > 0 ? rib : mirror(rib), gun, 4, 5, 3));
    const x = CX + side * 115;
    g.add(hub(x, 330, 66, 25, { body: matte, rim: steel, dark, lamp: lit }));
    // Cables: out of the back of the dome, slack past the shoulder, and back up into the neck.
    for (let i = 0; i < 4; i++) {
      const out = 132 + i * 11;
      const path = new THREE.CatmullRomCurve3([
        at(CX + side * 80, 200 + i * 16, -20), at(CX + side * (out - 6), 232 + i * 14, -40), at(CX + side * (out + 4), 320 + i * 8, -50),
        at(CX + side * (out - 22), 404 + i * 9, -34), at(CX + side * (74 + i * 4), 440 + i * 6, 0), at(CX + side * 30, 418, 40)
      ]);
      g.add(hose(path, 4.8, rubber));
      [.16, .7].forEach(u => {
        const clamp = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 6, 14), i % 2 ? gun : lit);
        clamp.position.copy(path.getPointAt(u));
        clamp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), path.getTangentAt(u));
        g.add(clamp);
      });
    }
  });

  return {
    group: g,
    marks: c => {
      const line = (width: number, paths: P[][]) => { c.strokeStyle = '#00f'; c.lineWidth = width; paths.forEach(p => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }); };
      const both = (...paths: P[][]) => paths.flatMap(p => [p, mirror(p)]);
      line(1.1, both([[620, 352], [634, 380], [624, 418], [606, 440]], [[566, 344], [566, 362]], [[660, 330], [646, 330]]));
      c.fillStyle = '#f00'; c.textBaseline = 'middle'; c.font = '700 6.4px "JetBrains Mono Variable", monospace';
      c.save(); c.translate(CX, 443); c.fillText('RL-03', -10, 0); c.restore();
      c.font = '600 4px "JetBrains Mono Variable", monospace';
      c.save(); c.translate(652, 362); c.rotate(1.38); c.fillText('LINK 05', -9, 0); c.restore();
      c.save(); c.translate(446, 362); c.rotate(-1.38); c.fillText('KEEP DRY', -9, 0); c.restore();
      c.fillStyle = '#0f0'; c.fillRect(CX - 10, 449, 20, 1.3);
    },
    update: t => {
      // A bright band sweeps across the dots, and the eyes blink shut from the edges now and then.
      const beat = t % 5.2, lid = beat < .28 ? Math.sin(beat / .28 * Math.PI) : 0;
      all.forEach(([x, y], i) => {
        const wave = Math.pow(.5 + .5 * Math.sin(Math.abs(x - CX) * .055 - t * 2.6), 6);
        const open = Math.abs(y - 262) / 32 < 1 - lid ? 1 : .06;
        leds.setColorAt(i, tint.setRGB(.05 + wave * .5, .36 + wave * .5, 1).multiplyScalar((2.4 + wave * 4) * open));
      });
      leds.instanceColor!.needsUpdate = true;
      lit.emissiveIntensity = 5 + Math.sin(t * 2.2) * .7;
    }
  };
}
