/**
 * The film: everything between the 3D scene and the screen, in linear light above 1.0, so that lamps really
 * are brighter than paint. The hero is two canvases, so that only what is sharp costs full price:
 *   the wall     the whole hero, drawn small and at half the pace: haze, light shafts, the big sign, dust
 *   the figure   just the portrait's box, sharp: the figure in front of its own piece of the same wall,
 *                with glow and lens streak. Its edges fade out, so nobody sees where one ends.
 * Each canvas has a film of its own; both read the same settings.
 */
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

/** A dark wall, a lamp hidden behind the head, drifting haze. rgb: light in the haze, a: how thick it is. */
const HAZE = `
uniform sampler2D uNoise; uniform vec4 uBox; uniform vec2 uLamp; uniform vec3 uHaze, uRim, uVent; uniform float uTime, uLights, uPulse;
varying vec2 vUv;
void main(){
  vec2 p = uBox.xy + vUv*uBox.zw, q = p/640.;
  float n = texture2D(uNoise, q*.31 + vec2(uTime*.0050, -uTime*.0032)).g, m = texture2D(uNoise, q*.74 + vec2(-uTime*.0094, uTime*.0050) + n*.16).a, o = texture2D(uNoise, q*1.7 + vec2(uTime*.0150, uTime*.0070) + m*.1).g;
  float smoke = smoothstep(.3, .78, n*.5 + m*.33 + o*.17);
  vec2 d = p - uLamp; float far = length(d*vec2(.82, 1.)), near = exp(-far/165.), wide = exp(-far/285.), low = smoothstep(-60., -360., p.y);
  vec3 light = (uRim*near*(1. + smoke*1.7) + uHaze*wide*(.14 + smoke*1.15))*(1. + uPulse) + uHaze*low*smoke*.12*exp(-abs(d.x)/520.);
  // Steam let go by the ear hubs as the mask unlocks.
  vec2 v = vec2(abs(p.x) - 104. - uVent.y*120., p.y - 84. - uVent.y*46.); float steam = uVent.x*exp(-dot(v, v)/mix(500., 9000., uVent.y))*(.35 + m*1.3);
  gl_FragColor = vec4(light*uLights + (uRim*.35 + .05)*steam, clamp(smoke*(.32 + wide*.5) + low*.35 + steam*.6, 0., 1.));
}`;

/** What the shafts are made of: the lit letters and the lamp, wherever nobody stands in front of them. */
const SOURCE = `
uniform sampler2D uWord, uShape; uniform vec4 uBox, uWordBox, uFrame; uniform vec2 uLamp; uniform vec3 uWordTop, uRim; uniform float uLights;
varying vec2 vUv;
void main(){
  vec2 a = (vUv - uFrame.xy)/uFrame.zw, w = (vUv - uWordBox.xy)/uWordBox.zw, p = uBox.xy + vUv*uBox.zw;
  float stand = all(greaterThan(a, vec2(0.))) && all(lessThan(a, vec2(1.))) ? texture2D(uShape, a).a : 0.;
  float word = all(greaterThan(w, vec2(0.))) && all(lessThan(w, vec2(1.))) ? texture2D(uWord, w).r*smoothstep(.02, .6, w.y) : 0., lamp = exp(-dot(p - uLamp, p - uLamp)/9000.);
  gl_FragColor = vec4((uWordTop*word*.75 + uRim*lamp*1.5)*(1. - stand)*uLights, 1.);
}`;
const SHAFT = `
uniform sampler2D uMap; uniform vec2 uFrom; uniform float uStep, uFade; varying vec2 vUv;
void main(){
  vec2 p = vUv, d = (uFrom - vUv)*uStep; vec3 sum = vec3(0.); float w = 1., total = 0.;
  for (int i = 0; i < 10; i++) { sum += texture2D(uMap, p).rgb*w; total += w; w *= uFade; p += d; }
  gl_FragColor = vec4(sum/total, 1.);
}`;
const BACKDROP = `
uniform sampler2D uHazeMap, uShafts, uWord; uniform vec4 uBox, uWordBox; uniform vec2 uLamp; uniform vec3 uDeep, uWordTop, uWordLow; uniform float uLights, uSign;
varying vec2 vUv;
void main(){
  vec2 p = uBox.xy + vUv*uBox.zw, w = (vUv - uWordBox.xy)/uWordBox.zw; vec4 haze = texture2D(uHazeMap, vUv);
  vec3 col = uDeep*(.35 + .65*exp(-length(p - uLamp)/420.)) + haze.rgb;
  float word = all(greaterThan(w, vec2(0.))) && all(lessThan(w, vec2(1.))) ? texture2D(uWord, w).r : 0., fall = smoothstep(.04, .95, w.y);
  // The sign is a lit panel: brightest at the top, sinking into the haze below.
  vec3 sign = mix(uWordLow*.5, uWordTop, fall*fall)*(.72 + .28*exp(-abs(p.x - uLamp.x)/360.))*uSign;
  col = mix(col*.82, sign*1.3 + haze.rgb*.4, word*smoothstep(.0, .55, w.y)*(1. - haze.a*.36));
  gl_FragColor = vec4(col + texture2D(uShafts, vUv).rgb*(.55 + haze.a*.9), 1.);
}`;
/** Puts the part of the backdrop behind the figure into the figure's own picture. */
const BEHIND = 'uniform sampler2D uBackdrop; uniform vec4 uFrame; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(uBackdrop, uFrame.xy + vUv*uFrame.zw).rgb, 1.); }';

