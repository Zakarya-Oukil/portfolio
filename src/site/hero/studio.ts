/**
 * The film set around the mask: a paned window for a key light, tubes, a lamp overhead and behind, and a dim
 * room with far-off windows. It is painted once per theme into a panorama whose smaller copies are blurrier,
 * so polished parts reflect it sharply and rough ones softly, for the price of one look-up.
 */
import * as THREE from 'three';
import type { Film } from './film';

export interface SetColors { key: number; rim: number; cool: number; haze: number }

/** Directions towards each light: x right, y up, z towards the viewer. Shared with the portrait. */
export const TOWARDS = {
  key: new THREE.Vector3(-.52, .62, .72).normalize(),
  back: new THREE.Vector3(.2, .84, -.5).normalize()
};

const WIDE = 512, STEPS = 7;
/** Looks the room up. `uSpin`: how far it has turned sideways, and the sine and cosine of its tilt. */
export const ROOM = `
uniform sampler2D uRoom; uniform vec3 uSpin, uAround[6];
vec3 room(vec3 r, float rough){
  r.yz = vec2(r.y*uSpin.z - r.z*uSpin.y, r.y*uSpin.y + r.z*uSpin.z);
  return textureLod(uRoom, vec2(atan(r.x, r.z)*.15915494 + .5 + uSpin.x, asin(clamp(r.y, -1., 1.))*.31830989 + .5), rough*${(STEPS - 1).toFixed(1)}).rgb;
}`;

/** Panels: where, how big, how bright. */
const PANELS: { at: [number, number, number]; w: number; h: number; of: keyof SetColors; power: number; turn?: number; panes?: boolean }[] = [
  { at: [-.52, .62, .72], w: .51, h: .43, of: 'key', power: 8, panes: true },
  { at: [.34, .8, .5], w: 1.1, h: .055, of: 'key', power: 7, turn: -.06 },      // a strip light over the camera: one clean line along every dome
  { at: [5.4, 1.2, 3.1], w: .044, h: .72, of: 'cool', power: 7, turn: .12 },
  { at: [-5.6, -.4, .6], w: .06, h: .74, of: 'rim', power: 2.6, turn: -.1 },
  { at: [.8, 5.6, -2.6], w: 1.03, h: .24, of: 'rim', power: 7 },
  { at: [0, -4.6, 3.4], w: 1.04, h: .26, of: 'haze', power: .16 },
  { at: [2.2, .2, 6], w: .68, h: .47, of: 'key', power: .3 },
  { at: [-1.4, -1.2, 6.4], w: .075, h: .39, of: 'key', power: 1.6, turn: .25 }
];
const PAINT = `
uniform vec3 uAt[8], uAlong[8], uUp[8], uGlow[8]; uniform vec2 uHalf[8]; uniform vec3 uHaze, uTop, uRim, uCool, uKeyTint; uniform float uRough;
varying vec2 vUv;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float step2(float t){ return .5 + .5*t/sqrt(1. + t*t); }
float box(float x, float half2, float w){ return step2((x + half2)/w) - step2((x - half2)/w); }
void main(){
  float a = (vUv.x - .5)*6.2831853, y = (vUv.y - .5)*3.1415927; vec3 d = vec3(sin(a)*cos(y), sin(y), cos(a)*cos(y));
  float w = .006 + 1.15*uRough*uRough;
  float h = exp(-abs(d.y)*mix(5., 1.6, uRough));
  vec3 col = uHaze*h*(1. + .6*(1. - uRough)*sin(d.x*9.)*sin(d.z*7.)) + uTop*smoothstep(-.2*uRough, 1., d.y) + .002;
  for (int i = 0; i < 8; i++) {
    float f = dot(d, uAt[i]); if (f < .02) continue;
    vec2 p = vec2(dot(d, uAlong[i]), dot(d, uUp[i]))/f; float lit = box(p.x, uHalf[i].x, w)*box(p.y, uHalf[i].y, w);
    if (i == 0) { vec2 bar = abs(fract(vec2((p.x/uHalf[i].x + 1.)*1.5, (p.y/uHalf[i].y + 1.))) - .5); lit *= 1. - exp(-uRough*26.)*smoothstep(.455, .475, max(bar.x, bar.y)); lit *= .8 + .4*smoothstep(-.2, .2, p.y); }
    col += uGlow[i]*lit*smoothstep(.02, .3, f);
  }
  // Far off: small windows and signs. Tiny, but they are what makes a reflection look like a place.
  vec2 cell = vUv*vec2(56., 30.), id = floor(cell), in2 = fract(cell) - .5; float pick = hash(id + 3.);
  if (pick > .93 && d.y > -.25 && d.y < .6) { float tone = hash(id + 9.); vec2 size = vec2(.1 + .3*hash(id + 1.), .1 + .34*hash(id + 5.)); col += (tone < .35 ? uRim : tone < .6 ? uCool : uKeyTint)*(1. + 4.*hash(id + 7.))*step(abs(in2.x), size.x)*step(abs(in2.y), size.y)*exp(-uRough*30.); }
  gl_FragColor = vec4(col, 1.);
}`;

