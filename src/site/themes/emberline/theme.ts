import type { Theme } from '../types';

const theme: Theme = {
  id: 'emberline',
  name: 'Emberline (cyberpunk)',
  note: 'Black and molten orange, fractured mask.',
  word: 'DEFENDER',
  ticker: ['Net defender', 'Red team', 'Blue team', 'Assume breach'],
  vars: {
    '--red': '#c24a00', '--red-hi': '#ff8a2b', '--deep': '#7a2c00', '--signal': '#ffd27a',
    '--glow-in': '#4a1e05', '--glow-out': '#1c0c04', '--band-a': '#97400a', '--band-b': '#5c2505',
    '--word-a': '#ff7a18', '--word-b': '#8f3a05', '--quote-a': '#4c2008', '--quote-b': '#1d0c04', '--on-light': '#6b2900'
  },
  scene: { key: 0xffe3c8, rim: 0xff5a08, cool: 0x5f8dd0, haze: 0xb03c04, deep: 0x0a0402, edge: 0xff6a14, sign: .27, air: 'embers' },
  masks: [
    { id: 'fracture', name: 'Fracture', note: 'Black glass face, split open over fire.', load: () => import('./fracture').then(async m => { await m.ready; return m; }) }
  ]
};
export default theme;
