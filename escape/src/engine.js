// The Great Escape: every slide, played live over the film-rendered hall.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { builders } from './cells.js';

const { gsap, SLIDES, NAMES, LADDER, TABLE } = window;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const W = 1920, H = 1080;
const $ = (s) => document.querySelector(s);

// same camera as the Blender render, so live models sit exactly in the picture
const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(36 * H / W / 2 / 56)), W / H, .1, 100);
camera.position.set(-1.8, 3.6, 15.4);
camera.lookAt(0, 2.3, 0);
camera.setViewOffset(W, H, -.2 * W, 0, W, H);

const renderer = new THREE.WebGLRenderer({ canvas: $('canvas'), alpha: true, antialias: true });
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = .86;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();

const sun = new THREE.DirectionalLight(0xfff0d6, 2.6);
sun.position.set(-3.3, 6.1, 7.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 6;
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
sun.shadow.normalBias = .02;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: .28, color: 0x223044 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = .004;
floor.receiveShadow = true;
scene.add(sun, floor);

const std = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .4, ...o });
const lit = (color, i = 2.2) => std(color, { emissive: color, emissiveIntensity: i });
const clear = (color, opacity) => std(color, { transparent: true, opacity, roughness: .03, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.5 });
const metal = (color, roughness, o = {}) => std(color, { metalness: 1, roughness, ...o });
const MATS = {
  ceramic: metal('#c9d2dd', .14, { clearcoat: 1, clearcoatRoughness: .05 }), graphite: metal('#39424f', .2),
  gloss_black: std('#05070a', { roughness: .03, clearcoat: 1 }), brushed_alu: metal('#9aa6b4', .22),
  amber: metal('#ffac14', .16, { clearcoat: .8 }), cobalt: metal('#2a62e0', .18, { clearcoat: .8 }),
  pane: clear('#dff2fb', .13), lens: std('#bfe3ff', { transparent: true, opacity: .07, roughness: .02, depthWrite: false, envMapIntensity: 1.6 }),
  led_cyan: lit('#14c8ff', 3.6), led_amber: lit('#ffb224'), glow: lit('#ff9a1f', 2.6),
  rubber: std('#14171c', { roughness: .45 }), wallface: metal('#a7b3c2', .24),
  cloth: std('#191c22', { roughness: .82, sheen: .5, sheenColor: '#6d7688', sheenRoughness: .6 }), cloth_dark: std('#0d0f13', { roughness: .92 }),
  void: new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false }),
  rope: std('#c8102e', { roughness: .5, sheen: 1, sheenColor: '#ff8a8a' }), sand: std('#e3c58c', { roughness: .95 }),
  ok: lit('#1fbf66', 1.4), no: lit('#ff2d20', 1.6),
};

const gltf = new GLTFLoader();
async function model(name) {
  const file = await gltf.loadAsync(`assets/${name}.glb`), root = file.scene;
  root.animations = file.animations;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = MATS[o.material.name];
    if (m) o.material = m;
    o.castShadow = o.material !== MATS.pane && o.material !== MATS.lens;
    o.receiveShadow = o.castShadow;
  });
  return root;
}

const [env, pixG, cage, hackerG, robotsG, droneG] = await Promise.all([
  new HDRLoader().loadAsync('assets/env.hdr'), model('pix'), model('cell'), model('hacker'), model('robots'), model('drone'),
]);
env.mapping = THREE.EquirectangularReflectionMapping;
scene.environment = env;
scene.environmentIntensity = .72;

const pix = new THREE.Group(); pix.add(pixG); pix.position.set(0, 2.15, 0); pix.scale.setScalar(.92);
const hacker = new THREE.Group(); hacker.add(hackerG); hacker.position.set(-2.4, 0, 1.7); hacker.rotation.y = .7; hacker.scale.setScalar(.98);
scene.add(pix, hacker);
// PIX gets its own shell and lights, so infecting it never recolours the cells
const shell = MATS.ceramic.clone(), shellColor = shell.color.clone(), eyeLed = MATS.led_cyan.clone();
pixG.traverse((o) => { if (o.material === MATS.ceramic) o.material = shell; else if (o.material === MATS.led_cyan) o.material = eyeLed; });
const part = (g, n) => g.getObjectByName(n);
const iris = part(pixG, 'iris');
iris.children.forEach((c) => { c.position.y -= .04; });
const eyeHolder = new THREE.Group(); eyeHolder.position.y = .04; iris.parent.add(eyeHolder); eyeHolder.add(iris);
hackerG.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; });

