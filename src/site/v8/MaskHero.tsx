import React, { useEffect, useRef, useState } from 'react';
import type { MaskOption, Theme } from '../themes/types';
import { Stage, createStage } from '../hero/stage';
import { LAYERS, LAYER_NAMES, VIEW, layerUrl } from '../hero/layers';

/** A picture of each mask as it sits on the face: on screen with the page, long before the 3D is ready. */
const STILLS = import.meta.glob('../hero/art/still-*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const percent = (v: number, of: number) => `${(v / of * 100).toFixed(3)}%`;
/** The photo as plain images: on screen at once, and pixel for pixel where the 3D portrait takes over. */
const Photo = () => <>{LAYER_NAMES.map((name, i) => {
  const [x, y, w, h] = LAYERS[name];
  return <img key={name} src={layerUrl(name)} alt={i === 1 ? 'Portrait of Zakarya Oukil' : ''} draggable={false} {...{ fetchpriority: 'high' }}
    style={{ left: percent(x - VIEW.x, VIEW.w), top: percent(y - VIEW.y, VIEW.h), width: percent(w, VIEW.w), height: percent(h, VIEW.h) }} />;
})}</>;

/** Mounts the 3D portrait and keeps it in step with the chosen theme, mask and unmask switch. */
export function MaskHero({ theme, mask, unmasked, area }: { theme: Theme; mask: MaskOption; unmasked: boolean; area: React.RefObject<HTMLElement> }) {
  const mount = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const reticle = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);

  useEffect(() => {
    // Not at once: in development React mounts everything twice, and one scene is plenty.
    let made: Stage | null = null;
    // Without a graphics card to draw on, the plain photo and the page's own backdrop simply stay.
    const fail = (reason: Error) => { console.error(reason); made?.dispose(); made = null; setStage(null); };
    const begin = setTimeout(() => { try { made = createStage(mount.current!, box.current!, area.current!, reticle.current, fail); setStage(made); } catch (error) { fail(error as Error); } });
    return () => { clearTimeout(begin); made?.dispose(); made = null; setStage(null); };
  }, [area]);

  useEffect(() => { stage?.unmasked(unmasked); }, [stage, unmasked]);
  useEffect(() => {
    stage?.look(theme.id, mask.id);
    stage?.label(`Portrait of Zakarya Oukil in the ${mask.name} mask. The head follows the pointer and the mask opens under it.`);
  }, [stage, theme.id, mask.id, mask.name]);

  return <>
    <div className="rl-stage" ref={mount} />
    <div className="rl-art" ref={box}><div className="rl-photo"><Photo />{!unmasked && <img src={STILLS[`../hero/art/still-${mask.id}.webp`]} alt="" draggable={false} {...{ fetchpriority: 'high' }} style={{ left: 0, top: 0, width: '100%', height: '100%' }} />}</div></div>
    <div className="rl-reticle" ref={reticle} aria-hidden="true"><i /><span>decrypting identity</span></div>
  </>;
}
