/** What a page has and a worker lacks: canvases to draw on, pictures and a typeface. Works in both. */
import monoUrl from '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2?url';

export type Ink = CanvasRenderingContext2D;
/** A canvas to draw a texture on. */
export function canvas2d(w: number, h: number, often = false): Ink {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: often }) as unknown as Ink;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return c.getContext('2d', { willReadFrequently: often })!;
}
const pictures = new Map<string, Promise<ImageBitmap>>();
/** A picture, ready for the graphics card. Its first row is the top one: turn `v` over when sampling it. Fetched once. */
export function picture(url: string): Promise<ImageBitmap> {
  let wanted = pictures.get(url);
  if (!wanted) { wanted = develop(url); pictures.set(url, wanted); wanted.catch(() => pictures.delete(url)); }
  return wanted;
}
async function develop(url: string): Promise<ImageBitmap> {
  const file = await fetch(url);
  if (!file.ok) throw new Error(`${url}: ${file.status}`);
  return createImageBitmap(await file.blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
}
/** The face used for stencils on the masks. A mask can do without it, so it is never waited for long. */
let mono: Promise<unknown> | null = null;
export const loadMono = () => (mono ??= fetchMono());
function fetchMono(): Promise<unknown> {
  const face = new FontFace('JetBrains Mono Variable', `url(${monoUrl})`, { weight: '100 800' }), fonts = (globalThis as unknown as { fonts?: FontFaceSet }).fonts || document.fonts;
  return Promise.race([face.load().then(f => fonts.add(f), () => {}), new Promise(r => setTimeout(r, 1500))]);
}