// motion captured performers (Quaternius, CC0): an idle that never stops, with acted moments cross-faded over it
function actor(root, base, moods = []) {
  const mixer = new THREE.AnimationMixer(root);
  let current, queue = [], wait = 6, n = 0;
  const fade = (name, seconds) => {
    const next = mixer.clipAction(THREE.AnimationClip.findByName(root.animations, name));
    next.reset().setLoop(name === base ? THREE.LoopRepeat : THREE.LoopOnce);
    next.clampWhenFinished = true;
    if (next !== current) { next.fadeIn(seconds); current?.fadeOut(seconds); }
    next.play();
    current = next;
  };
  mixer.addEventListener('finished', (e) => { if (e.action === current) fade(queue.shift() ?? base, .3); });
  fade(base, 0);
  return {
    act(...names) { queue = names.slice(1); fade(names[0], .22); wait = 7; },
    rest() { queue = []; fade(base, .4); wait = 6; },
    update(dt) {
      if (moods.length && current.getClip().name === base && (wait -= dt) < 0) { this.act(moods[n++ % moods.length]); wait = 5 + Math.random() * 4; }
      mixer.update(dt);
    },
  };
}
const villain = actor(hackerG, 'Idle_FoldArms_Loop', ['Idle_TalkingPhone_Loop', 'Idle_Rail_Call', 'Idle_No_Loop']);
const headBone = part(hackerG, 'Head'), up = new THREE.Vector3(), spin = new THREE.Quaternion();
let punches = 0;

// the defenders: three robots in one file, all on the same skeleton
function defender(name, base, moods) {
  const rig = cloneRig(robotsG), g = new THREE.Group();
  rig.animations = robotsG.animations;
  for (const other of ['keeper', 'warden', 'sysadmin']) if (other !== name) part(rig, other).removeFromParent();
  rig.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  g.add(rig);
  g.visible = false;
  scene.add(g);
  return Object.assign(actor(rig, base, moods), { g });
}
const cast = {
  keeper: defender('keeper', 'Idle_Lantern_Loop', ['Idle_TalkingPhone_Loop']),
  warden: defender('warden', 'Idle_FoldArms_Loop', ['Idle_No_Loop', 'Yes']),
  sysadmin: defender('sysadmin', 'Idle_Lantern_Loop', ['Yes']),
};

const make = builders(MATS);
// the watcher drone, with a scanning beam under it
const watcher = { group: new THREE.Group(), body: droneG, rotors: ['rotor_l', 'rotor_r'].map((n) => part(droneG, n)) };
watcher.beam = new THREE.Mesh(new THREE.ConeGeometry(.75, 1.9, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0x2fc4ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
watcher.beam.position.y = -1.05;
droneG.add(watcher.beam);
watcher.group.add(droneG);
watcher.group.visible = false;
scene.add(watcher.group);
const flag = { scan: 0 };

// force field round the title cell: hexagons that light up where it is hit
const field = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.72, 3.25, 96, 1, true), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { time: { value: 0 }, age: { value: 9 }, hitAt: { value: new THREE.Vector2(.25, .5) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `
    varying vec2 vUv; uniform float time, age; uniform vec2 hitAt;
    float hex(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.) * .5; p = abs(fract(p) - .5); return abs(max(p.x * 1.5 + p.y, p.y * 2.) - 1.); }
    void main(){
      float edge = 1. - smoothstep(0., .09, hex(vUv * vec2(38., 11.)));
      vec2 d = vUv - hitAt; d.x = (fract(d.x + .5) - .5) * 3.3;
      float r = length(d);
      float wave = exp(-pow((r - age * 1.5) * 9., 2.)) * exp(-age * 2.2);
      float flash = exp(-r * r * 9.) * exp(-age * 5.);
      float scan = exp(-pow((fract(vUv.y - time * .16) - .5) * 16., 2.));
      float a = edge * (.05 + scan * .38 + wave * 1.6 + flash) + wave * .45 + flash * .5;
      vec3 c = mix(vec3(.02,.55,1.), vec3(1.,.52,.02), clamp(wave * 1.6 + flash * 1.6, 0., 1.));
      gl_FragColor = vec4(c, clamp(a, 0., .92) * smoothstep(0., .08, vUv.y) * smoothstep(1., .92, vUv.y));
    }`,
}));
field.position.y = 2.2;
const title = new THREE.Group();
title.add(cage, field);
let hitAge = 9;

// smooth random motion: unlike stacked sines it never visibly repeats
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const noise = (t, seed = 0) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return (hash(i + seed * 57) * (1 - u) + hash(i + 1 + seed * 57) * u) * 2 - 1; };

