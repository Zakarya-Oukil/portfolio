/**
 * The 3D hero: the portrait given depth, a real 3D mask on top, a head that follows the pointer, and a mask
 * that opens wherever the pointer sweeps or comes off altogether.
 * This file never touches the page. It runs in a worker (worker.ts), so the page stays quick whatever the
 * graphics card is doing, or on the page itself where workers cannot draw. stage.ts is its other half.
 */
import * as THREE from 'three';
import { createAir } from './air';
import { createFilm, createSettings } from './film';
import { Worn, createFinisher, createShared } from './finish';
import { CX, LAYERS, Mask, PIVOT, VIEW } from './kit';
import { layerUrl, LAYER_NAMES } from './layers';
import { canvas2d, loadMono, picture } from './offpage';
import { createPerson } from './person';
import { createShards } from './shards';
import { createShow } from './show';
import { createSparks } from './sparks';
import { createRoom } from './studio';
import { createSurfaces, draw as drawSurfaces } from './surfaces';
import { DEFAULT_APPEARANCE, resolve } from '../themes/registry';
import type { Theme } from '../themes/types';

const GRID = { w: 100, h: 114 };
const MAX_YAW = .3, MAX_PITCH = .13;
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Where things are, in CSS pixels. The box is where the figure stands, measured from the corner of the hero. */
export interface Layout { w: number; h: number; box: { x: number; y: number; w: number; h: number }; screen: { w: number; h: number }; ratio: number }
export interface Orders {
  layout(next: Layout): void;
  /** The pointer, from the corner of the hero. */
  pointer(x: number, y: number): void;
  lift(): void;
  /** How much of the hero has been scrolled away, 0 to 1. */
  scroll(gone: number): void;
  visible(on: boolean): void;
  /** The big word, already drawn, and where it hangs: left, bottom, width, height as parts of the hero. */
  sign(image: ImageBitmap, at: [number, number, number, number]): void;
  look(theme: string, mask: string): void;
  unmasked(on: boolean): void;
}
export interface News { ready(): void; lost(): void; worn(on: boolean): void; /** How sharp this computer turned out to draw. */ sharp(step: number): void; /** While developing: pictures per second, and how sharp. */ pace?(rate: number, sharp: number): void }

const models = new Map<string, Promise<Mask>>();
/** Models a mask, or hands over the one that was modelled in advance. Each is used once. */
function model(theme: string, mask: string): Promise<Mask> {
  const chosen = resolve(DEFAULT_APPEARANCE, { theme, mask }), key = `${chosen.theme.id}/${chosen.mask.id}`, made = models.get(key) || Promise.all([chosen.mask.load(), loadMono()]).then(([m]) => m.default());
  models.delete(key);
  return made;
}
/** Work that needs no canvas yet: photos, textures, and the mask itself. Called while the page is still being put together. */
export function prepare(theme: string, mask: string) {
  LAYER_NAMES.forEach(name => { picture(layerUrl(name)).catch(() => {}); });
  const made = model(theme, mask), chosen = resolve(DEFAULT_APPEARANCE, { theme, mask }); made.catch(() => {}); models.set(`${chosen.theme.id}/${chosen.mask.id}`, made);
  setTimeout(drawSurfaces);
}

