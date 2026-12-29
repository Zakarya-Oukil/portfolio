/**
 * The page's side of the 3D hero. It measures, listens to the pointer and passes that on; engine.ts does the
 * drawing, in a worker wherever the browser can. Nothing here waits for the graphics card.
 */
import type { Orders } from './engine';

export interface Stage { label(text: string): void; look(theme: string, mask: string): void; unmasked(on: boolean): void; dispose(): void }

const canWork = () => typeof Worker !== 'undefined' && typeof FontFace !== 'undefined' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype && !/[?&]onpage/.test(window.location.search);
const KEY = 'zak.hero.sharp';
const hire = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'hero' });
let spare: Worker | null = null;
/** Starts the worker before there is anything to draw on, so that it makes the mask while the page is still being put together. */
export function prepareStage(theme: string, mask: string) { if (!spare && canWork()) { spare = hire(); spare.postMessage(['prepare', theme, mask]); } }

/** `mount` holds the soft canvas behind, `box` is where the figure stands, `host` is the whole hero. `onFail` is called if there is nothing to draw with. */
export function createStage(mount: HTMLElement, box: HTMLElement, host: HTMLElement, reticle: HTMLElement | null, onFail: (reason: Error) => void): Stage {
  // Each stage owns its canvases, so two renderers never share one when React remounts.
  const figure = document.createElement('canvas'), wall = document.createElement('canvas'), reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  figure.setAttribute('role', 'img'); wall.setAttribute('aria-hidden', 'true'); box.appendChild(figure); mount.appendChild(wall);
  const holder = host.parentElement || host;
  let known = -1; try { known = parseInt(localStorage.getItem(KEY) || '-1', 10); } catch { /* storage is optional */ }
  let dead = false, worn = false, pinned = false, frame = 0, queued: PointerEvent | null = null, place = { hostLeft: 0, hostTop: 0, hostW: 1, hostH: 1, x: 0, y: 0, w: 1, h: 1 };

  const news: Record<string, (...rest: never[]) => void> = {
    ready() { host.dataset.lit = 'true'; },
    worn(on: boolean) { worn = on; if (!on) reticle?.classList.remove('on'); },
    pace(rate: number, sharp: number) { if (import.meta.env.DEV) ((window as unknown as { __pace?: number[][] }).__pace ??= []).push([Math.round(performance.now()), Math.round(rate), sharp]); },
    sharp(step: number) { try { localStorage.setItem(KEY, String(step)); } catch { /* storage is optional */ } },
    lost() { if (!dead) onFail(new Error('The graphics context was lost')); },
    failed(reason: string) { if (!dead) onFail(new Error(reason)); }
  };
  let order: (name: keyof Orders, ...rest: unknown[]) => void, stop: () => void;
  // `?onpage` keeps it on the page: how it runs where workers cannot draw, and easier to look into.
  if (canWork()) {
    const worker = spare || hire(), sheets = [figure, wall].map(c => c.transferControlToOffscreen());
    spare = null;
    worker.onmessage = event => { const [name, ...rest] = event.data; if (!dead) (news[name] as (...a: unknown[]) => void)(...rest); };
    worker.onerror = event => news.failed(...([event.message || 'The hero worker did not start'] as never[]));
    worker.postMessage(['start', ...sheets, reduce, known], sheets);
    order = (name, ...rest) => worker.postMessage([name, ...rest], rest.filter(r => typeof ImageBitmap !== 'undefined' && r instanceof ImageBitmap) as Transferable[]);
    stop = () => worker.terminate();
  } else {
    const engine = import('./engine').then(m => m.createEngine(figure, wall, news as never, reduce, known));
    engine.catch(error => news.failed(...([String(error?.stack || error)] as never[])));
    order = (name, ...rest) => { engine.then(e => { if (!dead) return (e[name] as (...a: unknown[]) => unknown)(...rest); }).catch(error => console.error(error)); };
    stop = () => { engine.then(e => e.dispose(), () => {}); };
  }

  // Measured when something changes size, never while scrolling or drawing.
  const measure = () => {
    const a = host.getBoundingClientRect(), b = box.getBoundingClientRect();
    pinned = getComputedStyle(host).position === 'sticky';
    place = { hostLeft: a.left + window.scrollX, hostTop: holder.getBoundingClientRect().top + window.scrollY, hostW: a.width, hostH: a.height, x: b.left - a.left, y: b.top - a.top, w: b.width || 1, h: b.height || 1 };
    order('layout', { w: Math.round(a.width), h: Math.round(a.height), box: { x: place.x, y: place.y, w: place.w, h: place.h }, screen: { w: window.innerWidth, h: window.innerHeight }, ratio: window.devicePixelRatio || 1 });
  };
  /** The page's own big word, in the page's own typeface. Drawn upside down, the way the graphics card reads it. */
  const paintSign = async () => {
    const word = host.querySelector<HTMLElement>('.rl-word');
    if (!word?.textContent || !place.hostW) return;
    const css = getComputedStyle(word), px = parseFloat(css.fontSize), line = parseFloat(css.lineHeight) || px, top = word.offsetTop, k = Math.min(1, 1100 / place.hostW), pad = px * .12, sheet = document.createElement('canvas');
    sheet.width = Math.max(2, Math.round(place.hostW * k)); sheet.height = Math.max(2, Math.round((line + pad * 2) * k));
    const g = sheet.getContext('2d')!;
    g.fillStyle = '#000'; g.fillRect(0, 0, sheet.width, sheet.height);
    g.translate(0, sheet.height); g.scale(k, -k); g.font = `${css.fontWeight} ${px}px ${css.fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
    if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = css.letterSpacing;
    const m = g.measureText(word.textContent);
    g.filter = `blur(${(px * .006).toFixed(2)}px)`;
    g.fillText(word.textContent, place.hostW / 2, pad + (line - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent);
    const image = await createImageBitmap(sheet);
    if (!dead) order('sign', image, [0, 1 - (top + line + pad) / place.hostH, 1, (line + pad * 2) / place.hostH]);
  };

  // One report per frame, however fast the pointer or the wheel is.
  const report = () => {
    frame = 0;
    order('scroll', Math.max(0, Math.min(1, (window.scrollY - place.hostTop) / place.hostH)));
    if (!queued) return;
    const x = queued.clientX + window.scrollX - place.hostLeft, y = queued.clientY - (pinned ? Math.max(0, place.hostTop - window.scrollY) : place.hostTop - window.scrollY), mouse = queued.pointerType === 'mouse'; queued = null;
    order('pointer', x, y);
    if (!reticle || !mouse) return;
    const u = (x - place.x) / place.w, v = (y - place.y) / place.h;
    reticle.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    reticle.classList.toggle('on', worn && u > .24 && u < .82 && v > .08 && v < .62 && y < place.hostH);
  };
  const soon = () => { if (!frame) frame = requestAnimationFrame(report); };
  const move = (event: PointerEvent) => { queued = event; soon(); }, lift = () => { order('lift'); reticle?.classList.remove('on'); };
  const quiet = { passive: true };
  window.addEventListener('pointermove', move, quiet); window.addEventListener('pointerdown', move, quiet); window.addEventListener('scroll', soon, quiet);
  window.addEventListener('pointerup', lift); window.addEventListener('pointercancel', lift); document.addEventListener('pointerleave', lift);
  const observer = new IntersectionObserver(([entry]) => order('visible', entry.isIntersecting));
  observer.observe(host);
  const resized = new ResizeObserver(() => { measure(); void paintSign(); soon(); });
  resized.observe(host); resized.observe(box);
  document.fonts?.ready.then(() => { if (!dead) void paintSign(); });

  return {
    label(text) { figure.setAttribute('aria-label', text); },
    look(theme, mask) { order('look', theme, mask); void paintSign(); },
    unmasked(on) { order('unmasked', on); },
    dispose() {
      dead = true; cancelAnimationFrame(frame); observer.disconnect(); resized.disconnect(); delete host.dataset.lit;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerdown', move); window.removeEventListener('scroll', soon);
      window.removeEventListener('pointerup', lift); window.removeEventListener('pointercancel', lift); document.removeEventListener('pointerleave', lift);
      stop(); figure.remove(); wall.remove();
    }
  };
}
