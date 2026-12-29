import type { Air } from '../hero/air';
import type { Mask } from '../hero/kit';

export interface MaskOption { id: string; name: string; note: string; load: () => Promise<{ default: () => Mask | Promise<Mask> }> }

export interface Theme {
  id: string;
  name: string;
  note: string;
  /** The huge word behind the portrait. */
  word: string;
  ticker: string[];
  /** CSS custom properties used by v8.css. */
  vars: Record<string, string>;
  /** The film set. `key` lights the front, `rim` is the lamp behind, `cool` a faint one from the side; `haze` and `deep` fill the air and the dark, `sign` is how bright the big word burns. */
  scene: { key: number; rim: number; cool: number; haze: number; deep: number; edge: number; sign: number; air: Air };
  masks: MaskOption[];
}
