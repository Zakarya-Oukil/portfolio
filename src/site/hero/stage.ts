/**
 * The 3D hero: the portrait given depth, a real 3D mask on top, a head that follows the pointer,
 * and the dissolve that opens the mask wherever the pointer sweeps.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CX, Mask, PIVOT } from './kit';
import type { Theme } from '../themes/types';

export const VIEW = { x: 228, y: 40, w: 600, h: 680 };
const FRAME = { x: 228, y: 96, w: 600, h: 624 };
const GRID = { w: 100, h: 114 };
const MAX_YAW = .3, MAX_PITCH = .13;

const PERSON_VERT = `
uniform sampler2D uDepth; uniform vec2 uLook;
varying vec2 vUv;
vec3 turned(vec3 p, vec2 look){
  float cy = cos(look.x), sy = sin(look.x), cp = cos(look.y), sp = sin(look.y);
  p = vec3(p.x*cy + p.z*sy, p.y, -p.x*sy + p.z*cy);
  return vec3(p.x, p.y*cp - p.z*sp, p.y*sp + p.z*cp);
}
void main(){
  vUv = uv;
  vec4 d = texture2D(uDepth, uv);
  vec3 p = position + vec3(0., 0., d.r*140.);
  vec3 head = turned(p, uLook), body = turned(p, uLook*vec2(.22, 0.));
  gl_Position = projectionMatrix * viewMatrix * vec4(mix(body, head, d.g), 1.);
}`;
const PERSON_FRAG = `
uniform sampler2D uPhoto, uDepth; uniform vec3 uRim, uCloth, uThread; uniform float uSuit, uTime;
varying vec2 vUv;
float hexEdge(vec2 p){ vec2 r = vec2(1., 1.732), h = r*.5, a = mod(p, r)-h, b = mod(p-h, r)-h, g = dot(a,a) < dot(b,b) ? a : b, q = abs(g);
  return max(q.x, q.x*.5+q.y*.866)*2.; }
void main(){
  vec2 t = vec2(vUv.x, 1.-vUv.y);
  vec4 c = texture2D(uPhoto, vUv);
  if (c.a < .02) discard;
  float l = texture2D(uPhoto, vUv - vec2(.014, -.004)).a, r = texture2D(uPhoto, vUv + vec2(.014, -.004)).a;
  vec3 col = c.rgb * vec3(1.02, .95, .95);
  col *= mix(vec3(1.), 1. + (uRim - .42)*.3, smoothstep(.55, 0., t.x));
  float cloth = uSuit * smoothstep(.25, .75, texture2D(uDepth, vUv).b);
  if (cloth > 0.) {
    vec2 src = t*vec2(600.,624.) + vec2(228.,96.);
    float shade = dot(c.rgb, vec3(.33))*5. + .35;
    // Threads run out from the breastbone, crossed by rings.
    vec2 k = src - vec2(549., 590.);
    float ang = atan(k.x, k.y), rad = length(k);
    float spokes = smoothstep(.458, .49, abs(fract(ang/6.2832*18.) - .5));
    float rings = smoothstep(17., 18.4, abs(mod(rad + 9.*abs(sin(ang*9.)), 38.) - 19.));
    float cells = smoothstep(.84, .97, hexEdge(src/9.));
    vec3 suit = uCloth*shade + uCloth*cells*.7;
    float thread = max(spokes, rings) * smoothstep(22., 40., rad);
    float node = 1. - smoothstep(.0, 1.5, hexEdge((src - vec2(549.,590.))/34.) - 1.);
    node *= step(rad, 24.);
    float wave = .65 + .35*sin(rad*.05 - uTime*2.2);
    suit = mix(suit, uThread*wave, thread*.55);
    suit = mix(suit, uThread, node*(.5 + .5*step(.72, hexEdge((src - vec2(549.,590.))/34.))));
    col = mix(col, suit, cloth);
  }
  col += uRim * clamp(c.a - l, 0., 1.) * .5;
  col += uRim * clamp(c.a - r, 0., 1.) * .35;
  float alpha = c.a * smoothstep(1., .78, t.y);
  gl_FragColor = vec4(col*alpha, alpha);
}`;

/** Teaches a mask material to break into hexagons where the pointer has been. */
function dissolvable(material: THREE.Material, uniforms: Record<string, { value: unknown }>) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform sampler2D uHeat; uniform vec2 uSize; uniform vec3 uEdge; uniform float uIntro;
float dHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float dNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(dHash(i), dHash(i+vec2(1,0)), f.x), mix(dHash(i+vec2(0,1)), dHash(i+1.), f.x), f.y); }
void main() {
  vec2 screen = vec2(gl_FragCoord.x/uSize.x, 1. - gl_FragCoord.y/uSize.y);
  vec2 src = screen*vec2(600., 680.), p = src/8.5, r = vec2(1., 1.732), h = r*.5;
  vec2 a = mod(p, r)-h, b = mod(p-h, r)-h, g = dot(a,a) < dot(b,b) ? a : b, q = abs(g);
  float edgeDist = max(q.x, q.x*.5+q.y*.866)*2.;
  float heat = texture2D(uHeat, screen).r * 2.;
  float thr = .22 + .5*mix(dNoise(src*.035 + 7.), dHash(floor((p-g)*7.)), .4);
  float gone = heat - thr;
  float near = smoothstep(-.2, 0., gone) * step(.02, heat);
  if (gone > 0. || (near > .001 && edgeDist > 1. - near*.96)) discard;
  if ((1. - uIntro) > dHash(floor((p-g)*3.))) discard;
  float rimLight = exp(-abs(gone)*15.) * step(.02, heat);`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  gl_FragColor.rgb += uEdge*rimLight*1.1 + vec3(1., .85, .8)*pow(rimLight, 4.)*.55;`);
  };
  material.needsUpdate = true;
}

