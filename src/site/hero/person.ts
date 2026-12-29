/**
 * The portrait in three dimensions. Each layer of the photo is laid over a modelled surface: shoulders and
 * neck, a head with a nose, brows and ears, and the glasses in front of it. At rest the picture that comes
 * out is the photo itself; light is only added for what a turn of the head changes.
 */
import * as THREE from 'three';
import { CX, LAYERS, LAYER_NAMES, LayerName, PIVOT, layerUrl } from './layers';
import { picture } from './offpage';
import type { Shared } from './finish';

type Row = [y: number, ...values: number[]];
const between = (rows: Row[], y: number, i: number) => {
  if (y <= rows[0][0]) return rows[0][i];
  for (let k = 1; k < rows.length; k++) if (y <= rows[k][0]) { const t = (y - rows[k - 1][0]) / (rows[k][0] - rows[k - 1][0]), s = t * t * (3 - 2 * t); return rows[k - 1][i] + (rows[k][i] - rows[k - 1][i]) * s; }
  return rows[rows.length - 1][i];
};
const hill = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
const round = (u: number, p: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(u)), p)), 1 / p);
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The head, row by row, measured on the photo: height, left edge, right edge (without the ears), how far the front stands out. */
const HEAD: Row[] = [
  [112, 512, 556, 6], [120, 504, 566, 26], [130, 488, 590, 50], [145, 470, 616, 76], [160, 460, 634, 92], [180, 446, 648, 104], [205, 440, 655, 110], [235, 445, 654, 115],
  [262, 454, 646, 112], [290, 457, 641, 112], [320, 458, 639, 114], [346, 461, 635, 115], [366, 466, 629, 114], [383, 471, 621, 113], [398, 482, 611, 111], [412, 498, 597, 105], [422, 512, 581, 95], [430, 531, 562, 78], [438, 545, 551, 58]
];
export function headDepth(x: number, y: number): number {
  const l = between(HEAD, y, 1), r = between(HEAD, y, 2), u = (x - (l + r) / 2) / ((r - l) / 2 + 3), z = between(HEAD, y, 3) * round(u, 2.25);
  const nose = 9 * hill(x, y, 549, 282, 11, 26) + 19 * hill(x, y, 549, 311, 14, 13) + 8 * (hill(x, y, 534, 315, 8, 8) + hill(x, y, 565, 315, 8, 8));
  const brow = 5 * (hill(x, y, 508, 243, 30, 9) + hill(x, y, 592, 243, 30, 9)) - 9 * (hill(x, y, 508, 266, 25, 13) + hill(x, y, 592, 265, 25, 13)) + 4 * (hill(x, y, 508, 267, 13, 8) + hill(x, y, 592, 266, 13, 8));
  const cheek = 5 * (hill(x, y, 489, 306, 24, 20) + hill(x, y, 610, 304, 24, 20)), mouth = 6 * hill(x, y, 548, 345, 28, 13) - 3 * hill(x, y, 548, 366, 24, 6) + 7 * hill(x, y, 548, 398, 28, 16);
  // Ears stand a little proud of the side of the head.
  const ear = ease(286, 296, y) * (1 - ease(352, 364, y)) * ease(82, 92, Math.abs(x - CX)) * 9;
  return z + (nose + brow + cheek + mouth) * ease(0, .35, 1 - Math.abs(u)) + ear;
}
/** Shoulders and chest: height, left edge, right edge, how far the front stands out. */
const BODY: Row[] = [[326, 466, 623, 58], [400, 467, 621, 58], [424, 460, 624, 60], [441, 446, 630, 62], [470, 372, 660, 64], [510, 292, 736, 68], [560, 268, 792, 74], [640, 246, 810, 80], [720, 226, 824, 84]];
const bodyDepth = (x: number, y: number) => {
  const l = between(BODY, y, 1), r = between(BODY, y, 2), u = (x - (l + r) / 2) / ((r - l) / 2 + 2);
  return between(BODY, y, 3) * round(u, 2.5) - 10 * hill(x, y, 543, 470, 34, 44) + 5 * (hill(x, y, 462, 500, 26, 40) + hill(x, y, 626, 505, 24, 44));
};
/** The frame bridges the nose and wraps back towards the temples, where it meets the head. */
const glassesDepth = (x: number, y: number) => { const a = Math.abs(x - 548); return THREE.MathUtils.lerp(123 - 26 * Math.pow(a / 84, 2.6), headDepth(x, y) + 3, ease(70, 86, a)); };

