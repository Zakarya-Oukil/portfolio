/**
 * The film: everything between the 3D scene and the screen. Works in linear light above 1.0, so
 * lamps really are brighter than paint: backdrop and haze, light shafts, glow, lens streak, then
 * exposure, colour, vignette and grain.
 */
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

/** Backdrop: a dark wall, a lamp hidden behind the head, drifting haze. rgb: light in the haze, a: how thick it is. */
const HAZE = `
uniform sampler2D uNoise; uniform vec4 uBox; uniform vec2 uLamp; uniform vec3 uHaze, uRim; uniform float uTime, uLights;
varying vec2 vUv;
void main(){
  vec2 p = uBox.xy + vUv*uBox.zw, q = p/640.;
  float n = texture2D(uNoise, q*.31 + vec2(uTime*.0050, -uTime*.0032)).g;
  float m = texture2D(uNoise, q*.74 + vec2(-uTime*.0094, uTime*.0050) + n*.16).a;
  float o = texture2D(uNoise, q*1.7 + vec2(uTime*.0150, uTime*.0070) + m*.1).g;
  float smoke = n*.5 + m*.33 + o*.17;
  smoke = smoothstep(.3, .78, smoke);
  vec2 d = p - uLamp;
  float far = length(d*vec2(.82, 1.)), near = exp(-far/150.), wide = exp(-far/330.);
  float floorFog = smoothstep(-60., -360., p.y);
  vec3 light = uRim*near*(.7 + smoke*1.1) + uHaze*wide*(.18 + smoke*1.05);
  light += uHaze*floorFog*smoke*.12*exp(-abs(d.x)/520.);
  gl_FragColor = vec4(light*uLights, clamp(smoke*(.32 + wide*.5) + floorFog*.35, 0., 1.));
}`;

/** What the shafts are made of: the lit letters and the lamp, wherever nobody stands in front of them. */
const SOURCE = `
uniform sampler2D uWord, uArt; uniform vec4 uBox, uWordBox, uFrame; uniform vec2 uLamp; uniform vec3 uWordTop, uRim; uniform float uLights;
varying vec2 vUv;
void main(){
  vec2 a = (vUv - uFrame.xy)/uFrame.zw, w = (vUv - uWordBox.xy)/uWordBox.zw, p = uBox.xy + vUv*uBox.zw;
  float stand = all(greaterThan(a, vec2(0.))) && all(lessThan(a, vec2(1.))) ? texture2D(uArt, a).a : 0.;
  float word = all(greaterThan(w, vec2(0.))) && all(lessThan(w, vec2(1.))) ? texture2D(uWord, w).r*smoothstep(.02, .6, w.y) : 0.;
  float lamp = exp(-dot(p - uLamp, p - uLamp)/9000.);
  gl_FragColor = vec4((uWordTop*word*.75 + uRim*lamp*1.5)*(1. - stand)*uLights, 1.);
}`;
const SHAFT = `
uniform sampler2D uMap; uniform vec2 uFrom; uniform float uStep, uFade;
varying vec2 vUv;
void main(){
  vec2 p = vUv, d = (uFrom - vUv)*uStep; vec3 sum = vec3(0.); float w = 1., total = 0.;
  for (int i = 0; i < 12; i++) { sum += texture2D(uMap, p).rgb*w; total += w; w *= uFade; p += d; }
  gl_FragColor = vec4(sum/total, 1.);
}`;

