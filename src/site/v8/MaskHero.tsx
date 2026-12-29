import React, { useEffect, useRef, useState } from 'react';
import type { MaskOption, Theme } from '../themes/types';
import type { Stage } from '../hero/stage';

/** Mounts the 3D portrait and keeps it in step with the chosen theme, mask and unmask switch. */
export function MaskHero({ theme, mask, unmasked, area }: { theme: Theme; mask: MaskOption; unmasked: boolean; area: React.RefObject<HTMLElement> }) {
  const mount = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const reticle = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let made: Stage | null = null, gone = false;
    // Without a graphics card to draw on, the plain photo and the page's own backdrop take over.
    const fail = (error: unknown) => { console.error(error); made?.dispose(); made = null; if (!gone) { setStage(null); setFailed(true); } };
    import('../hero/stage')
      .then(m => m.createStage(mount.current!, box.current!, area.current!, reticle.current, () => fail(new Error('The graphics context was lost'))))
      .then(s => { if (gone) s.dispose(); else { made = s; setStage(s); } })
      .catch(fail);
    return () => { gone = true; made?.dispose(); setStage(null); };
  }, [area]);

  useEffect(() => { stage?.setTheme(theme); }, [stage, theme]);
  useEffect(() => { stage?.setUnmasked(unmasked); }, [stage, unmasked]);
  useEffect(() => {
    if (!stage) return;
    let stale = false;
    mask.load().then(m => { if (stale) return; void stage.setMask(m.default()); stage.label(`Portrait of Zakarya Oukil in the ${mask.name} mask. The head follows the pointer and the mask dissolves under it.`); }).catch(error => console.error(error));
    return () => { stale = true; };
  }, [stage, mask]);

  return <>
    <div className="rl-stage" ref={mount} />
    <div className="rl-art" ref={box}>
      {failed && <img src="/hero/portrait.webp" alt="Portrait of Zakarya Oukil" />}
    </div>
    <div className="rl-reticle" ref={reticle} aria-hidden="true"><i /><span>decrypting identity</span></div>
  </>;
}
