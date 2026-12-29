import { useEffect, useState } from 'react';
import { Appearance, DEFAULT_APPEARANCE, resolve } from './registry';

/** The admin lives on its own host; in development the same server answers. */
const LOCAL = typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
const ENDPOINT = `${LOCAL ? '' : 'https://admin.zakaryaoukil.com'}/api/appearance`;
const KEY = 'zak.appearance';

const read = (value: any): Appearance | null => (value && typeof value.theme === 'string' ? { theme: value.theme, masks: { ...DEFAULT_APPEARANCE.masks, ...value.masks } } : null);
const cached = () => { try { return read(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return null; } };

/** The look the owner chose in the admin. `?theme=redline&mask=halo` previews any other. */
export function useAppearance() {
  const [appearance, setAppearance] = useState<Appearance>(() => cached() || DEFAULT_APPEARANCE);
  useEffect(() => {
    let alive = true;
    fetch(ENDPOINT, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(data => {
      const next = read(data);
      if (!alive || !next) return;
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage is optional */ }
      setAppearance(next);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const query = new URLSearchParams(window.location.search);
  // VITE_THEME and VITE_MASK pin a local server to one look, so several can run side by side.
  return resolve(appearance, { theme: query.get('theme') || import.meta.env.VITE_THEME, mask: query.get('mask') || import.meta.env.VITE_MASK });
}