// PIX: blinks, glances, squashes on impact and looks at whoever hit it
const eye = { open: 1, wide: 1, stare: 0, squash: 0 };
let nextBlink = 2;
function blink() {
  gsap.timeline().to(eye, { open: .06, duration: .07, ease: 'power2.in' }).to(eye, { open: 1, duration: .16, ease: 'back.out(2)' });
}
const mouse = new THREE.Vector2();
function animatePix(t, dt) {
  const k = 1 - Math.exp(-6 * dt);
  if (t > nextBlink) { blink(); nextBlink = t + 1.6 + Math.random() * 3.4; }
  const lookX = mouse.x * (1 - eye.stare) - .9 * eye.stare, lookY = mouse.y * (1 - eye.stare) - .15 * eye.stare;
  const vx = pix.position.x - (pix.userData.x ?? pix.position.x), vz = pix.position.z - (pix.userData.z ?? pix.position.z);
  pix.userData.x = pix.position.x; pix.userData.z = pix.position.z;
  pixG.position.set(noise(t * .7, 1) * .06, noise(t * .9, 2) * .11 + Math.sin(t * 1.5) * .04, noise(t * .6, 3) * .05);
  pixG.rotation.y += (-.24 + lookX * .6 + noise(t * .5, 4) * .09 - pixG.rotation.y) * k;
  pixG.rotation.x += (-lookY * .28 + noise(t * .6, 5) * .05 + vz * 2.5 - pixG.rotation.x) * k;
  pixG.rotation.z += (-vx * 4.5 + noise(t * .4, 6) * .05 - pixG.rotation.z) * k;  // banks into the move
  const sq = eye.squash;
  pixG.scale.set(1 + sq * .16, 1 - sq * .2, 1 + sq * .16);
  iris.position.x += (lookX * .085 + noise(t * 3, 7) * .012 - iris.position.x) * k * 2.5;
  iris.position.y += (lookY * .06 + .04 * (1 - eye.open) + noise(t * 3, 8) * .012 - iris.position.y) * k * 2.5;
  iris.scale.set(eye.wide, eye.wide * eye.open, 1);
}

// ---- sound: generated here, so nothing to download; silent until a key or a click ----
let ac, master, muted = false;
function unlock() {
  if (!ac) { ac = new AudioContext(); master = ac.createGain(); master.gain.value = .3; master.connect(ac.destination); }
  if (ac.state === 'suspended') ac.resume();
}
function voice(source, at, dur, peak, filter) {
  const g = ac.createGain();
  g.gain.setValueAtTime(peak, at);
  g.gain.exponentialRampToValueAtTime(.001, at + dur);
  if (filter) source.connect(filter).connect(g); else source.connect(g);
  g.connect(master);
  source.start(at);
  source.stop(at + dur);
}
function tone(freq, at, dur, type, peak, end = freq) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  o.frequency.exponentialRampToValueAtTime(end, at + dur);
  voice(o, at, dur, peak);
}
function hiss(at, dur, peak, cutoff) {
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = cutoff;
  voice(src, at, dur, peak, f);
}
function sfx(name) {
  if (!ac || muted) return;
  const t = ac.currentTime;
  if (name === 'alarm') for (let i = 0; i < 4; i++) tone(i % 2 ? 520 : 690, t + i * .16, .15, 'square', .22);
  else if (name === 'slam') { hiss(t, .35, .9, 900); tone(90, t, .45, 'sine', 1, 38); }
  else { hiss(t, .09, .6, 2600); tone(150, t, .18, 'triangle', .7, 60); }
}

// ---- acting ----
const say = (t) => { const c = $('#say'); c.textContent = t; gsap.fromTo(c, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: .35, ease: 'back.out(2)' }); };
function shake() {
  if (!reduced) gsap.fromTo('.world', { x: 14, y: -8 }, { x: 0, y: 0, duration: .6, ease: 'elastic.out(1,.25)', overwrite: 'auto' });
}
function flash(color) {
  if (!reduced) gsap.fromTo('#flash', { opacity: .75, backgroundColor: color }, { opacity: 0, duration: .7, ease: 'power2.out', overwrite: true });
}
// he turns to face PIX, strikes, then turns back to the room
function attack() {
  const heavy = punches++ % 2;
  villain.act(...(heavy ? ['OverhandThrow'] : ['Melee_Hook', 'Melee_Hook_Rec']));
  gsap.timeline()
    .to(hacker.rotation, { y: 1.2, duration: .3, ease: 'power2.out', overwrite: 'auto' })
    .to(hacker.rotation, { y: .7, duration: .8, ease: 'sine.inOut' }, '+=.9');
  return heavy ? .45 : .12;  // how long until the blow lands
}
let busy = false, line;
function seq(delay = 0) {
  busy = true;
  line = gsap.timeline({ delay, onComplete: () => { busy = false; } });
  return line;
}
const hit = () => { sfx('hit'); shake(); };
const hop = (tl, h, dur, pos) => tl.to(pix.position, { y: `+=${h}`, duration: dur / 2, ease: 'power2.out', yoyo: true, repeat: 1 }, pos);
// wind up, rush the wall, squash, spring back
function charge(to, onHit, delay = 0) {
  const home = pix.position.clone();
  return seq(delay)
    .to(eye, { wide: 1.3, stare: 1, duration: .14 }, 0)
    .to(pix.position, { x: home.x - (to.x - home.x) * .3, z: home.z - (to.z - home.z) * .3, duration: .22, ease: 'power2.out' }, 0)
    .to(pix.position, { x: to.x, z: to.z, duration: .2, ease: 'power4.in' })
    .call(() => { onHit(); hit(); })
    .to(eye, { squash: 1, open: .12, duration: .06 }, '<')
    .to(pix.position, { x: home.x, z: home.z, duration: 1.15, ease: 'elastic.out(1,.42)' })
    .to(eye, { squash: 0, open: 1, wide: 1, duration: .7, ease: 'elastic.out(1,.4)' }, '<')
    .to(eye, { stare: 0, duration: .6 }, '+=.2');
}
const ripple = () => { hitAge = 0; field.material.uniforms.hitAt.value.set(.17, .45); };
function push() {
  if (busy) return;
  charge({ x: 1.02, z: .25 }, () => { say('Zap. PIX bounces off the field.'); ripple(); gsap.delayedCall(.7, () => villain.act('Idle_No_Loop')); }, attack());
}