/** What is bright enough to glow, a quarter of the size. Four soft looks, so that thin lamps do not flicker. */
const BRIGHT = `
uniform sampler2D uArt; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 sum = vec3(0.); float total = 0.;
  for (int i = 0; i < 9; i++) { vec3 c = min(texture2D(uArt, vUv + vec2(float(i%3) - 1., float(i/3) - 1.)*uTexel*1.33).rgb, vec3(24.)); float w = 1./(1. + max(c.r, max(c.g, c.b))); sum += c*w; total += w; }
  vec3 col = sum/total; gl_FragColor = vec4(col*smoothstep(.5, 1.7, max(col.r, max(col.g, col.b))), 1.);
}`;
const DOWN = `
uniform sampler2D uMap; uniform vec2 uTexel; varying vec2 vUv;
void main(){ vec3 c = texture2D(uMap, vUv).rgb*4.; for (int i = 0; i < 4; i++) c += texture2D(uMap, vUv + vec2(i < 2 ? -1. : 1., i%2 == 0 ? -1. : 1.)*uTexel).rgb; gl_FragColor = vec4(c*.125, 1.); }`;
const UP = `
uniform sampler2D uMap; uniform vec2 uTexel; uniform float uGain; varying vec2 vUv;
vec3 at(float x, float y){ return texture2D(uMap, vUv + vec2(x, y)*uTexel).rgb; }
void main(){ gl_FragColor = vec4(((at(-1.,0.) + at(1.,0.) + at(0.,-1.) + at(0.,1.))*2. + at(-1.,-1.) + at(1.,-1.) + at(-1.,1.) + at(1.,1.))*uGain/12., 1.); }`;
/** An anamorphic lens smears its brightest points sideways. */
const STREAK = `
uniform sampler2D uMap; uniform float uStep, uCut; varying vec2 vUv;
void main(){
  vec3 sum = vec3(0.); float total = 0.;
  for (int i = -7; i <= 7; i++) { float w = exp(-abs(float(i))*.34); sum += max(texture2D(uMap, vUv + vec2(float(i)*uStep, 0.)).rgb - uCut, 0.)*w; total += w; }
  gl_FragColor = vec4(sum/total, 1.);
}`;