const BACKDROP = `
uniform sampler2D uHazeMap, uShafts, uWord; uniform vec4 uBox, uWordBox; uniform vec2 uLamp; uniform vec3 uDeep, uWordTop, uWordLow; uniform float uLights, uSign;
varying vec2 vUv;
void main(){
  vec2 p = uBox.xy + vUv*uBox.zw, w = (vUv - uWordBox.xy)/uWordBox.zw;
  vec4 haze = texture2D(uHazeMap, vUv);
  vec3 col = uDeep*(.35 + .65*exp(-length(p - uLamp)/420.)) + haze.rgb;
  float word = all(greaterThan(w, vec2(0.))) && all(lessThan(w, vec2(1.))) ? texture2D(uWord, w).r : 0.;
  // The sign is a lit panel: brightest at the top, sinking into the haze below.
  float fall = smoothstep(.04, .95, w.y);
  vec3 sign = mix(uWordLow*.5, uWordTop, fall*fall)*(.72 + .28*exp(-abs(p.x - uLamp.x)/360.))*uSign;
  col = mix(col, sign + haze.rgb*.35, word*smoothstep(.0, .55, w.y)*(1. - haze.a*.42));
  col += texture2D(uShafts, vUv).rgb*(.55 + haze.a*.9);
  gl_FragColor = vec4(col, 1.);
}`;
const ART = 'uniform sampler2D uArt; varying vec2 vUv; void main(){ gl_FragColor = texture2D(uArt, vUv); }';

/** Glow: a chain of ever smaller copies, added back up. Wide, smooth and cheap. */
const DOWN = `
uniform sampler2D uMap; uniform vec2 uTexel; uniform float uFirst;
varying vec2 vUv;
vec3 at(float x, float y){ return min(texture2D(uMap, vUv + vec2(x, y)*uTexel).rgb, vec3(24.)); }
float calm(vec3 c){ return uFirst > .5 ? 1./(1. + max(c.r, max(c.g, c.b))) : 1.; }
void main(){
  vec3 a = at(-2.,2.), b = at(0.,2.), c = at(2.,2.), d = at(-2.,0.), e = at(0.,0.), f = at(2.,0.), g = at(-2.,-2.), h = at(0.,-2.), i = at(2.,-2.);
  vec3 j = at(-1.,1.), k = at(1.,1.), l = at(-1.,-1.), m = at(1.,-1.);
  vec3 q0 = (j+k+l+m)*.25, q1 = (a+b+d+e)*.25, q2 = (b+c+e+f)*.25, q3 = (d+e+g+h)*.25, q4 = (e+f+h+i)*.25;
  float w0 = .5*calm(q0), w1 = .125*calm(q1), w2 = .125*calm(q2), w3 = .125*calm(q3), w4 = .125*calm(q4);
  vec3 col = (q0*w0 + q1*w1 + q2*w2 + q3*w3 + q4*w4)/(w0+w1+w2+w3+w4);
  if (uFirst > .5) { float v = max(col.r, max(col.g, col.b)); col *= smoothstep(.55, 1.9, v); }
  gl_FragColor = vec4(col, 1.);
}`;
const UP = `
uniform sampler2D uMap; uniform vec2 uTexel; uniform float uGain;
varying vec2 vUv;
vec3 at(float x, float y){ return texture2D(uMap, vUv + vec2(x, y)*uTexel).rgb; }
void main(){
  vec3 c = at(0.,0.)*4. + (at(-1.,0.) + at(1.,0.) + at(0.,-1.) + at(0.,1.))*2. + at(-1.,-1.) + at(1.,-1.) + at(-1.,1.) + at(1.,1.);
  gl_FragColor = vec4(c/16.*uGain, 1.);
}`;
/** An anamorphic lens smears its brightest points sideways. */
const STREAK = `
uniform sampler2D uMap; uniform float uStep, uCut;
varying vec2 vUv;
void main(){
  vec3 sum = vec3(0.); float total = 0.;
  for (int i = -8; i <= 8; i++) { float w = exp(-abs(float(i))*.32); vec3 c = texture2D(uMap, vUv + vec2(float(i)*uStep, 0.)).rgb; sum += max(c - uCut, 0.)*w; total += w; }
  gl_FragColor = vec4(sum/total, 1.);
}`;

