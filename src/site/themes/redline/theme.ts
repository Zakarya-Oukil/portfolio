import type { Theme } from '../types';

const theme: Theme = {
  id: 'redline',
  name: 'Redline (cyberpunk)',
  note: 'Black and red, armoured helmets.',
  word: 'DEFENDER',
  ticker: ['Net defender', 'Red team', 'Blue team', 'Assume breach'],
  vars: {
    '--red': '#e3121f', '--red-hi': '#ff3b46', '--deep': '#7c0d15', '--signal': '#9dff7a',
    '--glow-in': '#4a0a10', '--glow-out': '#1b0609', '--band-a': '#8d111a', '--band-b': '#590910',
    '--word-a': '#ff1f2c', '--word-b': '#8f0c15', '--quote-a': '#4c0a10', '--quote-b': '#1d0508', '--on-light': '#5c0a11'
  },
  scene: { key: 0xffe6d8, rim: 0xff1c10, cool: 0x7f9dff, haze: 0xc01208, deep: 0x0a0304, edge: 0xff2a18, sign: .27, air: 'ash' },
  masks: [
    { id: 'sentinel', name: 'Sentinel', note: 'Armoured face plate, twin eye slits.', load: () => import('./sentinel') },
    { id: 'halo', name: 'Halo', note: 'Full helmet, hexagonal eye, horned crest.', load: () => import('./halo') }
  ]
};
export default theme;