export const TONE = `
/** Straight up to mid grey, so the photo keeps its own values; a soft shoulder above it. */
vec3 tone(vec3 c){
  float p = max(c.r, max(c.g, c.b)); if (p <= .52) return c;
  vec4 v = vec4(c, p), e = mix(v, 1. - .48*exp((.52 - v)/.48), step(.52, v));
  return mix(c*(e.w/p), e.rgb, .62);
}
/** To screen values. Exact, like its opposite in person.ts: quicker curves would swallow the detail in dark hair. */
vec3 encode(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, vec3(1e-5)), vec3(1./2.4)) - .055, step(.0031308, c)); }`;
const PRINT = `
${TONE}
uniform vec3 uShadow; uniform float uTime, uGrain, uFade, uFlash; varying vec2 vUv;
/** at: the place in the hero. Darker corners, quieter still where the words sit, then exposure and grain. */
vec3 print(vec3 col, vec2 at){
  vec2 c = at - .5; float r = dot(c, c);
  col *= (1. - smoothstep(.12, .62, r)*.72)*(1. - .5*smoothstep(.62, .0, length((at - vec2(.0, .06))*vec2(1.25, 1.))))*(1. + uFlash);
  float l = dot(col, vec3(.2126, .7152, .0722)); col = max(col + uShadow*(1. - smoothstep(0., .22, l)), 0.);
  vec3 q = fract(vec3(gl_FragCoord.xyx + fract(uTime*vec3(7.31, 5.17, 3.7))*vec3(311.7, 183.3, 97.1))*.1031); q += dot(q, q.yzx + 33.33);
  return encode(tone(col)*uFade) + (fract((q.x + q.y)*q.z) - .5)*uGrain*(.45 + .55*smoothstep(.0, .35, l));
}`;
const FIGURE = `
${PRINT}
uniform sampler2D uArt, uGlow, uStreakMap; uniform vec4 uFrame; uniform vec3 uStreakTint; uniform float uBloom, uFoot;
void main(){
  vec3 col = texture2D(uArt, vUv).rgb + texture2D(uGlow, vUv).rgb*uBloom + texture2D(uStreakMap, vUv).rgb*uStreakTint;
  vec2 e = min(vUv, 1. - vUv); float soft = smoothstep(0., .04, e.x)*mix(smoothstep(0., .04, 1. - vUv.y), smoothstep(0., .04, e.y), uFoot);
  gl_FragColor = vec4(print(col, uFrame.xy + vUv*uFrame.zw)*soft, soft);
}`;
const WALL = `
${PRINT}
uniform sampler2D uBackdrop;
void main(){ gl_FragColor = vec4(print(texture2D(uBackdrop, vUv).rgb, vUv), 1.); }`;

const LEVELS = 5;

type Uniforms = ReturnType<typeof createSettings>;
/** Shared by every pass of both films: change one, change all. */
export function createSettings() {
  const v4 = () => new THREE.Vector4(), color = () => new THREE.Color();
  return {
    uTime: { value: 0 }, uLights: { value: 1 }, uSign: { value: 1 }, uPulse: { value: 0 }, uFlash: { value: 0 }, uVent: { value: new THREE.Vector3() }, uBox: { value: v4() }, uFrame: { value: v4() }, uWordBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uLamp: { value: new THREE.Vector2() },
    uHaze: { value: color() }, uRim: { value: color() }, uDeep: { value: color() }, uWordTop: { value: color() }, uWordLow: { value: color() }, uStreakTint: { value: color() }, uShadow: { value: color() },
    uFade: { value: 1 }, uGrain: { value: .05 }, uBloom: { value: .075 }, /** 1 where the hero goes on below the figure, as on a phone: then its foot fades out too. */ uFoot: { value: 0 }, uWord: { value: null as THREE.Texture | null }, uShape: { value: null as THREE.Texture | null }
  };
}