// ---- the cells, one entry per scene: where PIX sits, who is there, what the buttons do ----
const HACKER = [-2.35, 1.1], GUARD = [2.05, -.8, -.5];
const loose = make.loose(), chroot = make.chroot(), sandbox = make.sandbox(), container = make.container(),
  microvm = make.microvm(), vm = make.vm(), special = make.special(), layers = make.layers();
const st = { spread: 1, heat: 0, outside: false, netAllowed: false, slow: false, saved: false, sealed: false, held: false, walls: 0 };
let request;

function ask(name, ok) {
  if (busy) return;
  const cube = request = make.request(ok), lamp = sandbox.lamp;
  cube.position.set(.3, 2, .3);
  scene.add(cube);
  say('PIX asks: ' + name + '…');
  if (!ok) attack();
  const tl = seq().to(flag, { scan: 1, duration: .2 })
    .fromTo(cube.scale, { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1, duration: .25, ease: 'back.out(3)' }, 0)
    .to(cube.position, { x: 1.2, duration: .7, ease: 'power1.in' })
    .to(cube.rotation, { x: 5, y: 3, duration: 1.7 }, 0)
    .call(() => { lamp.color.set(ok ? '#1fbf66' : '#ff2d20'); lamp.emissive.copy(lamp.color); say((ok ? 'Allowed: ' : 'Refused: ') + name + '.'); sfx('hit'); if (!ok) shake(); });
  if (ok) tl.to(cube.position, { x: 2.9, duration: .7 });
  else tl.to(cube.position, { x: 0, duration: .7, ease: 'power2.out' }).to(cube.position, { y: .4, duration: .7, ease: 'bounce.out' }, '<');
  tl.to(cube.scale, { x: 0, y: 0, z: 0, duration: .25 }).to(flag, { scan: 0, duration: .3 }, '<')
    .call(() => { scene.remove(cube); lamp.color.copy(MATS.glow.color); lamp.emissive.copy(MATS.glow.emissive); });
}

function paint(sick) {
  shell.color.set(sick ? '#4f8a1c' : shellColor);
  eyeLed.color.set(sick ? '#9dff2a' : '#14c8ff');
  eyeLed.emissive.copy(eyeLed.color);
}

function addWall() {
  if (st.walls >= 3) { st.walls = 0; layers.walls.forEach((w) => { w.visible = false; }); return say('All walls removed.'); }
  const w = layers.walls[st.walls++], text = ['A sandbox.', 'Inside a container.', 'Inside a virtual machine. Three walls to break.'][st.walls - 1];
  w.visible = true;
  gsap.fromTo(w.position, { y: 7 }, { y: 0, duration: .7, ease: 'bounce.out' });
  gsap.delayedCall(.28, () => { if (w.visible) { shake(); sfx('slam'); say(text); } });
}

