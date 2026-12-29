/** Sentinel: an armoured face plate with twin eye slits, a slatted respirator and turbine hubs at the ears. */
import type { Material } from 'three';
import { Mask, P, CX, carbon, glass as visor, group, hub, lacquer, light, metal, mirror, pair, plate, rubber, satin, screws, shell, strip, surface, sym } from '../../hero/kit';

export default function build(): Mask {
  const s = surface([[176, 60, 58], [188, 90, 98], [230, 101, 128], [265, 103, 136], [320, 100, 138], [370, 85, 132], [410, 62, 122], [430, 40, 108], [440, 22, 90]], 2.3);
  const base = carbon(), armour = satin(0x1b1e24, { wear: 1 }), bright = metal(0x9298a3, .3), red = lacquer(0x7d060e, { wear: .9, bare: 0xb9bec6 }), glass = visor(0x050102), seal = rubber(), lit = light(0xff1a0c, 6, { kind: 'breathe', speed: 2.4, depth: .13 }), soft = light(0xff1a0c, 2.6);
  const eye = light(0xff1a0c, 7, { eye: true }), under = light(0xff1a0c, 2.8, { eye: true });
  const g = group(shell(s, base));
  const add = (shapes: P[][], material: Material, lift: number, bevel = 6, thick = 8) => shapes.forEach(o => g.add(plate(s, o, material, lift, thick, bevel)));

  // Brow: a padded rim closes the top, then two layers of armour either side of a red keel.
  add([sym([[549, 166], [584, 168], [622, 180], [644, 200], [652, 226], [644, 214], [618, 196], [582, 186], [549, 184]])], seal, 5, 7, 20);
  add(pair([[555, 188], [592, 187], [624, 200], [641, 221], [648, 243], [604, 238], [572, 245], [555, 262]]), armour, 5, 6, 10);
  add(pair([[571, 194], [593, 193], [616, 203], [628, 218], [592, 214], [569, 229]]), bright, 9, 4);
  add([sym([[549, 176], [560, 180], [556, 236], [549, 258]])], red, 13, 5, 14);
  g.add(strip(s, [[549, 192], [549, 238]], soft, 1.1, 13.4));

  // Eyes: one smoked visor in a machined frame, with a tube of light burning behind each side.
  add([sym([[549, 259], [564, 252], [598, 241], [650, 245], [655, 277], [628, 299], [580, 304], [560, 289], [549, 282]])], armour, 7, 5, 10);
  add([sym([[549, 265], [566, 259], [598, 248], [645, 251], [648, 273], [624, 291], [583, 295], [563, 280], [549, 275]])], glass, 9.4, 3, 5);
  pair([[571, 271], [600, 265], [636, 259]]).forEach(p => g.add(strip(s, p, eye, 1.7, 10)));
  pair([[584, 283], [612, 281], [628, 275]]).forEach(p => g.add(strip(s, p, under, .9, 10)));

  // Cheeks, nose and jaw.
  add(pair([[566, 304], [582, 308], [628, 303], [649, 287], [647, 336], [633, 374], [609, 358], [585, 322], [568, 315]]), armour, 7, 7, 10);
  add(pair([[614, 314], [641, 306], [639, 334], [628, 352], [615, 340]]), red, 11, 4);
  add([sym([[549, 284], [557, 285], [565, 314], [549, 324]])], bright, 14, 4, 12);
  add(pair([[611, 366], [631, 381], [607, 414], [579, 434], [552, 440], [552, 413], [586, 401]]), armour, 7, 6, 10);
  pair([[578, 327], [604, 354], [621, 368]]).forEach(p => g.add(strip(s, p, lit, 1.1, 12)));
  pair([[600, 387], [582, 418], [562, 428]]).forEach(p => g.add(strip(s, p, soft, .9, 8.6)));

  // Respirator: a rubber gasket, a steel frame and five angled slats over the dark.
  add([sym([[549, 325], [578, 329], [604, 361], [584, 397], [549, 408]])], seal, 9, 7, 14);
  add([sym([[549, 330], [574, 334], [596, 361], [579, 389], [549, 398]])], armour, 13, 6, 10);
  add([sym([[549, 337], [571, 340], [588, 361], [574, 383], [549, 391]])], visor(0x020202, { smudge: .8 }), 13.6, 2, 4);
  for (let i = 0; i < 5; i++) { const y = 342 + i * 9.6, w = 21 + 15 * (1 - Math.abs(i - 2) / 2.4); add([sym([[549, y], [549 + w, y + 1.4], [549 + w - 2.4, y + 6], [549, y + 5]])], bright, 16.4 - Math.abs(i - 2) * .4, 2.4, 5); }

  g.add(...screws(s, [...pair([[637, 236], [581, 238], [640, 294], [626, 362], [584, 314], [621, 386], [566, 430]]).flat()], bright, visor(0x010101), 2.3, 8.2));
  [-1, 1].forEach(side => g.add(hub(CX + side * 101, 322, 70, 27, { body: armour, rim: bright, dark: base, lamp: lit })));

  return {
    group: g,
    marks: c => {
      const line = (color: string, width: number, ...paths: P[][]) => { c.strokeStyle = color; c.lineWidth = width; paths.forEach(p => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }); };
      const both = (...paths: P[][]) => paths.flatMap(p => [p, mirror(p)]);
      line('#00f', 1.1, ...both([[600, 188], [604, 200], [640, 222]], [[575, 309], [590, 318], [607, 344], [631, 366]], [[602, 392], [592, 412], [574, 424], [553, 428]], [[646, 300], [628, 308], [604, 312]], [[560, 207], [560, 250]]));
      c.fillStyle = '#f00'; c.font = '700 8.5px "JetBrains Mono Variable", monospace'; c.textBaseline = 'middle';
      c.save(); c.translate(474, 351); c.rotate(.62); c.fillText('SN-01', -14, 0); c.restore();
      c.font = '600 4.4px "JetBrains Mono Variable", monospace';
      c.save(); c.translate(618, 402); c.rotate(-.86); c.fillText('BLUE / RED', -13, -3); c.fillText('ALGIERS', -13, 3); c.restore();
      for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(603 + i * 7, 231 + i * .9); c.lineTo(606.5 + i * 7, 231.4 + i * .9); c.lineTo(603.5 + i * 7, 237 + i * .9); c.lineTo(600 + i * 7, 236.6 + i * .9); c.fill(); }
      c.fillStyle = '#0f0'; c.fillRect(463, 229, 22, 1.8); c.fillRect(463, 232.6, 13, 1.2);
    }
  };
}