export function createFilm(renderer: THREE.WebGLRenderer, noise: THREE.Texture, u: Uniforms) {
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const sheet = new THREE.Mesh(geometry);
  sheet.frustumCulled = false; scene.add(sheet);

  const made: THREE.ShaderMaterial[] = [];
  const shader = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) => {
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
    made.push(m); return m;
  };
  const pass = (material: THREE.Material, target: THREE.WebGLRenderTarget | null, level = 0) => { sheet.material = material; renderer.setRenderTarget(target, 0, level); renderer.render(scene, flat); };
  // Depth is never read afterwards, and copying it out of a smoothed target costs more than all the drawing.
  const buffer = (options: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, resolveDepthBuffer: false, resolveStencilBuffer: false, generateMipmaps: false, ...options });
  // Colour alone, in half the memory of the full format. Nothing here needs transparency.
  const light = (options: THREE.RenderTargetOptions = {}) => buffer({ ...(renderer.extensions.has('EXT_color_buffer_float') ? { format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' as const } : {}), ...options });
  const v2 = () => new THREE.Vector2();

  const art = light({ samples: 4, depthBuffer: true }), back = light(), haze = buffer(), shafts = [light(), light()], blurred = light(), streaks = [light(), light()], glow = Array.from({ length: LEVELS }, () => light());
  const pictures = { uArt: { value: art.texture }, uBackdrop: { value: back.texture }, uFrame: u.uFrame };

  const hazePass = shader(HAZE, { ...u, uNoise: { value: noise } }), sourcePass = shader(SOURCE, u);
  const shaftPass = shader(SHAFT, { uMap: { value: null }, uFrom: { value: v2() }, uStep: { value: 0 }, uFade: { value: .92 } });
  const backdropPass = shader(BACKDROP, { ...u, uHazeMap: { value: haze.texture }, uShafts: { value: shafts[0].texture } });
  const brightPass = shader(BRIGHT, { ...pictures, uTexel: { value: v2() } }), downPass = shader(DOWN, { uMap: { value: null }, uTexel: { value: v2() } });
  const upPass = shader(UP, { uMap: { value: null }, uTexel: { value: v2() }, uGain: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const streakPass = shader(STREAK, { uMap: { value: null }, uStep: { value: 0 }, uCut: { value: 0 } });
  const printPass = shader(FIGURE, { ...u, ...pictures, uGlow: { value: glow[0].texture }, uStreakMap: { value: streaks[1].texture } }), wallPass = shader(WALL, { ...u, ...pictures });
  // The first thing drawn in the figure's picture.
  const behind = new THREE.Mesh(geometry, shader(BEHIND, pictures));
  behind.frustumCulled = false; behind.renderOrder = 0;

  return {
    u, art, behind, pass, shader, buffer,
    /** Every shader this film will use, so that they can all be built at once. */
    shaders(wall: boolean) { const mine = [hazePass, sourcePass, shaftPass, backdropPass]; return wall ? [...mine, wallPass] : made.filter(m => m !== wallPass); },
    /** `hero` and `figure` in pixels, as sharp as each should be. A film that only paints the wall gets no figure. */
    resize(hero: { w: number; h: number }, figure?: { w: number; h: number }) {
      const at = (target: THREE.WebGLRenderTarget, base: { w: number; h: number }, x: number, y = x) => target.setSize(Math.max(2, Math.round(base.w / x)), Math.max(2, Math.round(base.h / y)));
      at(back, hero, 1); [haze, ...shafts].forEach(t => at(t, hero, 2.5)); at(blurred, hero, 2.5);
      if (!figure) return;
      at(art, figure, 1); streaks.forEach(t => at(t, figure, 4, 8)); glow.forEach((g, i) => at(g, figure, 2 ** (i + 2)));
    },
    /** Everything behind the figure. `air`: particles that drift there. */
    set(camera: THREE.Camera, air: THREE.Scene) {
      pass(hazePass, haze); pass(sourcePass, shafts[1]);
      const box = u.uBox.value, lamp = u.uLamp.value, s = shaftPass.uniforms;
      s.uFrom.value.set((lamp.x - box.x) / box.z, (lamp.y + 260 - box.y) / box.w);
      s.uMap.value = shafts[1].texture; s.uStep.value = .074; pass(shaftPass, blurred);
      s.uMap.value = blurred.texture; s.uStep.value = .0074; pass(shaftPass, shafts[0]);
      pass(backdropPass, back); renderer.render(air, camera);
    },
    /** The wall, straight to its canvas. `air`: particles in front of everything. */
    hang(camera: THREE.Camera, air: THREE.Scene) { pass(wallPass, null); renderer.render(air, camera); },
    /** The figure: glow, and the last pass to its canvas. */
    develop(camera: THREE.Camera, air: THREE.Scene) {
      brightPass.uniforms.uTexel.value.set(1 / glow[0].width, 1 / glow[0].height).multiplyScalar(.5); pass(brightPass, glow[0]);
      for (let i = 1; i < LEVELS; i++) { downPass.uniforms.uMap.value = glow[i - 1].texture; downPass.uniforms.uTexel.value.set(1 / glow[i - 1].width, 1 / glow[i - 1].height); pass(downPass, glow[i]); }
      const k = streakPass.uniforms;
      k.uMap.value = glow[0].texture; k.uStep.value = 2.4 / streaks[0].width; k.uCut.value = .5; pass(streakPass, streaks[0]);
      k.uMap.value = streaks[0].texture; k.uStep.value = 10.5 / streaks[0].width; k.uCut.value = 0; pass(streakPass, streaks[1]);
      for (let i = LEVELS - 1; i > 0; i--) { upPass.uniforms.uMap.value = glow[i].texture; upPass.uniforms.uTexel.value.set(1 / glow[i].width, 1 / glow[i].height); upPass.uniforms.uGain.value = .95; pass(upPass, glow[i - 1]); }
      pass(printPass, null); renderer.render(air, camera);
    },
    dispose() { [art, back, haze, blurred, ...shafts, ...streaks, ...glow].forEach(t => t.dispose()); made.forEach(m => m.dispose()); geometry.dispose(); }
  };
}
export type Film = ReturnType<typeof createFilm>;