const STAGES = {
  title: { group: title, hacker: [-2.4, 1.7], actions: [['Push the field', push]] },
  escapes: { group: title, actions: [['Push the field', push]] },
  ladder: { wide: true },
  table: { wide: true },
  loose: {
    group: loose.group,
    actions: [
      ['Grab every file', () => {
        if (busy) return;
        say('Nothing stops it. Every file is within reach.');
        attack();
        const tl = seq().to(st, { spread: 1.55, duration: .5, ease: 'back.out(2)' }).to(eye, { wide: 1.35, duration: .2 }, 0).call(hit)
          .to(st, { spread: 1, duration: 1, ease: 'elastic.out(1,.5)' }, '+=.5').to(eye, { wide: 1, duration: .4 }, '<');
        hop(tl, .55, .9, 0);
      }],
      ['Eat the CPU', () => {
        if (busy) return;
        say('One greedy program starves all the others.');
        villain.act('Yes');
        seq().to(pix.scale, { x: 1.45, y: 1.45, z: 1.45, duration: .9, ease: 'elastic.out(1,.4)' }).to(st, { heat: 1, spread: .7, duration: .6 }, 0)
          .to(pix.scale, { x: .92, y: .92, z: .92, duration: .7, ease: 'power2.inOut' }, '+=2.2').to(st, { heat: 0, spread: 1, duration: .7 }, '<');
      }],
    ],
    tick(t) {
      loose.folders.forEach((f, i) => {
        const h = f.userData.home, a = t * .28, c = Math.cos(a), s = Math.sin(a);
        f.position.set((h.x * c - h.z * .6 * s) * st.spread, h.y + Math.sin(t * 1.3 + i) * .09, (h.x * s * .6 + h.z * c) * st.spread);
        f.rotation.set(Math.sin(t + i) * .12, Math.sin(t * .7 + i * 2) * .4, (st.spread - 1) * (i % 2 ? 4 : -4));
        f.scale.setScalar(1 - st.heat * .45);
      });
      MATS.led_amber.emissiveIntensity = 2.2 + st.heat * (5 + Math.sin(t * 20) * 2);
    },
  },
  chroot: {
    group: chroot.group, keeper: GUARD,
    actions: [
      ['Walk out (as root)', () => {
        if (busy || st.outside) return;
        st.outside = true;
        villain.act('Yes');
        const tl = seq().to(pix.position, { z: 1.4, duration: .7, ease: 'power1.inOut' }).to(pix.position, { x: .9, z: 3, duration: .8, ease: 'power2.out' })
          .call(() => { say('Escaped. chroot never was a security wall.'); cast.keeper.act('Idle_No_Loop'); sfx('hit'); });
        hop(tl, .25, .35, 0); hop(tl, .25, .35, .4); hop(tl, .25, .35, .8); hop(tl, .7, .5, 1.5);
      }],
      ['Back inside', () => {
        if (busy) return;
        st.outside = false;
        seq().to(pix.position, { x: 0, y: 2.15, z: 0, duration: 1, ease: 'power2.inOut' }).call(() => say('Back inside.'));
      }],
    ],
  },
  sandbox: {
    group: sandbox.group, drone: true, pix: [-.35, 2.15, 0],
    actions: [
      ['Draw on screen', () => ask('draw on the screen', true)],
      ['Read my photos', () => ask('read your photos', false)],
      ['Send data out', () => ask('send data to the internet', st.netAllowed)],
      ['Change the policy', () => { if (busy) return; st.netAllowed = !st.netAllowed; sfx('hit'); say('Policy changed: network ' + (st.netAllowed ? 'allowed. A wrong rule opens a hole.' : 'refused.')); }],
    ],
  },
  container: {
    group: container.group, warden: [1.15, -2.2, -.3], hacker: [-2.55, 1.35], pix: [.34, .96, .17], size: .48,
    actions: [
      ['Jump on the floor', () => {
        if (busy) return;
        const land = st.slow ? 1.6 : .55;
        const tl = seq().call(() => { say('All three containers shake: one kernel holds them all.'); sfx('slam'); shake(); }, null, land)
          .fromTo(container.group.position, { x: -.09 }, { x: 0, duration: .8, ease: 'elastic.out(1,.15)', immediateRender: false }, land);
        hop(tl, st.slow ? .3 : .8, land, 0);
      }],
      ['Limit the CPU (cgroups)', () => { if (busy) return; st.slow = !st.slow; sfx('hit'); cast.warden.act('Yes'); say(st.slow ? 'cgroups: PIX now gets a small slice of CPU.' : 'Limit removed.'); }],
      ['Kernel bug!', () => {
        if (busy) return;
        say('One kernel bug, and every container is exposed.');
        const lands = attack(), k = container.kernel;
        k.emissive.set('#ff1500');
        const tl = seq(lands).call(() => { flash('#ff3b21'); sfx('slam'); shake(); cast.warden.act('Idle_No_Loop'); })
          .fromTo(k, { emissiveIntensity: 2.4 }, { emissiveIntensity: 0, duration: 2.2, immediateRender: false }, 0);
        container.boxes.forEach((b, i) => tl.to(b.rotation, { z: [.16, -.1, -.18][i], duration: .25, ease: 'power3.out', yoyo: true, repeat: 1, repeatDelay: .7 }, i * .08));
        hop(tl, 1.1, .9, 0);
      }],
    ],
  },
  microvm: {
    group: microvm.group,
    actions: [
      ['Boot a new one', () => {
        if (busy) return;
        say('Booting its own tiny kernel…');
        seq().fromTo(microvm.bubble.scale, { x: .05, y: .05, z: .05 }, { x: 1, y: 1, z: 1, duration: 1, ease: 'back.out(1.7)' })
          .fromTo(pix.scale, { x: 0, y: 0, z: 0 }, { x: .92, y: .92, z: .92, duration: .7, ease: 'back.out(2)' }, .35)
          .call(() => { say('Ready. Own kernel, in a fraction of a second.'); sfx('hit'); });
      }],
      ['Hit the glass', () => {
        if (busy) return;
        charge({ x: .7, z: .2 }, () => say('Behind this glass is a whole separate kernel.'), attack())
          .to(microvm.bubble.scale, { x: 1.09, y: .93, duration: .09, yoyo: true, repeat: 3 }, .42);
      }],
    ],
  },
  vm: {
    group: vm.group, sysadmin: [2.3, .3, -.6],
    actions: [
      ['Charge the glass', () => { if (busy) return; charge({ x: .1, z: .75 }, () => { say('Bonk. Only the hypervisor is on the other side.'); flash('#bfe6ff'); }, attack()); }],
      ['Take a snapshot', () => { if (busy) return; st.saved = true; flash('#ffffff'); sfx('hit'); cast.sysadmin.act('Yes'); say('Snapshot saved: a photo of the whole machine.'); }],
      ['Catch malware', () => { if (busy) return; paint(true); villain.act('Yes'); cast.sysadmin.act('Idle_No_Loop'); flash('#7ddb2c'); hit(); say('PIX is infected. It stays inside the machine.'); }],
      ['Restore', () => {
        if (busy) return;
        if (!st.saved) return say('Take a snapshot first.');
        paint(false); flash('#ffffff'); sfx('hit'); cast.sysadmin.act('Yes'); hop(seq(), .5, .5, 0);
        say('Restored to the snapshot. The infection is gone.');
      }],
    ],
  },
  special: {
    group: special.group,
    actions: [
      ['The system peeks (enclave)', () => {
        st.sealed = !st.sealed;
        gsap.to(special.skin, { opacity: st.sealed ? .97 : .17, duration: .5 });
        special.skin.color.set(st.sealed ? '#10151d' : '#4aa8ff');
        attack(); sfx('slam');
        say(st.sealed ? 'Enclave: even the operating system sees nothing.' : 'Without an enclave, the system can look inside.');
      }],
      ['Hand it a tool (Wasm)', () => {
        st.held = !st.held;
        special.tool.visible = st.held;
        if (st.held) gsap.fromTo(special.tool.scale, { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1, duration: .7, ease: 'back.out(3)' });
        sfx('hit');
        say(st.held ? 'WebAssembly can use this one tool, only because the host gave it.' : 'Tool taken back. PIX can reach nothing outside.');
      }],
    ],
    tick(t) { special.tool.rotation.set(t * .6, t, 0); special.tool.position.y = 1.5 + Math.sin(t * 2) * .12; special.shell.rotation.y = t * .12; },
  },
  layers: {
    group: layers.group, keeper: [2.05, .6, -.6], warden: [-1.55, -2.6, .5], sysadmin: [1.6, -2.7, -.4], drone: true, size: .72,
    actions: [
      ['Add a wall', addWall],
      ['PIX attacks', () => {
        if (busy) return;
        charge({ x: .55, z: .2 }, () => { say(st.walls ? 'Breaking one wall only reaches the next one.' : 'No wall yet: PIX is free.'); cast.keeper.act('Yes'); }, attack());
      }],
    ],
  },
};
Object.values(STAGES).forEach((s) => { if (s.group && !s.group.parent) { s.group.visible = false; scene.add(s.group); } });
const keyOf = (s) => (s.ladder ? 'ladder' : s.table ? 'table' : s.scene === 'title' ? (s.cover ? 'title' : 'escapes') : s.scene);

