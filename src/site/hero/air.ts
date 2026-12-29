/** What floats in the light: dust everywhere, and rain, ash or embers depending on the theme. All motion happens on the GPU. */
import * as THREE from 'three';
import { TONE } from './film';
import { dice } from './surfaces';

export type Air = 'ash' | 'rain' | 'embers';
/** What drifts in front is drawn straight onto the finished picture, so it brings its own exposure, and fades out with the edges of the sharp canvas. */
const OUT = `
#ifdef SCREEN
  ${TONE}
  uniform vec4 uCrop;
  float inside(){ if (uCrop.x < 1.) return 1.; vec2 u = gl_FragCoord.xy/uCrop.xy, e = min(u, 1. - u); return smoothstep(0., .04, e.x)*mix(smoothstep(0., .04, 1. - u.y), smoothstep(0., .04, e.y), uCrop.z); }
#endif
`, DONE = `
  #ifdef SCREEN
    gl_FragColor.rgb = encode(tone(gl_FragColor.rgb))*inside();
  #endif
}`;

const SPECK_VERT = `
attribute vec4 seed; uniform float uTime, uPixel, uRise, uSway, uDrift; uniform vec2 uSize; uniform vec4 uBox; uniform vec2 uLamp;
varying float vLight, vSeed, vTurn;
void main(){
  float pace = .35 + seed.z*.9;
  vec2 p = fract(seed.xy + vec2(uDrift, uRise)*uTime*pace);
  p.x = fract(p.x + (sin(uTime*(.3 + seed.w*.7) + seed.w*43.) + .5*sin(uTime*(.9 + seed.z) + seed.x*71.))*uSway);
  vec2 at = uBox.xy + vec2(p.x*1.1 - .05, p.y*1.14 - .07)*uBox.zw;
  float life = smoothstep(0., .12, p.y)*smoothstep(1., .8, p.y);
  vLight = life*(.16 + 1.5*exp(-length(at - uLamp)/260.));
  vSeed = seed.w; vTurn = uTime*(seed.z - .5)*2. + seed.w*6.28;
  gl_Position = projectionMatrix*viewMatrix*vec4(at, 0., 1.);
  gl_PointSize = mix(uSize.x, uSize.y, seed.z*seed.z)*uPixel;
}`;
const SPECK_FRAG = `${OUT}
uniform vec3 uColor, uHot; uniform float uSoft, uFlake, uTime, uLights;
varying float vLight, vSeed, vTurn;
void main(){
  vec2 c = gl_PointCoord*2. - 1.; float s = sin(vTurn), k = cos(vTurn);
  c = mat2(k, -s, s, k)*c; c.x *= 1. + uFlake*(.6 + sin(vTurn*1.7)*.9);
  float r = length(c); if (r > 1.) discard;
  // Out of focus, a point becomes a flat disc with a brighter rim; in focus it is just a spark.
  float disc = smoothstep(1., .86, r)*(.55 + .45*smoothstep(.55, .92, r)), spark = exp(-r*r*4.2);
  float flicker = .72 + .28*sin(uTime*(5. + vSeed*9.) + vSeed*90.);
  vec3 col = mix(uColor, uHot, step(.72, fract(vSeed*7.7)))*mix(spark, disc, uSoft)*vLight*flicker*uLights;
  gl_FragColor = vec4(col, 1.);${DONE}`;
const RAIN_VERT = `
attribute vec4 seed; uniform float uTime, uSlant; uniform vec2 uLong, uWide; uniform vec4 uBox; uniform vec2 uLamp;
varying vec2 vAt; varying float vLight;
void main(){
  float pace = .8 + seed.z*.7, y = fract(seed.y - uTime*pace);
  float tall = mix(uLong.x, uLong.y, seed.z), wide = mix(uWide.x, uWide.y, seed.z);
  vec2 at = uBox.xy + vec2(seed.x*1.2 - .1, y*1.3 - .15)*uBox.zw;
  at.x += (y - .5)*uBox.w*1.3*uSlant;
  vec2 p = at + vec2(position.x*wide + position.y*tall*uSlant, position.y*tall);
  vAt = position.xy + .5; vLight = (.1 + 1.5*exp(-length((at - uLamp)*vec2(1., .72))/300.))*(.4 + seed.w*.6);
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 0., 1.);
}`;
const RAIN_FRAG = `${OUT}
uniform vec3 uColor; uniform float uLights; varying vec2 vAt; varying float vLight;
void main(){ float across = 1. - abs(vAt.x*2. - 1.), along = smoothstep(0., .25, vAt.y)*smoothstep(1., .55, vAt.y); gl_FragColor = vec4(uColor*across*along*vLight*uLights, 1.);${DONE}`;

