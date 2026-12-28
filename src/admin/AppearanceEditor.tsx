import React from 'react';
import { Appearance, DEFAULT_APPEARANCE, THEMES, resolve } from '../site/themes/registry';

/** Picks the theme and the mask visitors see. The choice is saved with "Save & publish". */
export function AppearanceEditor({ value, siteUrl, onChange }: { value?: Appearance; siteUrl: string; onChange: (next: Appearance) => void }) {
  const current: Appearance = { theme: value?.theme || DEFAULT_APPEARANCE.theme, masks: { ...DEFAULT_APPEARANCE.masks, ...value?.masks } };
  return <div>
    <div className="admin-view-header"><div>
      <h2>Theme and mask</h2>
      <p>Choose the look of the public site. Each theme remembers its own mask. Press Save &amp; publish to apply.</p>
    </div></div>
    {THEMES.map(theme => {
      const active = current.theme === theme.id;
      const chosen = resolve({ theme: theme.id, masks: current.masks }).mask.id;
      return <div className="admin-card" key={theme.id}>
        <div className="admin-card-header">
          <h3>{theme.name}{active ? ' — live' : ''}</h3>
          <button type="button" className="admin-primary-btn" disabled={active} onClick={() => onChange({ ...current, theme: theme.id })}>{active ? 'Selected' : 'Use this theme'}</button>
        </div>
        <p>{theme.note}</p>
        <fieldset style={{ border: 0, padding: 0, margin: '12px 0 0', display: 'grid', gap: 8 }}>
          <legend>Mask</legend>
          {theme.masks.map(mask => <label key={mask.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', minHeight: 36 }}>
            <input type="radio" name={`mask-${theme.id}`} checked={chosen === mask.id} onChange={() => onChange({ ...current, masks: { ...current.masks, [theme.id]: mask.id } })} />
            <strong>{mask.name}</strong><span>{mask.note}</span>
            <a href={`${siteUrl.replace(/\/$/, '')}/?theme=${theme.id}&mask=${mask.id}`} target="_blank" rel="noreferrer noopener">Preview</a>
          </label>)}
        </fieldset>
      </div>;
    })}
  </div>;
}