const VERT = `
uniform mat4 uHead; uniform mat3 uBody; uniform float uBreath, uKind;
varying vec2 vUv, vRest; varying vec3 vWas, vNow;
vec3 rested(vec3 p){ return vec3((p.xy - vec2(0., 110.))*(1. - p.z/1700.) + vec2(0., 110.), p.z); }
vec3 seen(vec3 p){ return vec3((p.xy - vec2(0., 110.))/(1. - p.z/1700.) + vec2(0., 110.), p.z); }
void main(){
  vUv = uv; vRest = position.xy; vWas = normal; vec3 p = rested(position);
  if (uKind > .5) { p = (uHead*vec4(p, 1.)).xyz; vNow = mat3(uHead)*normal; }
  else { p = uBody*p; p.y += uBreath*smoothstep(-330., -40., position.y); vNow = uBody*normal; }
  gl_Position = projectionMatrix*viewMatrix*vec4(seen(p), 1.); gl_Position.z = .9999;      // always behind the mask
}`;
const FRAG = `
uniform sampler2D uPhoto, uHeat, uSpill; uniform vec2 uSize, uLook; uniform vec4 uRestBox; uniform vec3 uBack, uKeyAt, uBackAt, uTone, uKey;
uniform float uKind, uTuck, uWorn, uPower, uLights, uShow, uExposure, uSeam, uFoot; uniform vec3 uEdge;
varying vec2 vUv, vRest; varying vec3 vWas, vNow;
vec3 linear(vec3 c){ return mix(c/12.92, pow((c + .055)/1.055, vec3(2.4)), step(.04045, c)); }
void main(){
  vec4 c = texture2D(uPhoto, vUv); if (c.a < .004) discard;
  vec2 src = vec2(vRest.x + ${PIVOT.x.toFixed(1)}, ${PIVOT.y.toFixed(1)} - vRest.y);
  vec3 photo = linear(c.rgb/c.a); float alpha = c.a;
  float open = 0., worn = uWorn;
  if (uWorn > 0.) { open = smoothstep(.25, .65, texture2D(uHeat, vec2(gl_FragCoord.x/uSize.x, 1. - gl_FragCoord.y/uSize.y)).r*2.); worn *= 1. - open; }

  // The photo already has its light in it: only the difference a turn makes is added.
  vec3 was = normalize(vWas), n = normalize(vNow);
  float turned = clamp((.5 + .5*max(dot(n, uKeyAt), 0.))/(.5 + .5*max(dot(was, uKeyAt), 0.)), .62, 1.5);
  float body = 1. - step(.5, uKind), fall = mix(1., mix(1., .1, smoothstep(505., 716., src.y))*mix(1., .55, smoothstep(120., 290., abs(src.x - 543.))), body);
  float lum = dot(photo, vec3(.2126, .7152, .0722));

  // The mask overhangs the skin, neck and collar: it takes their light, and gives back its own.
  vec2 at = (vRest - uRestBox.xy)/uRestBox.zw;
  vec4 here = vec4(0.), above = vec4(0.);
  if (worn > 0.) { here = texture2D(uSpill, at); above = texture2D(uSpill, at + vec2(-.006, .05)); }
  float shade = 1. - .78*smoothstep(.04, .72, max(here.a, above.a))*worn; shade *= 1. - .5*smoothstep(.02, .55, here.a)*worn;
  vec3 glow = (here.rgb*.6 + above.rgb*.7)*uPower*worn;

  // House lights down, the set's colour creeps in; up, it is daylight again.
  // The mask holds the stage while it is on; without it the light comes up on the face, and a little on the shirt.
  vec3 light = mix(uTone, vec3(1.), .93)*uExposure*mix(1. + .16*uShow, .66 + .22*uShow, body)*turned*fall*shade;
  vec3 col = photo*light*uLights;
  // A lamp stands behind. It wraps softly around the hair and shoulders; there is no outline.
  float edge = 1. - clamp(n.z, 0., 1.), wrap = edge*mix(edge, 1., .22)*clamp(dot(n, uBackAt)*.75 + .4, 0., 1.);
  col += uBack*wrap*(photo*.95 + .012*(1. - body))*mix(1., shade, .5)*mix(1., fall, .6)*uLights*mix(.42, 1., 1. - body);
  col += photo*glow*3.4 + glow*.02*body + uEdge*photo*uSeam*worn*(1. - body)*1.2;

  if (uKind > 1.5) {
    // Lenses are clear until the head turns; then a window slides across them.
    float lens = smoothstep(.02, .05, c.a)*(1. - smoothstep(.12, .5, c.a)), s = vUv.x*1.5 + (1. - vUv.y)*.5 - 1. + uLook.x*5.2 + uLook.y*2.;
    float pane = smoothstep(-.26, -.2, s)*smoothstep(.2, .14, s)*(1. - .85*smoothstep(.02, .035, .035 - abs(s + .02)));
    float move = smoothstep(.03, .16, abs(uLook.x)); col = mix(col, vec3(0.), lens); alpha = mix(alpha, 0., lens);
    gl_FragColor = vec4(col*alpha + uKey*lens*pane*move*.1*uLights*(1. - worn*.9), alpha); return;
  }
  if (uKind > .5) {
    // Behind a mask slimmer than the head the ears are tucked away.
    float ear = smoothstep(272., 282., src.y)*(1. - smoothstep(364., 372., src.y))*smoothstep(0., 5., abs(src.x - 549.) - mix(92., 78., smoothstep(325., 365., src.y)));
    alpha *= 1. - uTuck*ear*worn;
  } else alpha *= mix(1., smoothstep(716., 640., src.y), uFoot);
  gl_FragColor = vec4(col*alpha, alpha);
}`;

