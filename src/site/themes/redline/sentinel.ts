/** Sentinel: the armoured face plate with twin eye slits. */
import { Mask, P, CX, disc, glow, group, light, paint, pair, plate, ring, shell, strip, surface, sym } from '../../hero/kit';

export default function build(): Mask {
  const s = surface([[180, 66, 66], [190, 90, 100], [230, 101, 128], [265, 103, 136], [320, 100, 138], [370, 85, 132], [410, 62, 122], [430, 40, 108], [440, 22, 90]], 2.3);
  const base = paint(0x0c0c10, { roughness: .5 }), steel = paint(0x2b2e38, { metalness: .85, roughness: .3 }), bright = paint(0x7c8294, { metalness: 1, roughness: .28 });
  const red = paint(0x9b0c18, { metalness: .6, roughness: .22 }), glass = paint(0x0c0305, { metalness: .2, roughness: .05, clearcoat: 1 }), lit = light(0xff1426, 2.4), soft = light(0xff1426, 1.1);
  const g = group(shell(s, base));
  const add = (shapes: P[][], material: typeof base, lift: number, bevel = 6) => shapes.forEach(o => g.add(plate(s, o, material, lift, 7, bevel)));

  add(pair([[552, 186], [592, 183], [626, 196], [642, 220], [648, 244], [604, 238], [570, 246], [552, 264]]), steel, 4, 7);
  add(pair([[570, 190], [592, 188], [618, 199], [628, 214], [590, 212], [566, 228]]), bright, 8, 4);
  add([sym([[549, 182], [563, 184], [557, 236], [549, 256]])], red, 11);
  add([sym([[549, 260], [564, 253], [598, 241], [650, 245], [655, 276], [628, 298], [580, 303], [560, 288], [549, 281]])], steel, 7, 4);
  add([sym([[549, 265], [566, 259], [598, 248], [644, 251], [647, 273], [624, 291], [583, 295], [563, 280], [549, 274]])], glass, 10, 9);
  add(pair([[566, 303], [582, 307], [628, 302], [649, 286], [647, 336], [632, 374], [608, 357], [584, 321], [568, 314]]), steel, 6, 8);
  add(pair([[612, 312], [642, 305], [640, 334], [628, 354], [614, 340]]), red, 10);
  add([sym([[549, 283], [557, 284], [566, 314], [549, 325]])], bright, 13);
  add(pair([[609, 366], [630, 381], [606, 414], [578, 434], [552, 438], [552, 411], [585, 400]]), steel, 6, 7);
  add([sym([[549, 323], [578, 327], [605, 361], [584, 397], [549, 408]])], base, 9, 10);
  add([sym([[549, 330], [574, 333], [595, 361], [578, 388], [549, 397]])], steel, 13, 7);
  for (let i = 0; i < 4; i++) { const y = 345 + i * 11, hw = 31 - Math.abs(i - 1.2) * 5; add([sym([[549, y], [549 + hw, y], [549 + hw - 4, y + 4.5], [549, y + 4.5]])], base, 15, 2); }

  pair([[568, 266], [601, 262], [638, 256], [630, 270], [594, 278], [574, 276]]).forEach(p => g.add(strip(s, p, lit, 1.5, 12, true)));
  pair([[578, 270], [622, 263]]).forEach(p => g.add(strip(s, p, lit, 3.4, 11)));
  pair([[574, 325], [603, 353], [620, 368]]).forEach(p => g.add(strip(s, p, lit, 1.4, 14)));
  pair([[601, 385], [582, 418], [562, 428]]).forEach(p => g.add(strip(s, p, soft, 1.2, 10)));
  pair([[566, 197], [562, 234]]).forEach(p => g.add(strip(s, p, soft, 1, 13)));
  g.add(strip(s, [[549, 190], [549, 244]], lit, 1.3, 13));

  [-1, 1].forEach(side => {
    const x = CX + side * 100;
    const hub = group(disc(x, 322, 92, 29, 20, steel), ring(x, 322, 103, 23, 3, bright), disc(x, 322, 100, 19, 12, base), ring(x, 322, 108, 14, 2, lit), disc(x, 322, 108, 9, 10, bright), glow(x, 322, 116, 90, 90, 0xff1426, .45));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; hub.add(disc(x + 26 * Math.cos(a), 322 + 26 * Math.sin(a), 103, 2.4, 5, bright, 10)); }
    g.add(hub);
  });
  const eyes = [glow(CX - 50, 266, 160, 120, 56, 0xff1426), glow(CX + 50, 266, 160, 120, 56, 0xff1426)];
  g.add(...eyes);
  return { group: g, update: t => { lit.emissiveIntensity = 2.2 + Math.sin(t * 2.4) * .35; } };
}
