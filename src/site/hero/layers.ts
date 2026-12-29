/** Shared by the 3D stage and the plain picture that stands in for it, so this file stays free of three.js. */
// Imported, so that a changed picture gets a new address: the live site lets browsers keep files for a year.
import body from './art/body.webp';
import glasses from './art/glasses.webp';
import head from './art/head.webp';

export const CX = 549;                       // the face's centre line, in pixels of the source photo
export const PIVOT = { x: CX, y: 405 };      // where the neck turns
export const VIEW = { x: 228, y: 40, w: 600, h: 680 };     // the part of the photo's world the figure lives in

/** Where each layer of the portrait sits in the photo: x, y, width, height. Baked by scripts/bake-hero.cjs. */
export const LAYERS = { body: [228, 330, 600, 390], head: [424, 108, 252, 336], glasses: [440, 238, 212, 64] } as const;
export type LayerName = keyof typeof LAYERS;
export const LAYER_NAMES = Object.keys(LAYERS) as LayerName[];
const URLS: Record<LayerName, string> = { body, head, glasses };
export const layerUrl = (name: LayerName) => URLS[name];