export function createAir(kind: Air, colors: { rim: number; key: number }, shared: { uTime: THREE.IUniform; uBox: THREE.IUniform; uLamp: THREE.IUniform; uLights: THREE.IUniform }) {
  const behind = new THREE.Scene(), before = new THREE.Scene(), roll = dice(kind.length * 991), made: { dispose(): void }[] = [], pixel = { value: 1 }, crop = { value: new THREE.Vector4() };
  // Light is added; how see-through the canvas is stays as it was.
  const glow = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, transparent: true, depthTest: false, depthWrite: false } as const;
  const hue = (hex: number, power: number) => new THREE.Color(hex).multiplyScalar(power);
  const seeds = (count: number) => Float32Array.from({ length: count * 4 }, roll);

  const specks = (scene: THREE.Scene, count: number, o: { size: [number, number]; rise: number; sway: number; drift: number; color: THREE.Color; hot: THREE.Color; soft?: number; flake?: number }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('seed', new THREE.BufferAttribute(seeds(count), 4));
    const material = new THREE.ShaderMaterial({ vertexShader: SPECK_VERT, fragmentShader: SPECK_FRAG, defines: scene === before ? { SCREEN: 1 } : {}, ...glow, uniforms: { ...shared, uCrop: crop, uPixel: pixel, uRise: { value: o.rise }, uSway: { value: o.sway }, uDrift: { value: o.drift }, uSize: { value: new THREE.Vector2(...o.size) }, uColor: { value: o.color }, uHot: { value: o.hot }, uSoft: { value: o.soft || 0 }, uFlake: { value: o.flake || 0 } } });
    const points = new THREE.Points(geometry, material); points.frustumCulled = false;
    scene.add(points); made.push(geometry, material);
  };
  const rain = (scene: THREE.Scene, count: number, long: [number, number], wide: [number, number], color: THREE.Color) => {
    const plane = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry();
    geometry.index = plane.index; geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds(count), 4)); geometry.instanceCount = count;
    const material = new THREE.ShaderMaterial({ vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, defines: scene === before ? { SCREEN: 1 } : {}, ...glow, uniforms: { ...shared, uCrop: crop, uSlant: { value: -.09 }, uLong: { value: new THREE.Vector2(...long) }, uWide: { value: new THREE.Vector2(...wide) }, uColor: { value: color } } });
    const drops = new THREE.Mesh(geometry, material); drops.frustumCulled = false;
    scene.add(drops); made.push(geometry, material);
  };

  // Dust hangs in every room.
  specks(behind, 90, { size: [1.6, 3.4], rise: .006, sway: .012, drift: .004, color: hue(colors.key, .35), hot: hue(colors.rim, .9) });
  specks(before, 3, { size: [16, 40], rise: .012, sway: .02, drift: .008, color: hue(colors.rim, .022), hot: hue(colors.rim, .03), soft: 1 });
  if (kind === 'embers') {
    specks(behind, 80, { size: [2, 4.4], rise: .07, sway: .03, drift: .012, color: hue(0xff5a10, 3.4), hot: hue(0xffa040, 6) });
    specks(before, 46, { size: [2.6, 6.5], rise: .1, sway: .045, drift: .018, color: hue(0xff5410, 4.2), hot: hue(0xffb050, 8) });
    specks(before, 9, { size: [18, 46], rise: .13, sway: .05, drift: .02, color: hue(0xff5a10, .22), hot: hue(0xff8a30, .3), soft: 1 });
  } else if (kind === 'rain') {
    rain(behind, 320, [26, 64], [.7, 1.1], hue(colors.rim, .5).lerp(hue(colors.key, .5), .45));
    rain(before, 90, [60, 150], [1, 1.9], hue(colors.rim, .34).lerp(hue(colors.key, .34), .5));
  } else {
    specks(behind, 70, { size: [3, 6], rise: -.03, sway: .035, drift: .01, color: hue(0x9a8f8c, .4), hot: hue(colors.rim, 2.2), flake: 1 });
    specks(before, 34, { size: [4, 10], rise: -.045, sway: .05, drift: .014, color: hue(0xa89c98, .42), hot: hue(colors.rim, 3), flake: 1 });
  }
  return {
    behind, before,
    /** Set for the canvas that is about to be drawn: how many of its pixels make one unit, and its size if its edges fade. */
    pixel, crop, dispose() { made.forEach(m => m.dispose()); }
  };
}