/** `known` is how sharp this computer drew last time, so that it need not be tried out again. `figure` is the sharp canvas over the portrait's box, `wall` the soft one behind it that fills the hero. */
export async function createEngine(figure: OffscreenCanvas | HTMLCanvasElement, wall: OffscreenCanvas | HTMLCanvasElement, news: News, reduce: boolean, known = -1): Promise<Orders & { dispose(): void }> {
  // Nothing here waits for the graphics card. Shaders are all built at once and in the background, while photos, textures and
  // the mask are made ready at the same time; the first picture is drawn when the last of them is done.
  const [renderer, painter] = [figure, wall].map((canvas, i) => {
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: !i, depth: false, stencil: false, powerPreference: 'high-performance' });
    r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;      // film.ts develops the picture itself
    // Asking a shader whether it compiled makes everything wait for it. Add ?shaders to the address to be told.
    r.debug.checkShaderErrors = import.meta.env.DEV && /[?&]shaders/.test(globalThis.location?.search || '');
    return r;
  });

  const surfaces = createSurfaces(), shared = createShared(surfaces), settings = createSettings(), film = createFilm(renderer, surfaces.grime, settings), backdrop = createFilm(painter, surfaces.grime, settings), finisher = createFinisher(renderer, film, shared), room = createRoom(film);
  shared.uRoom.value = room.texture;
  const shards = createShards(shared, finisher.heights), sparks = createSparks(shared), show = createShow(), pose = show.pose;
  show.still(reduce);
  const person = createPerson(shared, settings.uFoot, Math.min(4, renderer.capabilities.getMaxAnisotropy()));

  // Orthographic, like a very long lens: at rest every pixel of the photo lands exactly where it was taken.
  const view = { x: VIEW.x - PIVOT.x, y: PIVOT.y - VIEW.y - VIEW.h, w: VIEW.w, h: VIEW.h }, focus = { x: 0, y: 128 };
  const camera = new THREE.OrthographicCamera(view.x, view.x + view.w, view.y + view.h, view.y, -2000, 2000), still = camera.clone(), wide = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000), close = wide.clone();
  camera.position.z = still.position.z = wide.position.z = close.position.z = 1000; still.updateMatrixWorld(true);
  const set = new THREE.Scene();
  set.add(film.behind, person.group, shards.mesh, sparks.mesh);

  const heat = new Float32Array(GRID.w * GRID.h), trail = new Float32Array(GRID.w * GRID.h), bytes = new Uint8Array(GRID.w * GRID.h * 2);
  const heatTexture = new THREE.DataTexture(bytes, GRID.w, GRID.h, THREE.RGFormat, THREE.UnsignedByteType);      // red opens the mask; green follows behind, and carries the pieces
  heatTexture.magFilter = heatTexture.minFilter = THREE.LinearFilter;
  heatTexture.unpackAlignment = 1; heatTexture.needsUpdate = true;
  shared.uHeat.value = heatTexture;

  let worn: Worn | null = null, mask: Mask | null = null, theme: Theme | null = null, air: ReturnType<typeof createAir> | null = null;
  const aim = new THREE.Vector2(), look = new THREE.Vector2(), target = new THREE.Vector2();
  let stroke: { x: number; y: number } | null = null, warm = false, lastInput = -1e9, unmasked = false, visible = true, raf = 0, start = 0, last = 0, dead = false, dolly = 0, whirl = 0, scrolled = 0, hints = 0, wornSince = 0, signWas = 1, shown = false, told = false, order = 0;

  const brush = (ax: number, ay: number, bx: number, by: number, strength: number) => {
    if (show.state !== 'worn') return;
    const radius = 12.5, steps = Math.max(1, Math.ceil(Math.hypot((bx - ax) * GRID.w, (by - ay) * GRID.h) / 3));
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
    warm = true;
  };

  let at: Layout = { w: 0, h: 0, box: { x: 0, y: 0, w: 1, h: 1 }, screen: { w: 1, h: 1 }, ratio: 1 }, dirty = true, queued: { x: number; y: number } | null = null;
  /** Taken once per frame, however many times the pointer reported in between. */
  const follow = () => {
    if (!queued) return;
    const { x, y } = queued, b = at.box, p = { x: (x - b.x) / b.w, y: (y - b.y) / b.h }; queued = null;
    // Look towards the pointer from wherever the eyes are on screen; far away still turns a little.
    const eyeX = b.x + b.w * (CX - VIEW.x) / VIEW.w, eyeY = b.y + b.h * (265 - VIEW.y) / VIEW.h;
    target.set(Math.tanh((x - eyeX) / (at.screen.w * .34)) * MAX_YAW, Math.tanh((y - eyeY) / (at.screen.h * .55)) * MAX_PITCH);
    if (p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1) { if (stroke) brush(stroke.x, stroke.y, p.x, p.y, 1); stroke = p; } else stroke = null;
  };

  // The sign: the page's own big word, drawn by the page slightly out of focus, so that the figure stands clear of it.
  const sign = new THREE.Texture(), wordRest = new THREE.Vector4(0, 0, 1, 1);
  sign.generateMipmaps = false; sign.minFilter = THREE.LinearFilter; sign.flipY = false;
  // The figure's outline, small and soft: what stands in the way of the light shafts.
  const outline = canvas2d(150, 170), shape = new THREE.CanvasTexture(outline.canvas);
  film.u.uShape.value = shape;

  const crate = (r: THREE.WebGLRenderer, materials: THREE.Material[]) => {
    const all = new THREE.Scene(), plain = new THREE.PlaneGeometry(1, 1);
    materials.forEach(m => all.add(new THREE.Mesh(plain, m)));
    return r.compileAsync(all, still).catch(() => {});
  };
  const built = Promise.all([
    crate(renderer, [...film.shaders(false), ...person.materials, shards.mesh.material, sparks.mesh.material as THREE.Material, ...finisher.shaders()]),
    crate(painter, backdrop.shaders(true))
  ]);
  let ready = false, painted = false, inTheAir: Promise<unknown> = Promise.resolve();
  const photos = person.load().then(images => (['body', 'head'] as const).forEach(name => { const [x, y, w, h] = LAYERS[name], k = 150 / VIEW.w; outline.drawImage(images[name], (x - VIEW.x) * k, (y - VIEW.y) * k, w * k, h * k); shape.needsUpdate = true; }));
  const everything = Promise.all([built, photos, new Promise<void>(done => setTimeout(() => { surfaces.fill(); done(); }))]).then(() => inTheAir).then(() => { ready = true; wake(); });

  // The figure's sharpness follows what the graphics card can keep up with.
  // The photo itself holds two thirds of a screen's detail: below that it would start to show.
  const LADDER = [1, .86, .75, .66];
  let quality = 0, upp = 1, scale = { sharp: 1, soft: 1 }, turn = 0, gaps: number[] = [], beat = 1, ticks = 0, seen = 0, lastScroll = -1e9;
  const fit = () => {
    if (at.w < 2 || at.h < 2) return false;
    dirty = false;
    const place = at.box, ratio = Math.min(2, at.ratio), k = ratio * Math.min(1, Math.sqrt(1.5e6 / (place.w * place.h * ratio * ratio))) * LADDER[quality], soft = Math.min(.5, 1000 / at.w);
    const sharp = { w: Math.round(place.w * k), h: Math.round(place.h * k) }, small = { w: Math.round(at.w * soft), h: Math.round(at.h * soft) };
    renderer.setSize(sharp.w, sharp.h, false); painter.setSize(small.w, small.h, false);
    film.resize(small, sharp); backdrop.resize(small);
    shared.uSize.value.set(film.art.width, film.art.height);
    // Where the figure's box sits in the hero.
    upp = view.w / place.w;
    film.u.uFrame.value.set(place.x / at.w, 1 - (place.y + place.h) / at.h, place.w / at.w, place.h / at.h);
    scale = { sharp: k / upp, soft: soft / upp }; settings.uFoot.value = at.h - place.y - place.h > 3 ? 1 : 0;
    return true;
  };
  /** Points both cameras: the figure comes closer than the wall behind it does, which is what makes the room deep. */
  const frameShot = (zoom: number, dx: number, dy: number) => {
    const shoot = (z: number, amount: number, x: number, y: number, w: number, h: number) => { const k = 1 / z; return [focus.x + (x - focus.x) * k + dx * amount, focus.y + (y - focus.y) * k + dy * amount, w * k, h * k]; };
    const [x, y, w, h] = shoot(zoom, 1, view.x, view.y, view.w, view.h);
    Object.assign(camera, { left: x, right: x + w, bottom: y, top: y + h }); camera.updateProjectionMatrix();
    const left = view.x - at.box.x * upp, top = view.y + view.h + at.box.y * upp, W = at.w * upp, H = at.h * upp;
    const [bx, by, bw, bh] = shoot(1 + (zoom - 1) * .35, .35, left, top - H, W, H);
    Object.assign(wide, { left: bx, right: bx + bw, bottom: by, top: by + bh }); wide.updateProjectionMatrix();
    // The part of the wall that the sharp canvas covers.
    const f = film.u.uFrame.value, cx = bx + f.x * bw, cy = by + f.y * bh; Object.assign(close, { left: cx, right: cx + f.z * bw, bottom: cy, top: cy + f.w * bh }); close.updateProjectionMatrix();
    film.u.uBox.value.set(bx, by, bw, bh);
    // The sign hangs on that wall, so it moves with it.
    const u = (v: number) => (v * W + left - bx) / bw, s = (v: number) => (v * H + top - H - by) / bh;
    film.u.uWordBox.value.set(u(wordRest.x) + look.x * .012, s(wordRest.y) - look.y * .012, wordRest.z * W / bw, wordRest.w * H / bh);
  };

  /** One whole picture. `part` says which copies of the wall are due: 1 the one behind the figure, 2 the canvas of its own. */
  const draw = (part: number) => {
    air!.pixel.value = scale.soft; air!.crop.value.set(0, 0, 0, 0);
    if (part & 1) film.set(wide, air!.behind);
    if (part & 2) { backdrop.set(wide, air!.behind); backdrop.hang(wide, air!.before); }
    air!.pixel.value = scale.sharp; air!.crop.value.set(renderer.domElement.width, renderer.domElement.height, settings.uFoot.value, 0);
    renderer.setRenderTarget(film.art); renderer.clear(); renderer.render(set, camera);
    film.develop(close, air!.before);
  };
  /**
   * Before the show starts: how long does a picture take on this card, with whatever else it is busy with? Reading one
   * pixel back makes it finish first. The sharpness starts where the show will run smoothly instead of finding out in the middle.
   */
  const rehearse = () => {
    const g = renderer.getContext(), pixel = new Uint8Array(4), time = (n: number) => { const t = performance.now(); for (let i = 0; i < n; i++) draw(3); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, pixel); return (performance.now() - t) / n; };
    if (!air || !fit()) return;
    if (known >= 0) { quality = Math.min(known, LADDER.length - 1); known = -1; dirty = true; return; }
    frameShot(1, 0, 0); time(1); const cost = time(2), at = LADDER[quality] ** 2;
    const best = LADDER.findIndex(l => cost * (.3 + .7 * l * l) / (.3 + .7 * at) < 9);
    quality = best < 0 ? LADDER.length - 1 : best; half = best < 0 && cost > 26; dirty = true; gaps = []; news.sharp(quality);
    if (import.meta.env.DEV) news.pace?.(-cost, LADDER[quality]);
  };
  /**
   * Keeps the pace even from then on. Fast screens drop to a steady 60, which looks smoother than a jumpy 90; a card that
   * is short of time gets a softer figure to draw, and one that cannot keep up at all draws every other frame, evenly.
   */
  let refresh = 16.7, room4more = 0, tries = 0, half = false;
  const adapt = (gap: number) => {
    if (gap > 260 || gaps.push(gap) < 40) return;
    const list = gaps.slice(4).sort((a, b) => a - b), mean = list.reduce((a, b) => a + b, 0) / list.length, last = quality === LADDER.length - 1; gaps = [];
    refresh = Math.min(refresh, Math.max(6.9, list[3]));
    if (refresh < 12 && beat === 1) { if (mean > refresh * 1.2) beat = 2; return; }
    const pace = mean * beat;
    if (pace > 19.5) { room4more = 0; if (last) half = half || pace > 23; else { quality += pace > 27 && quality < LADDER.length - 2 ? 2 : 1; tries++; dirty = true; news.sharp(quality); } }
    // Room to spare for a while: go back up a step, but do not keep trying.
    else if (pace < 17.6 && ++room4more > 6 && tries < 5) { room4more = 0; if (half) half = false; else if (quality > 0) { quality--; tries++; dirty = true; news.sharp(quality); } }
    if (import.meta.env.DEV) news.pace?.(1000 / (pace * (half ? 2 : 1)), LADDER[quality]);
  };

  const frame = (now: number) => {
    raf = 0;
    if (dead) return;
    if (visible) raf = requestAnimationFrame(frame);
    if (!start) start = last = seen = now;
    if (shown) adapt(now - seen); seen = now;
    // Full pace while something is going on, half of it while the figure just stands there or the page is scrolling.
    const busy = now - lastInput < 1200 || warm || sparks.mesh.visible || show.state === 'closing' || show.state === 'opening', slow = !busy || now - lastScroll < 200;
    if (++ticks % (beat * (slow || half ? 2 : 1)) || (scrolled > .8 && shown)) return;
    const dt = Math.min(.05, (now - last) / 1000), t = (now - start) / 1000;
    last = now;
    if (!ready || !theme || (dirty && !fit())) return;
    if (!painted) { painted = true; room.paint(theme.scene, shared.uAround.value); }
    follow();

    const idle = (now - lastInput) / 1000;
    if (idle > 4) target.set(reduce ? 0 : Math.sin(t * .5) * .1, reduce ? 0 : Math.sin(t * .37) * .025);
    if (show.state !== 'worn') wornSince = now;
    // Left alone, the mask shows once in a while what a sweep of the pointer would do.
    const wait = (now - wornSince) / 1000 - 3.2 - hints * 17;
    if (!reduce && worn && idle > 4 && hints < 3 && wait > 0) {
      const spot = (q: number) => ({ x: .36 + q * .36, y: .32 + Math.sin(q * Math.PI * 1.3) * .12 }), a = spot(Math.max(0, wait - dt) / 1.4), b = spot(wait / 1.4);
      brush(a.x, a.y, b.x, b.y, .9); if (wait > 1.4) hints++;
    }
    show.step(dt, t, from => sparks.burst(from));
    sparks.step(dt);
    if (told !== (show.state === 'worn')) news.worn(told = !told);

    // The head follows with a little weight: it eases into a turn as well as out of it.
    aim.lerp(reduce ? target.clone().multiplyScalar(.5) : target, 1 - Math.exp(-dt * 10)); look.lerp(aim, 1 - Math.exp(-dt * 7));
    const breath = reduce ? 0 : Math.sin(t * 1.35) * 1.1, nod = look.y + scrolled * .16;
    shared.uHead.value.makeRotationFromEuler(new THREE.Euler(nod, look.x, -look.x * .06)).setPosition(0, breath, 0);
    person.uniforms.uBody.value.setFromMatrix4(new THREE.Matrix4().makeRotationY(look.x * .22));
    const p = person.uniforms, away = smooth(.02, .5, pose.apart);
    dolly += (pose.dolly - dolly) * (1 - Math.exp(-dt * 4.5));
    const jolt = reduce ? 0 : pose.shake * 5;
    frameShot(1 + dolly * .05 + scrolled * .06, jolt * Math.sin(t * 83) + look.x * 4, jolt * Math.cos(t * 97) + scrolled * 10);

    const dim = 1 - .55 * scrolled;
    whirl += dt * pose.spin * 1.4;
    shared.uTime.value = film.u.uTime.value = reduce ? 4 : t; shared.uWhirl.value = whirl;
    shared.uApart.value = pose.apart; shared.uPop.value = pose.pop; shared.uSeam.value = pose.seam; shared.uPower.value = pose.power; shared.uBoot.value = pose.boot; shared.uEyes.value = pose.eyes; shared.uLights.value = pose.lights; shared.uWorn.value = worn ? 1 - away : 0;
    shared.uFire.value = 4.4 + (reduce ? 0 : Math.sin(t * 1.7) * Math.sin(t * .9 + 1) * 1.3 + Math.sin(t * 7.3) * .3);
    // Reflections travel further than the head does, the way they slide over a curved visor.
    const tilt = nod * .8; shared.uSpin.value.set((look.x * 1.1 + (reduce ? 0 : Math.sin(t * .23) * .12)) / 6.2832, Math.sin(tilt), Math.cos(tilt));
    p.uLook.value.copy(look); p.uBreath.value = breath; p.uTuck.value = mask?.tuck ? 1 : 0; p.uLights.value = .2 + .8 * pose.lights; p.uShow.value = pose.show;
    film.u.uLights.value = pose.lights * dim; film.u.uSign.value = pose.sign * dim; film.u.uPulse.value = pose.pulse; film.u.uFlash.value = pose.flash; film.u.uVent.value.set(pose.steam, pose.steamAge, 0); film.u.uFade.value = dim;

    if (warm) {
      const fade = dt * .8, chase = 1 - Math.exp(-dt * 5), settle = 1 - Math.exp(-dt * 3.4); let most = 0;
      for (let k = 0; k < heat.length; k++) {
        const h = heat[k] = Math.max(0, heat[k] - fade), v = trail[k] += (h - trail[k]) * (h > trail[k] ? chase : settle);
        if (v > most) most = v; if (h > most) most = h;
        bytes[k * 2] = Math.min(255, h * 127.5); bytes[k * 2 + 1] = Math.min(255, v * 127.5);
      }
      if (most < .004) { heat.fill(0); trail.fill(0); bytes.fill(0); warm = false; }
      heatTexture.needsUpdate = true;
    }
    shards.mesh.visible = warm && !!worn && !reduce;
    if (worn) { worn.group.visible = pose.apart < 1; worn.setOpen(warm || pose.apart > 0 || swift !== worn); }

    if (!air || (import.meta.env.DEV && (globalThis as unknown as { __dry?: boolean }).__dry)) return;
    // The wall is soft and slow, so its two copies take turns: one for the canvas behind, one for behind the figure.
    // The two copies of the wall take turns, except when a flash would give the seam between them away.
    const jump = Math.abs(pose.sign - signWas) > .04 || pose.flash > .02; signWas = pose.sign;
    draw(slow || half || jump || !shown ? 3 : 1 + (turn++ & 1));
    // Only with the mask on (or on its way off): until then the still picture stays up.
    if (!shown && worn) { shown = true; news.ready(); }
  };
  const wake = () => { if (!raf && !dead && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  for (const canvas of [figure, wall]) canvas.addEventListener('webglcontextlost', () => { if (!dead) news.lost(); });

  let swift: Worn | null = null, quickly: Promise<unknown> = Promise.resolve();
  const stage = {
    setTheme(next: Theme) {
      if (dead || renderer.getContext().isContextLost()) return;
      const c = next.scene, u = film.u, tint = (v: { value: THREE.Color }, hex: number, power = 1) => v.value.setHex(hex).multiplyScalar(power);
      theme = next;
      tint(u.uHaze, c.haze, .2); tint(u.uRim, c.rim, .32); tint(u.uDeep, c.deep, 1.2); tint(u.uStreakTint, c.rim, .16); tint(u.uShadow, c.deep, .4);
      const hsl = { h: 0, s: 0, l: 0 }; new THREE.Color(c.rim).getHSL(hsl);
      u.uWordTop.value.setHex(c.rim).multiplyScalar(c.sign); u.uWordLow.value.setHSL(hsl.h, hsl.s, hsl.l * .5).multiplyScalar(c.sign * .55); u.uLamp.value.set(24, 205);
      tint(shared.uKey, c.key, .66); tint(shared.uBack, c.rim, .74); tint(shared.uEdge, c.edge); tint(shared.uMarkTint, c.rim, .5);
      const tone = person.uniforms.uTone.value.setHex(c.rim), l = .2126 * tone.r + .7152 * tone.g + .0722 * tone.b; tone.multiplyScalar(.55 / Math.max(.12, l));
      painted = false; const old = air; void inTheAir.then(() => old?.dispose()); air = createAir(c.air, c, { uTime: u.uTime, uBox: u.uBox, uLamp: u.uLamp, uLights: u.uLights });
      inTheAir = Promise.all([renderer, painter].map(r => Promise.all([air!.behind, air!.before].map(scene => r.compileAsync(scene, wide).catch(() => {})))));
      dirty = true; wake();
    },
    async setMask(next: Mask) {
      if (dead || renderer.getContext().isContextLost()) return;
      const made = finisher.make(next), current = worn; worn = null; show.drop();
      if (current) { set.remove(current.group); void quickly.then(() => current.dispose()); }
      made.group.visible = true; set.add(made.group); shared.uBurn.value = next.burn ? 1 : 0; mask = next;
      made.setOpen(true);
      await Promise.all([everything, inTheAir, renderer.compileAsync(made.group, camera).catch(() => {})]);
      if (dead || mask !== next) { set.remove(made.group); made.dispose(); return; }
      if (!painted && theme) { painted = true; room.paint(theme.scene, shared.uAround.value); }
      finisher.study(made, still); worn = made; hints = 0; made.setOpen(true); shared.uApart.value = 0; rehearse();
      if (!unmasked) { if (shown) show.wear(); else show.put(); }
      wake();
      // The quicker shaders for a closed mask can come a moment later.
      quickly = crate(renderer, made.quick).then(() => { swift = made; });
    },
    unmasked(value: boolean) { if (unmasked === value) return; unmasked = value; if (worn) { if (value) show.bare(); else show.wear(); } hints = 9; wake(); },
    layout(next: Layout) { at = next; dirty = true; wake(); },
    pointer(x: number, y: number) { lastInput = performance.now(); queued = { x, y }; },
    lift() { stroke = null; },
    scroll(gone: number) { if (gone !== scrolled) lastScroll = performance.now(); scrolled = gone; },
    visible(on: boolean) { visible = on; wake(); },
    sign(image: ImageBitmap, where: [number, number, number, number]) { (sign.image as ImageBitmap | null)?.close?.(); sign.dispose(); sign.image = image; sign.needsUpdate = true; film.u.uWord.value = sign; wordRest.fromArray(where); },
    async look(themeId: string, maskId: string) {
      const chosen = resolve(DEFAULT_APPEARANCE, { theme: themeId, mask: maskId }), turn = ++order;
      if (chosen.theme !== theme) stage.setTheme(chosen.theme);
      const next = await model(themeId, maskId);
      if (turn === order && !dead) await stage.setMask(next);
    },
    dispose() {
      dead = true; cancelAnimationFrame(raf);
      worn?.dispose(); person.dispose(); shards.dispose(); sparks.dispose(); finisher.dispose(); film.dispose(); backdrop.dispose(); air?.dispose(); room.dispose(); surfaces.dispose();
      [heatTexture, sign, shape].forEach(x => x.dispose()); [renderer, painter].forEach(r => { r.dispose(); r.forceContextLoss(); });
    }
  };
  // For looking around while developing. Left out of the built site.
  if (import.meta.env.DEV) (globalThis as unknown as { __stage: unknown }).__stage = { ...stage, change: stage.look, THREE, renderer, painter, film, backdrop, shared, show, look, target, set, camera, wide, close, person, get worn() { return worn; }, get air() { return air; }, get quality() { return [quality, beat, refresh]; }, force(q: number) { quality = q; tries = 9; dirty = true; }, hold(on: boolean) { visible = !on; if (on) { cancelAnimationFrame(raf); raf = 0; } else wake(); }, draw: (now: number) => { ticks = -1; turn = 0; frame(now); } };
  return stage;
}
