/**
 * Everything that moves between the sections. Scenes follow the scroll and run on the browser's compositor where
 * it can do that (scroll timelines); elsewhere one listener winds the same animations by hand. Only transforms and
 * opacity are ever animated, and nothing is hidden unless its animation is sure to run.
 */
import { useEffect } from 'react';

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** When a scene plays, in screen heights: 0 when the top of `by` comes in at the bottom of the screen, 1 when it reaches the top. */
export interface Span { by?: Element; from: number; to: number; ease?: string }
type Timeline = new (options: { subject: Element; axis: 'block' }) => AnimationTimeline;
const Native = (window as unknown as { ViewTimeline?: Timeline }).ViewTimeline;

const wound = new Set<{ clip: Animation; by: Element; from: number; to: number; top: number }>();
let frame = 0;
const measure = () => { wound.forEach(w => { w.top = w.by.getBoundingClientRect().top + window.scrollY; }); wind(); };
const wind = () => {
  frame = 0;
  const tall = window.innerHeight, y = window.scrollY;
  wound.forEach(w => { const at = (tall - (w.top - y)) / tall; w.clip.currentTime = Math.max(0, Math.min(1, (at - w.from) / (w.to - w.from))) * 1000; });
};
const soon = () => { if (!frame) frame = requestAnimationFrame(wind); };

/** Ties an animation to the scroll. Returns a way to undo it. */
export function scene(target: Element, frames: Keyframe[], { by = target, from, to, ease = 'linear' }: Span): () => void {
  if (Native) {
    const clip = target.animate(frames, { fill: 'both', easing: ease, timeline: new Native({ subject: by, axis: 'block' }), rangeStart: `cover ${from * 100}vh`, rangeEnd: `cover ${to * 100}vh` } as KeyframeAnimationOptions);
    return () => clip.cancel();
  }
  const clip = target.animate(frames, { duration: 1000, fill: 'both', easing: ease }), item = { clip, by, from, to, top: 0 };
  clip.pause();
  if (!wound.size) { window.addEventListener('scroll', soon, { passive: true }); window.addEventListener('resize', measure); }
  wound.add(item); requestAnimationFrame(measure);
  return () => { clip.cancel(); wound.delete(item); if (!wound.size) { window.removeEventListener('scroll', soon); window.removeEventListener('resize', measure); } };
}

const GLYPHS = 'ABCDEFGHKLMNPRSTUVXYZ0123456789#/<>';
/** Text that arrives scrambled and settles from left to right. Screen readers only ever hear the real words. */
export function decode(element: HTMLElement, time = 760) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT), nodes: Text[] = [], begin = performance.now();
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  const words = nodes.map(n => n.data), all = words.join('').length;
  if (!all || element.dataset.busy) return;
  element.dataset.busy = 'true'; element.setAttribute('aria-label', words.join(' ').trim());
  const step = (now: number) => {
    const done = Math.min(1, (now - begin) / time) * 1.3; let at = 0;
    nodes.forEach((node, i) => { node.data = [...words[i]].map(letter => { const k = at++ / all; return letter === ' ' || k < done - .3 ? letter : k < done ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : ' '; }).join(''); });
    if (now - begin < time && element.isConnected) requestAnimationFrame(step);
    else { nodes.forEach((node, i) => { node.data = words[i]; }); element.removeAttribute('aria-label'); delete element.dataset.busy; }
  };
  requestAnimationFrame(step);
}

/** Lets things below the fold wait for their entrance. Whatever is on screen already simply stays. */
function reveal(root: HTMLElement): () => void {
  const observer = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting, boundingClientRect: box }) => {
    const item = target as HTMLElement;
    if (!item.classList.contains('is-hidden')) { if (!isIntersecting && box.top > 0) item.classList.add('is-hidden'); else observer.unobserve(item); return; }
    if (!isIntersecting) return;
    observer.unobserve(item); item.classList.add('is-in');
    if (item.dataset.reveal === 'decode') item.querySelectorAll<HTMLElement>('h2').forEach(h => decode(h));
  }), { rootMargin: '0px 0px -10% 0px' });
  root.querySelectorAll<HTMLElement>('[data-reveal]').forEach(item => observer.observe(item));
  return () => observer.disconnect();
}