export function createRoom(film: Film) {
  const target = new THREE.WebGLRenderTarget(WIDE, WIDE / 2, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  // One smaller copy per step of roughness, each painted on its own rather than averaged down.
  target.texture.mipmaps = Array.from({ length: STEPS }, (_, i) => ({ width: WIDE >> i, height: WIDE >> (i + 1) })) as never;
  const list = PANELS.map(p => { const at = new THREE.Vector3(...p.at).normalize(), up = new THREE.Vector3(0, 1, 0), along = new THREE.Vector3().crossVectors(up, at).normalize(); up.crossVectors(at, along); return { ...p, dir: at, along: along.clone().applyAxisAngle(at, p.turn || 0), up: up.applyAxisAngle(at, p.turn || 0) }; });
  const color = () => ({ value: new THREE.Color() });
  const paint = film.shader(PAINT, { uAt: { value: list.map(p => p.dir) }, uAlong: { value: list.map(p => p.along) }, uUp: { value: list.map(p => p.up) }, uHalf: { value: list.map(p => new THREE.Vector2(p.w / 2, p.h / 2)) }, uGlow: { value: list.map(() => new THREE.Color()) }, uHaze: color(), uTop: color(), uRim: color(), uCool: color(), uKeyTint: color(), uRough: { value: 0 } });
  return {
    texture: target.texture,
    /** Lights the room in a theme's colours, and works out what reaches a matte surface from each of six sides. */
    paint(colors: SetColors, around: THREE.Color[]) {
      const u = paint.uniforms, tint = (hex: number, power: number) => new THREE.Color(hex).multiplyScalar(power);
      list.forEach((p, i) => u.uGlow.value[i].copy(tint(colors[p.of], p.power)));
      u.uHaze.value.copy(tint(colors.haze, .03)); u.uTop.value.copy(tint(colors.key, .03)); u.uRim.value.setHex(colors.rim); u.uCool.value.setHex(colors.cool); u.uKeyTint.value.setHex(colors.key);
      for (let i = 0; i < STEPS; i++) { u.uRough.value = i / (STEPS - 1); film.pass(paint, target, i); }
      [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach((d, i) => {
        around[i].copy(tint(colors.key, d[1] > 0 ? .03 : .012)).add(tint(colors.haze, .02));
        list.forEach((p, k) => around[i].add((u.uGlow.value[k] as THREE.Color).clone().multiplyScalar(p.w * p.h / Math.PI * Math.max(0, p.dir.x * d[0] + p.dir.y * d[1] + p.dir.z * d[2]))));
      });
    },
    dispose() { target.dispose(); }
  };
}