export function createPerson(shared: Shared, uFoot: THREE.IUniform<number>, anisotropy: number) {
  // Kept as painted, transparency already multiplied in: the shader does its own conversion.
  const photos = LAYER_NAMES.map(() => { const t = new THREE.Texture(); t.flipY = false; t.anisotropy = anisotropy; return t; });
  const color = () => ({ value: new THREE.Color() });
  const uniforms = {
    uHead: shared.uHead, uBody: { value: new THREE.Matrix3() }, uBreath: { value: 0 }, uLook: { value: new THREE.Vector2() }, uHeat: shared.uHeat, uSize: shared.uSize, uSpill: shared.uSpill, uRestBox: shared.uRestBox,
    uBack: shared.uBack, uKey: shared.uKey, uKeyAt: shared.uKeyAt, uBackAt: shared.uBackAt, uEdge: shared.uEdge, uSeam: shared.uSeam, uTone: color(), uTuck: { value: 0 }, uWorn: shared.uWorn, uPower: shared.uPower, uLights: { value: 1 }, uShow: { value: 0 }, uExposure: { value: 1.3 }, uFoot
  };
  const depths: Record<LayerName, [(x: number, y: number) => number, number, number]> = { body: [bodyDepth, 24, 16], head: [headDepth, 44, 58], glasses: [glassesDepth, 48, 4] };
  const group = new THREE.Group(), made: { dispose(): void }[] = [...photos];
  LAYER_NAMES.forEach((name, i) => {
    const [x, y, w, h] = LAYERS[name], [depth, cols, rows] = depths[name], geometry = new THREE.PlaneGeometry(w, h, cols, rows), P = geometry.getAttribute('position'), N = geometry.getAttribute('normal'), U = geometry.getAttribute('uv');
    for (let k = 0; k < P.count; k++) {
      const px = P.getX(k) + x + w / 2, py = y + h / 2 - P.getY(k), z = depth(px, py), dx = (depth(px + 2, py) - depth(px - 2, py)) / 4, dy = (depth(px, py + 2) - depth(px, py - 2)) / 4, l = Math.hypot(dx, dy, 1);
      P.setXYZ(k, px - PIVOT.x, PIVOT.y - py, z); N.setXYZ(k, -dx / l, dy / l, 1 / l); U.setY(k, 1 - U.getY(k));
    }
    const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...uniforms, uPhoto: { value: photos[i] }, uKind: { value: i } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false; mesh.renderOrder = 3 + i; group.add(mesh); made.push(geometry, material);
  });
  return {
    group, uniforms, materials: group.children.map(m => (m as THREE.Mesh).material as THREE.Material),
    /** Puts the photos on. */
    async load() {
      const images = await Promise.all(LAYER_NAMES.map(name => picture(layerUrl(name))));
      images.forEach((image, i) => { photos[i].image = image as unknown as HTMLImageElement; photos[i].needsUpdate = true; });
      return Object.fromEntries(LAYER_NAMES.map((name, i) => [name, images[i]])) as Record<LayerName, ImageBitmap>;
    },
    dispose() { made.forEach(m => m.dispose()); }
  };
}