// ---- slides ----
let at = 0, beat = 0, demoed = false, cold = false, shown = null, stage = null, notesWin;

function drop(group, d, wait = .4) {
  gsap.killTweensOf(group.position);
  group.visible = true;
  gsap.fromTo(group.position, { x: 0, y: d ? 9 : 0 }, { y: 0, duration: .9 * d, delay: wait * d, ease: 'bounce.out' });
  if (d) gsap.delayedCall(wait + .33, () => { if (shown === group) { shake(); sfx('slam'); } });
}
function swap(group, d) {
  if (shown === group) return;
  const old = shown;
  shown = group;
  if (old) {
    gsap.killTweensOf(old.position);
    gsap.to(old.position, { y: 9, duration: .5 * d, ease: 'power3.in', onComplete: () => { old.visible = false; } });
  }
  if (group) drop(group, d);
}

function markup(slide, key) {
  const head = `<h1>${slide.cover ? slide.title.replace(/ (?=\S+$)/, '<br>') : slide.title}</h1><div class="stripe"></div>`;
  if (key === 'ladder') return head + '<ol class="ladder">' + LADDER.map(([n, t, pct]) => `<li class="point"><b>${n}</b><span><i style="width:${pct}%"></i></span><em>${t}</em></li>`).join('') + '</ol>';
  if (key === 'table') {
    const [cols, ...rows] = TABLE;
    return head + '<table><tr>' + cols.map((c) => `<th scope="col">${c}</th>`).join('') + '</tr>' + rows.map(([n, level, cost, ease]) =>
      `<tr class="row"><th scope="row">${n}</th><td class="dots" aria-label="${level} out of 5">${'●'.repeat(level)}<s>${'●'.repeat(5 - level)}</s></td><td>${cost}</td><td>${ease}</td></tr>`).join('') + '</table>';
  }
  return head
    + (slide.lead ? `<p class="lead">${slide.lead}</p>` : '')
    + (slide.points || []).map(([h, t]) => `<div class="point"><h3>${h}</h3><p>${t}</p></div>`).join('')
    + (slide.cover ? `<small>Presented by ${NAMES.A} and ${NAMES.B}</small>` : '');
}

