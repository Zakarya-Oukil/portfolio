/** Runs the 3D hero away from the page. Messages are the names of its orders with their arguments; answers are its news. */
import { Orders, createEngine, prepare } from './engine';

const post = (...news: unknown[]) => (self as unknown as Worker).postMessage(news);
let engine: Orders | null = null; const early: [keyof Orders, ...unknown[]][] = [];
const obey = ([name, ...rest]: [keyof Orders, ...unknown[]]) => { Promise.resolve((engine![name] as (...a: unknown[]) => unknown)(...rest)).catch(error => post('failed', String(error?.stack || error))); };

self.onmessage = async (event: MessageEvent) => {
  const [name, ...rest] = event.data;
  if (name === 'prepare') { prepare(rest[0], rest[1]); return; }
  if (name !== 'start') { if (engine) obey(event.data); else early.push(event.data); return; }
  try {
    engine = await createEngine(rest[0] as OffscreenCanvas, rest[1] as OffscreenCanvas, { ready: () => post('ready'), lost: () => post('lost'), worn: on => post('worn', on), sharp: step => post('sharp', step), pace: (...p) => post('pace', ...p) }, rest[2] as boolean, rest[3] as number);
    early.splice(0).forEach(obey);
  } catch (error) { post('failed', String((error as Error)?.stack || error)); }
};
