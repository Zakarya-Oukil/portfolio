import React, { useEffect, useRef, useState } from 'react';
import type { MaskOption, Theme } from '../themes/types';
import type { Stage } from '../hero/stage';

/** Mounts the 3D portrait and keeps it in step with the chosen theme, mask and unmask switch. */
export function MaskHero({ theme, mask, unmasked, area }: { theme: Theme; mask: MaskOption; unmasked: boolean; area: React.RefObject<HTMLElement> }) {
  const mount = useRef<HTMLDivElement>(null);
  const reticle = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let made: Stage | null = null, gone = false;
    import('../hero/stage')
      .then(m => m.createStage(mount.current!, area.current!, reticle.current))
      .then(s => { if (gone) s.dispose(); else { made = s; setStage(s); } })
      .catch(error => { console.error(error); if (!gone) setFailed(true); });
    return () => { gone = true; made?.dispose(); setStage(null); };
  }, [area]);

  useEffect(() => { stage?.setTheme(theme); }, [stage, theme]);
  useEffect(() => { stage?.setUnmasked(unmasked); }, [stage, unmasked]);
  useEffect(() => {
    if (!stage) return;
    let stale = false;
    mask.load().then(m => { if (stale) return; stage.setMask(m.default()); stage.label(`Portrait of Zakarya Oukil in the ${mask.name} mask. The head follows the pointer and the mask dissolves under it.`); }).catch(error => console.error(error));
    return () => { stale = true; };
  }, [stage, mask]);

  return <>
    <div className="rl-art" ref={mount}>
      {failed && <img src="/hero/portrait.webp" alt="Portrait of Zakarya Oukil" />}
    </div>
    <div className="rl-reticle" ref={reticle} aria-hidden="true"><i /><span>decrypting identity</span></div>
  </>;
}