/** The running band speeds up with the scroll and settles again. */
function band(root: HTMLElement): () => void {
  const strip = root.querySelector<HTMLElement>('.rl-ticker > div');
  let last = window.scrollY, rate = 1, raf = 0;
  const settle = () => {
    raf = 0; const y = window.scrollY, push = Math.min(7, Math.abs(y - last) * .09); last = y;
    rate += (1 + push - rate) * .18; strip?.getAnimations()[0]?.updatePlaybackRate(rate);
    if (rate > 1.02 || push) raf = requestAnimationFrame(settle);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(settle); };
  window.addEventListener('scroll', kick, { passive: true });
  return () => { window.removeEventListener('scroll', kick); cancelAnimationFrame(raf); };
}

/** The scenes of the home page. */
function direct(root: HTMLElement): (() => void)[] {
  const one = (q: string) => root.querySelector<HTMLElement>(q), all = (q: string) => [...root.querySelectorAll<HTMLElement>(q)], undo: (() => void)[] = [];
  const play = (target: Element | null, frames: Keyframe[], span: Span) => { if (target) undo.push(scene(target, frames, span)); };
  const wide = window.matchMedia('(min-width: 821px) and (min-height: 701px)').matches, opening = one('.rl-open');

  // The words leave at different speeds while the next section closes over the hero.
  if (wide && opening) {
    const away = (y: number): Keyframe[] => [{ transform: 'none', opacity: 1 }, { transform: `translateY(${-y}vh)`, opacity: 0 }];
    play(one('.rl-id'), away(16), { by: opening, from: 1.04, to: 1.62 });
    play(one('.rl-stats'), away(10), { by: opening, from: 1.03, to: 1.5 });
    play(one('.rl-unmask'), away(7), { by: opening, from: 1.02, to: 1.36 });
  }
  // Pictures slide a little inside their frames.
  all('.rl-pan').forEach(pan => play(pan, [{ transform: 'translateY(-5%)' }, { transform: 'translateY(5%)' }], { by: pan.parentElement!, from: 0, to: 1.4 }));
  // Two doors part along a glowing seam.
  const red = one('.rl-red'), span = { by: red!, from: wide ? .34 : .2, to: wide ? .9 : .7, ease: 'cubic-bezier(.5, 0, .35, 1)' };
  if (red) {
    play(one('.rl-leaf-a'), [{ transform: 'none' }, { transform: 'translateY(-101%)' }], span);
    play(one('.rl-leaf-b'), [{ transform: 'none' }, { transform: 'translateY(101%)' }], span);
    play(one('.rl-lens'), [{ transform: 'scale(.93)', opacity: .2 }, { transform: 'none', opacity: 1 }], { ...span, from: span.from + .08 });
  }
  // Three columns come up at three speeds and line up.
  const columns = one('.rl-cols');
  if (columns && wide) all('.rl-cols > *').forEach((column, i) => play(column, [{ transform: `translateY(${[70, 150, 230][i]}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { by: columns, from: .06 + i * .05, to: .58 + i * .07, ease: 'cubic-bezier(.2, .7, .3, 1)' }));
  const steps = one('.rl-steps');
  play(one('.rl-wire'), [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { by: steps!, from: .3, to: .95 });
  // The quote lights up word by word.
  const quote = one('.rl-cols blockquote'), words = all('.rl-words > span');
  words.forEach((word, i) => play(word, [{ opacity: .14 }, { opacity: 1 }], { by: wide ? columns! : quote!, from: .52 + i / words.length * .34, to: .6 + i / words.length * .34 }));
  return undo;
}

/** Runs the page's motion while `root` shows the page called `key`. */
export function useMotion(root: React.RefObject<HTMLElement>, key: string) {
  useEffect(() => {
    const page = root.current;
    if (!page || calm()) return;
    const undo = [reveal(page), band(page)];
    // After the first paint: measuring the page now would hold that up.
    let late: (() => void)[] = []; const wait = requestAnimationFrame(() => { late = direct(page); });
    return () => { cancelAnimationFrame(wait); [...undo, ...late].forEach(f => f()); };
  }, [root, key]);
}