const texture = (url: string) => new THREE.TextureLoader().loadAsync(url);

export async function createStage(mount: HTMLElement, host: HTMLElement, reticle: HTMLElement | null) {
  // Each stage owns its canvas, so two renderers never share one WebGL context when React remounts.
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.autoClear = false;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [photo, depth] = await Promise.all([texture('/hero/portrait.webp'), texture('/hero/depth.webp')]);
  photo.anisotropy = 8;

  // Orthographic, so that at rest every pixel of the photo lands exactly where it was taken.
  const camera = new THREE.OrthographicCamera(VIEW.x - PIVOT.x, VIEW.x + VIEW.w - PIVOT.x, PIVOT.y - VIEW.y, PIVOT.y - VIEW.y - VIEW.h, -2000, 2000);
  camera.position.z = 1000;

  const uniforms = { uDepth: { value: depth }, uPhoto: { value: photo }, uLook: { value: new THREE.Vector2() }, uRim: { value: new THREE.Color() }, uCloth: { value: new THREE.Color() }, uThread: { value: new THREE.Color() }, uSuit: { value: 0 }, uTime: { value: 0 } };
  const person = new THREE.Mesh(
    new THREE.PlaneGeometry(FRAME.w, FRAME.h, 200, 208),
    new THREE.ShaderMaterial({ uniforms, vertexShader: PERSON_VERT, fragmentShader: PERSON_FRAG, transparent: true, premultipliedAlpha: true })
  );
  person.geometry.translate(FRAME.x + FRAME.w / 2 - PIVOT.x, PIVOT.y - (FRAME.y + FRAME.h / 2), 0);
  person.frustumCulled = false;
  const personScene = new THREE.Scene();
  personScene.add(person);

  const maskScene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  maskScene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  maskScene.environmentIntensity = .42;
  const key = new THREE.DirectionalLight(0xfff0ec, 1.7); key.position.set(-.3, .6, 1);
  const rimLeft = new THREE.DirectionalLight(0xff2030, 3.2); rimLeft.position.set(-1, .1, .25);
  const rimRight = new THREE.DirectionalLight(0xaab4ff, 1.1); rimRight.position.set(1, .3, .2);
  maskScene.add(key, rimLeft, rimRight);
  const head = new THREE.Group();
  head.rotation.order = 'XYZ';
  maskScene.add(head);

  const heat = new Float32Array(GRID.w * GRID.h);
  const bytes = new Uint8Array(GRID.w * GRID.h);
  const heatTexture = new THREE.DataTexture(bytes, GRID.w, GRID.h, THREE.RedFormat, THREE.UnsignedByteType);
  heatTexture.magFilter = heatTexture.minFilter = THREE.LinearFilter;
  heatTexture.unpackAlignment = 1;
  const dissolve = { uHeat: { value: heatTexture }, uSize: { value: new THREE.Vector2(1, 1) }, uEdge: { value: new THREE.Color() }, uIntro: { value: 0 } };

  let mask: Mask | null = null;
  const release = (object: THREE.Object3D) => object.traverse(child => {
    const item = child as THREE.Mesh;
    item.geometry?.dispose();
    (Array.isArray(item.material) ? item.material : item.material ? [item.material] : []).forEach(m => { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); });
  });

  const pointer = { x: .5, y: .3 }, look = new THREE.Vector2(), target = new THREE.Vector2();
  let stroke: { x: number; y: number } | null = null;
  let lastInput = -1e9, unmasked = false, visible = true, raf = 0, start = 0, last = 0, born = 0, dead = false;

  const brush = (ax: number, ay: number, bx: number, by: number, strength: number) => {
    const radius = 12.5;
    const steps = Math.max(1, Math.ceil(Math.hypot((bx - ax) * GRID.w, (by - ay) * GRID.h) / 3));
    for (let s = 0; s <= steps; s++) {
      const cx = (ax + (bx - ax) * s / steps) * GRID.w, cy = (ay + (by - ay) * s / steps) * GRID.h;
      for (let y = Math.max(0, Math.floor(cy - radius)); y < Math.min(GRID.h, cy + radius); y++)
        for (let x = Math.max(0, Math.floor(cx - radius)); x < Math.min(GRID.w, cx + radius); x++) {
          const f = 1 - Math.hypot(x + .5 - cx, y + .5 - cy) / radius;
          if (f <= 0) continue;
          const goal = Math.min(1.45, f * 2.4) * strength, k = y * GRID.w + x;
          if (goal > heat[k]) heat[k] += (goal - heat[k]) * .34;
        }
    }
  };

  const move = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const p = { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
    lastInput = performance.now();
    // Look towards the pointer from wherever the eyes are on screen; far away still turns a little.
    const eyeX = box.left + box.width * (CX - VIEW.x) / VIEW.w, eyeY = box.top + box.height * (265 - VIEW.y) / VIEW.h;
    target.set(Math.tanh((event.clientX - eyeX) / (window.innerWidth * .34)) * MAX_YAW, Math.tanh((event.clientY - eyeY) / (window.innerHeight * .55)) * MAX_PITCH);
    const onArt = p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1;
    if (onArt) { pointer.x = p.x; pointer.y = p.y; if (stroke) brush(stroke.x, stroke.y, p.x, p.y, 1); stroke = p; } else stroke = null;
    if (reticle && event.pointerType === 'mouse') {
      const area = host.getBoundingClientRect();
      reticle.style.transform = `translate(${event.clientX - area.left}px, ${event.clientY - area.top}px)`;
      reticle.classList.toggle('on', p.x > .24 && p.x < .82 && p.y > .08 && p.y < .62 && event.clientY < area.bottom);
    }
  };
  const lift = () => { stroke = null; reticle?.classList.remove('on'); };
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('pointerdown', move, { passive: true });
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);
  document.addEventListener('pointerleave', lift);

  let size = { w: 0, h: 0 };
  const frame = (now: number) => {
    raf = 0;
    if (dead) return;
    if (!start) start = last = now;
    const dt = Math.min(.05, (now - last) / 1000), t = (now - start) / 1000;
    last = now;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    // Tracked here rather than read from the canvas: a remounted stage inherits an already sized canvas.
    if (w !== size.w || h !== size.h) { size = { w, h }; renderer.setSize(w, h, false); }
    dissolve.uSize.value.set(canvas.width, canvas.height);

    const idle = (now - lastInput) / 1000;
    if (idle > 4) target.set(reduce ? 0 : Math.sin(t * .5) * .09, reduce ? 0 : Math.sin(t * .37) * .025);
    const phase = (t - 1.8) % 7.5;
    if (!reduce && !unmasked && idle > 4 && t > 1.8 && phase < 1.5) {
      const spot = (q: number) => ({ x: .36 + q * .36, y: .32 + Math.sin(q * Math.PI * 1.3) * .12 });
      const a = spot(Math.max(0, phase - dt) / 1.5), b = spot(phase / 1.5);
      brush(a.x, a.y, b.x, b.y, .9);
    }
    const ease = 1 - Math.exp(-dt * 5.5);
    look.lerp(reduce ? target.clone().multiplyScalar(.5) : target, ease);
    uniforms.uLook.value.set(look.x, look.y);
    uniforms.uTime.value = reduce ? 0 : t;
    head.rotation.set(look.y, look.x, 0);
    if (mask && !born) born = t;
    dissolve.uIntro.value = reduce ? 1 : born ? Math.min(1, (t - born) / .7) : 0;

    for (let y = 0; y < GRID.h; y++) for (let x = 0; x < GRID.w; x++) {
      const k = y * GRID.w + x, fade = dt * .8;
      if (unmasked) heat[k] = Math.max(heat[k] - fade, Math.min(1.5, heat[k] + (reduce ? 2 : Math.max(0, 1 - y / GRID.h * .9) * dt * 2.6)));
      else heat[k] = Math.max(0, heat[k] - fade);
      bytes[k] = Math.min(255, heat[k] * 127.5);
    }
    heatTexture.needsUpdate = true;
    if (!reduce) mask?.update?.(t);

    renderer.clear();
    renderer.render(personScene, camera);
    renderer.clearDepth();               // the mask always sits in front of the face
    renderer.render(maskScene, camera);
    canvas.dataset.ready = 'true';
    if (visible) raf = requestAnimationFrame(frame);
  };
  const wake = () => { if (!raf && !dead && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
  observer.observe(canvas);
  mount.appendChild(canvas);
  wake();

  return {
    label(text: string) { canvas.setAttribute('aria-label', text); },
    setTheme(theme: Theme) {
      uniforms.uRim.value.setHex(theme.scene.rim, THREE.LinearSRGBColorSpace);
      uniforms.uSuit.value = theme.scene.suit ? 1 : 0;
      if (theme.scene.suit) { uniforms.uCloth.value.setHex(theme.scene.suit.cloth, THREE.LinearSRGBColorSpace); uniforms.uThread.value.setHex(theme.scene.suit.thread, THREE.LinearSRGBColorSpace); }
      rimLeft.color.setHex(theme.scene.rim);
      dissolve.uEdge.value.setHex(theme.scene.edge, THREE.LinearSRGBColorSpace);
    },
    setMask(next: Mask) {
      if (mask) { head.remove(mask.group); release(mask.group); }
      mask = next; born = 0;
      next.group.traverse(child => { const m = (child as THREE.Mesh).material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => dissolvable(x, dissolve)); });
      head.add(next.group);
      wake();
    },
    setUnmasked(value: boolean) { unmasked = value; wake(); },
    dispose() {
      dead = true; cancelAnimationFrame(raf); observer.disconnect();
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerdown', move);
      window.removeEventListener('pointerup', lift); window.removeEventListener('pointercancel', lift); document.removeEventListener('pointerleave', lift);
      if (mask) release(mask.group);
      release(person); photo.dispose(); depth.dispose(); heatTexture.dispose(); maskScene.environment?.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    }
  };
}
export type Stage = Awaited<ReturnType<typeof createStage>>;