// a hazard-striped title card sweeps across when a new cell begins
function chapter(title) {
  const card = $('#card');
  card.textContent = title;
  gsap.timeline({ onStart: () => { card.hidden = false; }, onComplete: () => { card.hidden = true; } })
    .fromTo(card, { xPercent: -101 }, { xPercent: 0, duration: .35, ease: 'power3.in' })
    .to(card, { xPercent: 101, duration: .45, ease: 'power3.out' }, '+=.55');
}

function show(i, first) {
  const forwards = i > at;
  at = i; beat = 0; demoed = false; cold = false;
  const slide = SLIDES[i], key = keyOf(slide), d = reduced || first ? 0 : 1, copy = $('#copy');
  stage = STAGES[key];
  // stop whatever was playing and put everything back
  line?.kill(); busy = false;
  if (request) { scene.remove(request); request = null; }
  gsap.killTweensOf([pix.position, pix.scale, hacker.rotation, special.skin, st]);
  Object.assign(st, { spread: 1, heat: 0, outside: false, netAllowed: false, slow: false, saved: false, sealed: false, held: false, walls: 0 });
  Object.assign(eye, { open: 1, wide: 1, stare: 0, squash: 0 });
  flag.scan = 0;
  paint(false);
  MATS.led_amber.emissiveIntensity = 2.2;
  container.kernel.emissiveIntensity = 0;
  container.boxes.forEach((b) => { b.rotation.z = 0; });
  microvm.bubble.scale.setScalar(1);
  special.tool.visible = false; special.skin.opacity = .17; special.skin.color.set('#4aa8ff');
  sandbox.lamp.color.copy(MATS.glow.color); sandbox.lamp.emissive.copy(MATS.glow.emissive);
  layers.walls.forEach((w) => { w.visible = false; w.position.y = 0; });
  if (!first) { villain.rest(); blink(); }

  $('#stage').classList.toggle('wide', !!stage.wide);
  $('#stage').classList.remove('cold');
  copy.className = slide.cover ? 'cover' : stage.wide ? 'full' : 'inner';
  copy.innerHTML = markup(slide, key);
  copy.style.transform = '';
  copy.style.transform = `scale(${Math.min(1, (H - copy.offsetTop - 110) / copy.scrollHeight)})`;
  const actions = stage.actions || [];
  $('#actions').replaceChildren(...actions.map(([label, run], n) => Object.assign(document.createElement('button'), { textContent: `${n + 1}. ${label}`, onclick: (e) => { e.target.blur(); run(); } })));
  $('#say').textContent = slide.reveal ? '' : slide.way || '';

  swap(stage.group || null, d);
  const [px, py, pz] = stage.pix || [0, 2.15, 0], size = stage.size || .92;
  pix.visible = hacker.visible = !stage.wide;
  gsap.to(pix.position, { x: px, y: py, z: pz, duration: .8 * d, ease: 'power3.inOut' });
  gsap.to(pix.scale, { x: size, y: size, z: size, duration: .8 * d, ease: 'back.out(1.6)' });
  const [hx, hz] = stage.hacker || HACKER;
  gsap.to(hacker.position, { x: hx, z: hz, duration: 1.1 * d, ease: 'power2.inOut' });
  hacker.rotation.y = .7;
  for (const [who, def] of Object.entries(cast)) {
    const spot = stage[who];
    def.g.visible = !!spot;
    gsap.killTweensOf(def.g.scale);
    if (!spot) continue;
    def.g.position.set(spot[0], 0, spot[1]);
    def.g.rotation.y = spot[2];
    def.g.scale.setScalar(1.22);
    def.rest();
    if (d) gsap.from(def.g.scale, { x: 0, y: 0, z: 0, duration: .6, delay: .7, ease: 'back.out(1.8)' });
  }
  watcher.group.visible = !!stage.drone;

  // only the slides marked reveal keep their points back for the presenter
  if (slide.reveal) gsap.set('#copy .point', { opacity: 0 });
  if (d) {
    gsap.fromTo('.world', { scale: 1.07 }, { scale: 1, duration: 2.2, ease: 'power3.out' });
    gsap.from(slide.reveal ? '#copy > :not(.point, .ladder)' : '#copy > *', { y: 46, opacity: 0, duration: .7, ease: 'power3.out', stagger: .08 });
    if (stage === STAGES.table) gsap.from('#copy .row', { x: -60, opacity: 0, duration: .5, stagger: .12, delay: .3, ease: 'power3.out' });
    if (forwards && slide.card) chapter(slide.title);
  }
  // the title opens cold: PIX is free until the presenter presses
  if (first && slide.cover && !reduced) {
    cold = true;
    shown.visible = false;
    $('#stage').classList.add('cold');
  }
  notes();
}

