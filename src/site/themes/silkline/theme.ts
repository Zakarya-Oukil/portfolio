import type { Theme } from '../types';

const theme: Theme = {
  id: 'silkline',
  name: 'Silkline (spider)',
  note: 'An original web-weaver look: plum, mint and gold.',
  word: 'WEAVER',
  ticker: ['Follow the thread', 'Red team', 'Blue team', 'Every node watched'],
  vars: {
    '--red': '#7b2ee0', '--red-hi': '#4dffd2', '--deep': '#2c1459', '--signal': '#ffc247',
    '--glow-in': '#2b1157', '--glow-out': '#120828', '--band-a': '#3d1b76', '--band-b': '#1d0c3d',
    '--word-a': '#8f46ff', '--word-b': '#3b1a80', '--quote-a': '#2a1252', '--quote-b': '#10081f', '--on-light': '#2c1459'
  },
  scene: { rim: 0x8a3dff, edge: 0x4dffd2, suit: { cloth: 0x2c1250, thread: 0x4dffd2 } },
  masks: [
    { id: 'loom', name: 'Loom', note: 'Stitched teal hood, silver cord, four mesh lenses.', load: () => import('./loom') },
    { id: 'weaver', name: 'Weaver', note: 'Woven shell, eight faceted lenses.', load: () => import('./weaver') },
    { id: 'orbweb', name: 'Orb web', note: 'Drilled graphite, honeycomb visor, gold.', load: () => import('./orbweb') }
  ]
};
export default theme;