const PRINT = `
uniform sampler2D uFrameMap, uGlow, uStreakMap; uniform vec3 uStreakTint, uShadow; uniform float uTime, uExposure, uGrain, uFade, uBloom;
varying vec2 vUv;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
vec3 tone(vec3 x){ return clamp((x*(2.51*x + .03))/(x*(2.43*x + .59) + .14), 0., 1.); }
vec3 encode(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, vec3(1e-5)), vec3(1./2.4)) - .055, step(.0031308, c)); }
void main(){
  vec2 c = vUv - .5; float r = dot(c, c);
  vec2 fringe = c*r*.0022;
  vec3 col = vec3(texture2D(uFrameMap, vUv + fringe).r, texture2D(uFrameMap, vUv).g, texture2D(uFrameMap, vUv - fringe).b);
  col += texture2D(uGlow, vUv).rgb*uBloom;
  col += texture2D(uStreakMap, vUv).rgb*uStreakTint;
  col *= 1. - smoothstep(.12, .62, r)*.72;
  // Words sit in the lower corners: keep those quiet.
  col *= 1. - .5*smoothstep(.62, .0, length((vUv - vec2(.0, .06))*vec2(1.25, 1.)));
  col *= uExposure;
  float peak = max(col.r, max(col.g, col.b));
  col = mix(tone(col), tone(vec3(peak))*col/max(peak, 1e-4), .38);     // keeps colours true as they get hot
  float l = dot(col, vec3(.2126, .7152, .0722));
  col = max(col + uShadow*(1. - smoothstep(0., .22, l)), 0.);
  vec3 out3 = encode(col*uFade);
  float g = hash(gl_FragCoord.xy + fract(uTime*7.31)*vec2(311.7, 183.3)) + hash(gl_FragCoord.yx*1.31 + fract(uTime*5.17)*vec2(97.1, 271.9)) - 1.;
  out3 += g*uGrain*(.35 + .65*smoothstep(.0, .35, l))*(1. - .5*smoothstep(.5, 1., l));
  gl_FragColor = vec4(out3, 1.);
}`;

const LEVELS = 6;
export interface Box { x: number; y: number; w: number; h: number }

