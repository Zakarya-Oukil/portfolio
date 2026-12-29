import type { Theme } from '../types';

const theme: Theme = {
  id: 'blueline',
  name: 'Blueline (cyberpunk)',
  note: 'Black and electric blue, LED helmet or half-face respirator.',
  word: 'DEFENDER',
  ticker: ['Net defender', 'Red team', 'Blue team', 'Assume breach'],
  vars: {
    '--red': '#0878e0', '--red-hi': '#3fb0ff', '--deep': '#064a8c', '--signal': '#7dffd4',
    '--glow-in': '#062c4c', '--glow-out': '#04131f', '--band-a': '#0758a6', '--band-b': '#053767',
    '--word-a': '#1498ff', '--word-b': '#07508f', '--quote-a': '#062d4d', '--quote-b': '#031321', '--on-light': '#063f73'
  },
  scene: { key: 0xd8e8ff, rim: 0x1186ff, cool: 0x9a7bff, haze: 0x0a4fb0, deep: 0x02060d, edge: 0x2cb0ff, sign: .33, air: 'rain' },
  masks: [
    { id: 'relay', name: 'Relay', note: 'Gloss dome, LED eyes, vented fins, cables.', load: () => import('./relay') },
    { id: 'tracer', name: 'Tracer', note: 'Half-face respirator, live circuit traces.', load: () => import('./tracer') }
  ]
};
export default theme;
