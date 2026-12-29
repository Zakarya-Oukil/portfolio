/**
 * The 3D hero: the portrait given depth and lit on a film set, a real 3D mask on top, a head that
 * follows the pointer, and the dissolve that opens the mask wherever the pointer sweeps.
 * The canvas fills the whole hero; the figure keeps to the box of the element it is measured by.
 */
import * as THREE from 'three';
import { createAir } from './air';
import { createFilm } from './film';
import { createFinisher, createShared } from './finish';
import { CX, Mask, PIVOT, VIEW } from './kit';
import { createPerson } from './person';
import { createShards } from './shards';
import { buildLamps, buildRoom } from './studio';
import { createSurfaces } from './surfaces';
import type { Theme } from '../themes/types';

const GRID = { w: 100, h: 114 };
const MAX_YAW = .3, MAX_PITCH = .13;
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const picture = async (url: string, srgb = false) => { const t = await new THREE.TextureLoader().loadAsync(url); t.anisotropy = srgb ? 4 : 1; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

/** `mount` holds the canvas, `box` is where the figure stands, `host` is the whole hero. `onLost` is called if the graphics card drops the page. */
export async function createStage(mount: HTMLElement, box: HTMLElement, host: HTMLElement, reticle: HTMLElement | null, onLost: () => void) {
  // Each stage owns its canvas, so two renderers never share one WebGL context when React remounts.
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;      // softened in finish.ts, for a fraction of the cost
  renderer.shadowMap.autoUpdate = false;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [photo, relief, depth] = await Promise.all([picture('/hero/portrait.webp', true), picture('/hero/relief.webp'), picture('/hero/depth.webp')]);
  const surfaces = createSurfaces();
  const shared = createShared(surfaces), film = createFilm(renderer, surfaces.grime), finisher = createFinisher(renderer, film, shared);
  const person = createPerson(photo, relief, depth, shared), shards = createShards(shared, finisher.heights);

  // Orthographic, like a very long lens: at rest every pixel of the photo lands exactly where it was taken.
  const view = { x: VIEW.x - PIVOT.x, y: PIVOT.y - VIEW.y - VIEW.h, w: VIEW.w, h: VIEW.h };
  const camera = new THREE.OrthographicCamera(view.x, view.x + view.w, view.y + view.h, view.y, -2000, 2000);
  const wide = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
  camera.position.z = wide.position.z = 1000;

  const set = new THREE.Scene(), lamps = buildLamps(), head = new THREE.Group();
  set.add(lamps.key, lamps.back, person.mesh, head, shards.mesh);

  const heat = new Float32Array(GRID.w * GRID.h), trail = new Float32Array(GRID.w * GRID.h), bytes = new Uint8Array(GRID.w * GRID.h * 2);
  const heatTexture = new THREE.DataTexture(bytes, GRID.w, GRID.h, THREE.RGFormat, THREE.UnsignedByteType);      // red opens the mask; green follows behind, and carries the pieces
  heatTexture.magFilter = heatTexture.minFilter = THREE.LinearFilter;
  heatTexture.unpackAlignment = 1;
  shared.uHeat.value = heatTexture;

  let mask: Mask | null = null, theme: Theme | null = null, room: THREE.WebGLRenderTarget | null = null, air: ReturnType<typeof createAir> | null = null, turn = 0;
  const release = (object: THREE.Object3D) => object.traverse(child => {
    const item = child as THREE.Mesh, m = item.material as THREE.MeshPhysicalMaterial | undefined;
    item.geometry?.dispose(); m?.map?.dispose(); m?.emissiveMap?.dispose(); m?.dispose();
    if ((item as THREE.InstancedMesh).isInstancedMesh) (item as THREE.InstancedMesh).dispose();
  });

  const look = new THREE.Vector2(), target = new THREE.Vector2(), shadowLook = new THREE.Vector2(9, 9);
  let stroke: { x: number; y: number } | null = null;
  let lastInput = -1e9, unmasked = false, show = 0, visible = true, raf = 0, start = 0, last = 0, born = 0, dead = false;

  const brush = (ax: number, ay: number, bx: number, by: number, strength: number) => {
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
  };

  const move = (event: PointerEvent) => {
    const at = box.getBoundingClientRect(), p = { x: (event.clientX - at.left) / at.width, y: (event.clientY - at.top) / at.height };
    lastInput = performance.now();
    // Look towards the pointer from wherever the eyes are on screen; far away still turns a little.
    const eyeX = at.left + at.width * (CX - VIEW.x) / VIEW.w, eyeY = at.top + at.height * (265 - VIEW.y) / VIEW.h;
    target.set(Math.tanh((event.clientX - eyeX) / (window.innerWidth * .34)) * MAX_YAW, Math.tanh((event.clientY - eyeY) / (window.innerHeight * .55)) * MAX_PITCH);
    const onArt = p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1;
    if (onArt) { if (stroke) brush(stroke.x, stroke.y, p.x, p.y, 1); stroke = p; } else stroke = null;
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

  // The sign: the page's own big word, drawn slightly out of focus so that the figure stands clear of it.
  const sheet = document.createElement('canvas'), sign = new THREE.CanvasTexture(sheet);
  sign.generateMipmaps = false; sign.minFilter = THREE.LinearFilter;
  film.u.uWord.value = sign;
  const paintSign = () => {
    const word = host.querySelector<HTMLElement>('.rl-word');
    if (!word?.textContent) return;
    const area = host.getBoundingClientRect(), css = getComputedStyle(word), px = parseFloat(css.fontSize), line = parseFloat(css.lineHeight) || px, top = word.offsetTop, k = Math.min(1, 1600 / area.width), pad = px * .12;
    sheet.width = Math.max(2, Math.round(area.width * k)); sheet.height = Math.max(2, Math.round((line + pad * 2) * k));
    const g = sheet.getContext('2d')!;
    g.fillStyle = '#000'; g.fillRect(0, 0, sheet.width, sheet.height);
    g.scale(k, k); g.font = `${css.fontWeight} ${px}px ${css.fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
    if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = css.letterSpacing;
    const m = g.measureText(word.textContent);
    g.filter = `blur(${(px * .006).toFixed(2)}px)`;
    g.fillText(word.textContent, area.width / 2, pad + (line - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent);
    sign.dispose(); sign.needsUpdate = true;
    film.u.uWordBox.value.set(0, 1 - (top + line + pad) / area.height, 1, (line + pad * 2) / area.height);
  };

  // Sharpness follows what the graphics card can keep up with: first of the figure, which costs most, then of everything.
  const LADDER = [[1, 1], [.87, 1], [.76, 1], [.68, .9]];
  let size = { w: 0, h: 0, q: -1 }, quality = 0, before = 0, settled = false, gaps: number[] = [], upp = 1;
  const wordRest = new THREE.Vector4();
  const fit = () => {
    const area = { w: mount.clientWidth, h: mount.clientHeight };
    if (!area.w || !area.h) return false;
    if (area.w === size.w && area.h === size.h && quality === size.q) return true;
    const moved = area.w !== size.w || area.h !== size.h;
    size = { ...area, q: quality };
    const [fine, whole] = LADDER[quality];
    const ratio = Math.min(2, window.devicePixelRatio || 1) * whole, cap = Math.min(1, Math.sqrt(2.3e6 / (area.w * area.h * ratio * ratio))), k = ratio * cap;
    const full = { w: Math.round(area.w * k), h: Math.round(area.h * k) }, figure = { w: Math.round(box.offsetWidth * k * fine), h: Math.round(box.offsetHeight * k * fine) };
    renderer.setSize(full.w, full.h, false);
    film.resize(full, figure);
    shared.uSize.value.set(film.art.width, film.art.height);
    if (moved) { paintSign(); settled = false; before = 0; gaps = []; }
    wordRest.copy(film.u.uWordBox.value);
    // Where the figure's box sits in the hero, and what the whole hero covers in the figure's world.
    const b = box.getBoundingClientRect(), a = mount.getBoundingClientRect();
    upp = view.w / b.width;
    const left = view.x - (b.left - a.left) * upp, top = view.y + view.h + (b.top - a.top) * upp;
    Object.assign(wide, { left, right: left + area.w * upp, top, bottom: top - area.h * upp }); wide.updateProjectionMatrix();
    film.u.uBox.value.set(left, top - area.h * upp, area.w * upp, area.h * upp);
    film.u.uFrame.value.set((b.left - a.left) / a.width, 1 - (b.bottom - a.top) / a.height, b.width / a.width, b.height / a.height);
    if (air) air.pixel.value = k / upp;
    return true;
  };

  const frame = (now: number) => {
    raf = 0;
    if (dead) return;
    if (!start) start = last = now;
    const gap = now - last, dt = Math.min(.05, gap / 1000), t = (now - start) / 1000;
    last = now;
    if (!fit() || !theme) { raf = requestAnimationFrame(frame); return; }
    // Give up sharpness only if it buys speed: if a step down changes nothing, something else is slow, so step back and leave it.
    if (!settled && t > 4.5 && gap > 3 && gap < 250 && gaps.push(gap) === 56) {
      const pace = gaps.slice(8).sort((a, b) => a - b)[24]; gaps = [];
      if (before && pace > before * .93) { quality--; settled = true; } else if (pace > 20.5 && quality < LADDER.length - 1) { before = pace; quality++; } else settled = true;
    }

    const idle = (now - lastInput) / 1000;
    if (idle > 4) target.set(reduce ? 0 : Math.sin(t * .5) * .1, reduce ? 0 : Math.sin(t * .37) * .025);
    const phase = (t - 9) % 10;
    if (!reduce && !unmasked && idle > 4 && born && t - born > 7 && phase >= 0 && phase < 1.5) {
      const spot = (q: number) => ({ x: .36 + q * .36, y: .32 + Math.sin(q * Math.PI * 1.3) * .12 });
      const a = spot(Math.max(0, phase - dt) / 1.5), b = spot(phase / 1.5);
      brush(a.x, a.y, b.x, b.y, .9);
    }
    look.lerp(reduce ? target.clone().multiplyScalar(.5) : target, 1 - Math.exp(-dt * 5.5));
    const breath = reduce ? 0 : Math.sin(t * 1.35) * 1.1;
    head.position.y = breath;
    head.rotation.set(look.y, look.x, 0);
    head.updateMatrixWorld(true);
    shared.uToRest.value.copy(head.matrixWorld).invert();

    // Opening shot: in the dark the mask builds itself from the brow down, its own lamps strike, then the light behind and the sign come on.
    if (mask && !born) {
      born = t;
      if (!reduce && !unmasked) for (let k = 0; k < heat.length; k++) heat[k] = trail[k] = .8 + 1.05 * Math.floor(k / GRID.w) / GRID.h + Math.random() * .12;
    }
    const on = reduce ? 9 : born ? t - born : 0, s = on - 1.15, strike = s < 0 ? 0 : s < .08 ? .8 : s < .2 ? .12 : s < .26 ? 1.1 : s < .4 ? .3 : 1;
    const up = reduce ? 1 : Math.max(smooth(1.35, 3, on), mask ? 0 : smooth(3, 6, t) * .4), hum = reduce ? 1 : 1 + Math.sin(t * 1.9) * .025 + Math.sin(t * 4.7) * .015;
    shared.uIntro.value = mask ? 1 : 0;
    shared.uPower.value = strike; shared.uFire.value = 4.4 + (reduce ? 0 : Math.sin(t * 1.7) * Math.sin(t * .9 + 1) * 1.3 + Math.sin(t * 7.3) * .3);
    shared.uTime.value = film.u.uTime.value = reduce ? 4 : t;
    film.u.uLights.value = (.12 + .88 * up) * hum; film.u.uSign.value = (s < .45 ? .03 : s < .52 ? .7 : s < .66 ? .1 : .25 + .75 * smooth(.66, 1.8, s)) * hum;
    film.u.uFade.value = reduce ? 1 : smooth(0, .35, t);
    lamps.key.intensity = 2 * (.1 + .9 * up); lamps.back.intensity = 2.2 * up * hum;
    set.environmentIntensity = .06 + .94 * up;
    // Reflections travel further than the head does, the way they slide over a curved visor.
    set.environmentRotation.set(-look.y * .8, turn - look.x * 1.5 + (reduce ? 0 : Math.sin(t * .23) * .12), 0);
    show += ((unmasked ? 1 : 0) - show) * (1 - Math.exp(-dt * 2.5));
    const p = person.uniforms;
    p.uLook.value.copy(look); p.uBreath.value = breath; p.uTuck.value = mask?.tuck ? shared.uIntro.value : 0; p.uWorn.value = mask ? shared.uIntro.value : 0; p.uLights.value = .1 + .9 * up; p.uShow.value = show;
    film.u.uWordBox.value.copy(wordRest); film.u.uWordBox.value.x += look.x * .012; film.u.uWordBox.value.y -= look.y * .012;

    const fade = dt * .8, chase = 1 - Math.exp(-dt * 5), settle = 1 - Math.exp(-dt * 3.4);
    for (let y = 0, k = 0; y < GRID.h; y++) for (let x = 0; x < GRID.w; x++, k++) {
      if (unmasked) heat[k] = Math.max(heat[k] - fade, Math.min(1.5, heat[k] + (reduce ? 2 : Math.max(0, 1 - y / GRID.h * .9) * dt * 2.6)));
      else heat[k] = Math.max(0, heat[k] - fade);
      trail[k] += (heat[k] - trail[k]) * (heat[k] > trail[k] ? chase : settle);
      bytes[k * 2] = Math.min(255, heat[k] * 127.5); bytes[k * 2 + 1] = Math.min(255, trail[k] * 127.5);
    }
    heatTexture.needsUpdate = true;
    shards.mesh.visible = !!mask && !reduce; shards.uniforms.uHead.value.copy(head.matrixWorld); shards.uniforms.uLights.value = .15 + .85 * up;
    if (!reduce) mask?.update?.(t);
    if (mask && shadowLook.distanceToSquared(look) > 4e-6) { shadowLook.copy(look); renderer.shadowMap.needsUpdate = true; }

    renderer.setRenderTarget(film.art);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(set, camera);
    if (air) film.develop(wide, view, air.behind, air.before);
    if (!canvas.dataset.ready) { canvas.dataset.ready = 'true'; host.dataset.lit = 'true'; }
    if (visible) raf = requestAnimationFrame(frame);
  };
  const wake = () => { if (!raf && !dead && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
  observer.observe(canvas);
  mount.appendChild(canvas);
  canvas.addEventListener('webglcontextlost', () => { if (!dead) onLost(); });
  document.fonts?.ready.then(() => { if (!dead) { size.w = 0; wake(); } });

  return {
    label(text: string) { canvas.setAttribute('aria-label', text); },
    setTheme(next: Theme) {
      if (dead || renderer.getContext().isContextLost()) return;
      const c = next.scene, u = film.u, tint = (v: { value: THREE.Color }, hex: number, power = 1) => v.value.setHex(hex).multiplyScalar(power);
      theme = next;
      tint(u.uHaze, c.haze, .2); tint(u.uRim, c.rim, .32); tint(u.uDeep, c.deep, 1.2); tint(u.uStreakTint, c.rim, .13); tint(u.uShadow, c.deep, .4);
      const hsl = { h: 0, s: 0, l: 0 }; new THREE.Color(c.rim).getHSL(hsl);
      u.uWordTop.value.setHex(c.rim).multiplyScalar(c.sign); u.uWordLow.value.setHSL(hsl.h, hsl.s, hsl.l * .5).multiplyScalar(c.sign * .55);
      u.uLamp.value.set(24, 205);
      const p = person.uniforms;
      tint(p.uKey, c.key, .95); tint(p.uBack, c.rim, 5.5); tint(p.uKick, c.cool, .12); tint(p.uFill, c.haze, .06); p.uFill.value.add(new THREE.Color(c.key).multiplyScalar(.03));
      lamps.key.color.setHex(c.key); lamps.back.color.setHex(c.rim);
      tint(shards.uniforms.uKey as { value: THREE.Color }, c.key, 2); tint(shards.uniforms.uBack as { value: THREE.Color }, c.rim, 2.2);
      tint(shared.uEdge, c.edge); tint(shared.uMarkTint, c.rim, .5); room?.dispose(); room = buildRoom(renderer, c); set.environment = room.texture;
      air?.dispose(); air = createAir(c.air, c, { uTime: u.uTime, uBox: u.uBox, uLamp: u.uLamp, uLights: u.uLights });
      size.w = 0; wake();
    },
    async setMask(next: Mask) {
      if (dead || renderer.getContext().isContextLost()) return;
      next.group.position.z += next.seat ?? -20; finisher.prepare(next);
      if (mask) { head.remove(mask.group); release(mask.group); mask = null; }
      head.add(next.group);
      shared.uIntro.value = 0; shared.uBurn.value = next.burn ? 1 : 0;
      renderer.setRenderTarget(film.art);
      await renderer.compileAsync(set, camera).catch(() => {}); if (dead || next.group.parent !== head) return;
      person.mesh.visible = shards.mesh.visible = false; finisher.study(set, head, camera); person.mesh.visible = true;
      mask = next; born = 0; shadowLook.set(9, 9);
      wake();
    },
    setUnmasked(value: boolean) { unmasked = value; wake(); },
    dispose() {
      dead = true; cancelAnimationFrame(raf); observer.disconnect(); delete host.dataset.lit;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerdown', move);
      window.removeEventListener('pointerup', lift); window.removeEventListener('pointercancel', lift); document.removeEventListener('pointerleave', lift);
      release(head); person.dispose(); shards.dispose(); finisher.dispose(); film.dispose(); air?.dispose(); room?.dispose(); surfaces.dispose(); lamps.key.shadow.dispose();
      [photo, relief, depth, heatTexture, sign].forEach(x => x.dispose()); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    }
  };
}
export type Stage = Awaited<ReturnType<typeof createStage>>;