export function createFilm(renderer: THREE.WebGLRenderer, noise: THREE.Texture) {
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const sheet = new THREE.Mesh(geometry);
  sheet.frustumCulled = false;
  scene.add(sheet);

  const made: THREE.ShaderMaterial[] = [];
  const shader = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) => {
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
    made.push(m);
    return m;
  };
  const pass = (material: THREE.Material, target: THREE.WebGLRenderTarget | null) => {
    sheet.material = material;
    renderer.setRenderTarget(target);
    renderer.render(scene, flat);
  };
  const buffer = (options: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...options });
  // Colour alone, in half the memory: enough for light that is about to be blurred.
  const light = () => buffer(renderer.extensions.has('EXT_color_buffer_float') ? { format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' } : {});
  const v4 = () => new THREE.Vector4(), v2 = () => new THREE.Vector2(), color = () => new THREE.Color();

  /** Shared by every pass: change one, change all. */
  const u = {
    uTime: { value: 0 }, uLights: { value: 1 }, uSign: { value: 1 }, uBox: { value: v4() }, uFrame: { value: v4() }, uWordBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uLamp: { value: v2() },
    uHaze: { value: color() }, uRim: { value: color() }, uDeep: { value: color() }, uWordTop: { value: color() }, uWordLow: { value: color() }, uStreakTint: { value: color() }, uShadow: { value: color() },
    uExposure: { value: 1 }, uFade: { value: 0 }, uGrain: { value: .032 }, uBloom: { value: .045 }, uWord: { value: null as THREE.Texture | null }
  };
  const art = buffer({ samples: 4, depthBuffer: true }), frame = buffer(), haze = buffer(), shafts = [light(), light()], streaks = [light(), light()];
  const glow = Array.from({ length: LEVELS }, light);

  const hazePass = shader(HAZE, { ...u, uNoise: { value: noise } });
  const sourcePass = shader(SOURCE, { ...u, uArt: { value: art.texture } });
  const shaftPass = shader(SHAFT, { uMap: { value: null }, uFrom: { value: v2() }, uStep: { value: 0 }, uFade: { value: .93 } });
  const backdropPass = shader(BACKDROP, { ...u, uHazeMap: { value: haze.texture }, uShafts: { value: shafts[0].texture } });
  const downPass = shader(DOWN, { uMap: { value: null }, uTexel: { value: v2() }, uFirst: { value: 0 } });
  const upPass = shader(UP, { uMap: { value: null }, uTexel: { value: v2() }, uGain: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const streakPass = shader(STREAK, { uMap: { value: null }, uStep: { value: 0 }, uCut: { value: 0 } });
  const printPass = shader(PRINT, { ...u, uFrameMap: { value: frame.texture }, uGlow: { value: glow[0].texture }, uStreakMap: { value: streaks[1].texture } });

  // The finished figure, laid over the backdrop in the same world as the drifting particles.
  const figure = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }', fragmentShader: ART, uniforms: { uArt: { value: art.texture } },
    depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
  }));
  figure.frustumCulled = false;
  const figureScene = new THREE.Scene();
  figureScene.add(figure);

  return {
    u, art, pass, shader, buffer,
    /** `full`: pixels of the whole hero. `figureSize`: pixels of the portrait's box. */
    resize(full: { w: number; h: number }, figureSize: { w: number; h: number }) {
      const at = (target: THREE.WebGLRenderTarget, k: number, base = full) => target.setSize(Math.max(2, Math.round(base.w / k)), Math.max(2, Math.round(base.h / k)));
      at(art, 1, figureSize); at(frame, 1); at(haze, 4); shafts.forEach(s => at(s, 4)); streaks.forEach(s => at(s, 4));
      glow.forEach((g, i) => at(g, 2 ** (i + 1)));
    },
    /** `view`: the portrait's box in world units. `behind` and `before`: particles on either side of the figure. */
    develop(camera: THREE.Camera, view: Box, behind: THREE.Scene, before: THREE.Scene) {
      figure.position.set(view.x + view.w / 2, view.y + view.h / 2, 0);
      figure.scale.set(view.w, view.h, 1);
      pass(hazePass, haze);
      pass(sourcePass, shafts[1]);
      const [box, lamp] = [u.uBox.value, u.uLamp.value];
      shaftPass.uniforms.uFrom.value.set((lamp.x - box.x) / box.z, (lamp.y + 260 - box.y) / box.w);
      shaftPass.uniforms.uMap.value = shafts[1].texture; shaftPass.uniforms.uStep.value = .062; pass(shaftPass, streaks[0]);
      shaftPass.uniforms.uMap.value = streaks[0].texture; shaftPass.uniforms.uStep.value = .0052; pass(shaftPass, shafts[0]);

      pass(backdropPass, frame);
      renderer.render(behind, camera);
      renderer.render(figureScene, camera);
      renderer.render(before, camera);

      let from: THREE.WebGLRenderTarget = frame;
      glow.forEach((g, i) => { downPass.uniforms.uMap.value = from.texture; downPass.uniforms.uTexel.value.set(1 / from.width, 1 / from.height); downPass.uniforms.uFirst.value = i ? 0 : 1; pass(downPass, g); from = g; });
      streakPass.uniforms.uMap.value = glow[1].texture; streakPass.uniforms.uStep.value = 2.2 / streaks[0].width; streakPass.uniforms.uCut.value = .5; pass(streakPass, streaks[0]);
      streakPass.uniforms.uMap.value = streaks[0].texture; streakPass.uniforms.uStep.value = 9.5 / streaks[0].width; streakPass.uniforms.uCut.value = 0; pass(streakPass, streaks[1]);
      for (let i = LEVELS - 1; i > 0; i--) { upPass.uniforms.uMap.value = glow[i].texture; upPass.uniforms.uTexel.value.set(1 / glow[i].width, 1 / glow[i].height); upPass.uniforms.uGain.value = .92; pass(upPass, glow[i - 1]); }
      pass(printPass, null);
    },
    dispose() {
      [art, frame, haze, ...shafts, ...streaks, ...glow].forEach(t => t.dispose());
      made.forEach(m => m.dispose()); geometry.dispose(); figure.geometry.dispose(); (figure.material as THREE.Material).dispose();
    }
  };
}
export type Film = ReturnType<typeof createFilm>;
