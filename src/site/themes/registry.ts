/**
 * Every look of the site. To change a theme, edit its theme.ts; to change a mask, edit its file.
 * To add one: copy a theme folder, give it a new id and list it in THEMES. The admin picks it up.
 * This file stays free of three.js so the admin can read it cheaply: masks load on demand.
 */
import blueline from './blueline/theme';
import emberline from './emberline/theme';
import redline from './redline/theme';
import type { Theme } from './types';

export const THEMES: Theme[] = [redline, blueline, emberline];

export interface Appearance { theme: string; masks: Record<string, string> }
export const DEFAULT_APPEARANCE: Appearance = { theme: redline.id, masks: Object.fromEntries(THEMES.map(t => [t.id, t.masks[0].id])) };

/** The theme and mask to show. Unknown ids fall back, so an old saved choice never breaks the page. */
export function resolve(appearance: Appearance, override: { theme?: string | null; mask?: string | null } = {}) {
  const theme = THEMES.find(t => t.id === override.theme) || THEMES.find(t => t.id === appearance.theme) || THEMES[0];
  const mask = theme.masks.find(m => m.id === override.mask) || theme.masks.find(m => m.id === appearance.masks?.[theme.id]) || theme.masks[0];
  return { theme, mask };
}
