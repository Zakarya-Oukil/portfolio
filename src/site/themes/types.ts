import type { Mask } from '../hero/kit';

export interface MaskOption { id: string; name: string; note: string; load: () => Promise<{ default: () => Mask }> }

export interface Theme {
  id: string;
  name: string;
  note: string;
  /** The huge word behind the portrait. */
  word: string;
  ticker: string[];
  /** CSS custom properties used by v8.css. */
  vars: Record<string, string>;
  /** Colours used inside the 3D scene. */
  scene: { rim: number; edge: number; suit: null | { cloth: number; thread: number } };
  masks: MaskOption[];
}
