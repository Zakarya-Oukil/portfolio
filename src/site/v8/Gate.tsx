import React, { useEffect, useRef, useState } from 'react';
import { setCurtain, usePath } from '../router';
import { calm } from './motion';

const CLOSE = 330, OPEN = 560;
/** Between pages the two halves of a mask slam shut over the screen, and part again on the new page. */
export function Gate() {
  const [state, setState] = useState<'open' | 'shut' | 'opening'>('open');
  const path = usePath(), first = useRef(true), timer = useRef(0);

  useEffect(() => {
    setCurtain(() => new Promise(done => { if (calm()) { done(); return; } clearTimeout(timer.current); setState('shut'); setTimeout(done, CLOSE); }));
    return () => { setCurtain(null); clearTimeout(timer.current); };
  }, []);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    // One frame for the new page to be laid out behind closed doors.
    const wait = requestAnimationFrame(() => requestAnimationFrame(() => { setState(s => (s === 'shut' ? 'opening' : s)); timer.current = window.setTimeout(() => setState('open'), OPEN); }));
    return () => cancelAnimationFrame(wait);
  }, [path]);

  return <div className="rl-gate" data-state={state} aria-hidden="true"><i /><i /><b /></div>;
}