function forward() {
  const slide = SLIDES[at], key = keyOf(slide);
  if (cold) {
    cold = false;
    sfx('alarm');
    flash('#ff3b21');
    drop(shown, 1, .55);
    gsap.delayedCall(.95, () => { $('#stage').classList.remove('cold'); gsap.from('#copy > *', { y: 46, opacity: 0, duration: .7, ease: 'power3.out', stagger: .08 }); });
    return;
  }
  const points = document.querySelectorAll('#copy .point');
  if (slide.reveal && beat < points.length) {
    gsap.fromTo(points[beat++], { x: -50, opacity: 0 }, { x: 0, opacity: 1, duration: .5, ease: 'power3.out' });
    sfx('hit');
    if (key === 'escapes') push();
    else if (key === 'layers' && [1, 2, 4].includes(beat)) addWall();
    if (beat === points.length && slide.way) { const here = at; gsap.delayedCall(key === 'escapes' ? 1.7 : .5, () => { if (at === here) say(slide.way); }); }
  } else if (!slide.reveal && !demoed && stage.actions) { demoed = true; stage.actions[0][1](); }
  else if (at < SLIDES.length - 1) show(at + 1);
}
const back = () => { if (at) show(at - 1); };

// presenter window: who speaks, what to say, what comes next
function notes() {
  if (!notesWin || notesWin.closed) return;
  const s = SLIDES[at], doc = notesWin.document, el = (tag, text, css) => Object.assign(doc.createElement(tag), { textContent: text, style: css || '' });
  doc.title = 'Presenter notes';
  doc.body.style.cssText = 'font-family:Segoe UI,sans-serif;background:#0f1722;color:#eef2f7;padding:32px';
  doc.body.replaceChildren(el('p', `Slide ${at + 1} of ${SLIDES.length}. ${NAMES[s.who]} speaks.`), el('h1', s.title), el('p', s.notes, 'font-size:26px;line-height:1.5'),
    el('p', 'Next: ' + (SLIDES[at + 1]?.title || 'questions'), 'color:#ffcf66'));
}

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  unlock();
  const k = e.key.toLowerCase();
  if (['arrowright', 'pagedown', ' ', 'enter'].includes(k)) { e.preventDefault(); forward(); }
  else if (['arrowleft', 'pageup'].includes(k)) back();
  else if (k === 'f') document.documentElement.requestFullscreen();
  else if (k === 'b' || k === '.') $('#black').hidden = !$('#black').hidden;
  else if (k === 'm') muted = !muted;
  else if (k === 'n') { notesWin = open('', 'notes', 'width=720,height=520'); notes(); }
  else if (!cold) stage.actions?.[Number(e.key) - 1]?.[1]();
});
$('#next').onclick = forward;
$('#prev').onclick = back;

// click PIX and it notices
const ray = new THREE.Raycaster(), tap = new THREE.Vector2();
addEventListener('pointerdown', (e) => {
  unlock();
  if (e.target.closest('button') || busy || !pix.visible) return;
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(tap.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
  if (!ray.intersectObject(pix, true).length) return;
  hop(seq(), .5, .45, 0); sfx('hit'); blink(); say('Hey! PIX noticed you.');
});
addEventListener('pointermove', (e) => mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1)));
const fit = () => { const s = Math.min(innerWidth / W, innerHeight / H); $('#stage').style.transform = `translate(-50%,-50%) scale(${s})`; };
addEventListener('resize', fit); fit();

let last = performance.now(), t = 0;
function frame(dt) {
  if (!reduced) t += dt;
  animatePix(t * (st.slow ? .3 : 1), dt);
  hitAge += dt;
  field.material.uniforms.time.value = t;
  field.material.uniforms.age.value = hitAge;
  // the room light turns slowly, so highlights keep sliding across the metal
  scene.environmentRotation.y = Math.sin(t * .23) * .5 + mouse.x * .25;
  const step = reduced ? 0 : dt;
  villain.update(step);
  // on top of the recording, he turns his head after the pointer (about the world's up, not the bone's own axis)
  hackerG.updateMatrixWorld(true);
  headBone.rotateOnAxis(up.set(0, 1, 0).applyQuaternion(spin.copy(headBone.getWorldQuaternion(spin)).invert()), mouse.x * .3);
  for (const def of Object.values(cast)) if (def.g.visible) def.update(step);
  if (watcher.group.visible) {
    watcher.group.position.set(.5 + noise(t * .4, 11) * .9, 4.05 + noise(t * .7, 12) * .14, -.5 + noise(t * .3, 13) * .4);
    watcher.body.rotation.set(noise(t * .5, 14) * .12, mouse.x * .5 - .2, noise(t * .6, 15) * .14);
    watcher.rotors.forEach((r, i) => { r.rotation.y = t * 40 + i; });
    watcher.beam.material.opacity = flag.scan * .2 + (stage === STAGES.layers ? .05 : 0);
  }
  stage.tick?.(t);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, .05); last = now;
  frame(dt);
});

show(0, true);
document.body.classList.add('ready');
window.__ready = true;
