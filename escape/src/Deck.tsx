import engineUrl from './engine.bundle.js?url';
import { useEffect } from 'react';

export default function Deck() {
  useEffect(() => {
    const engine = document.createElement('script');
    engine.type = 'module';
    engine.src = engineUrl;
    document.body.appendChild(engine);
    return () => engine.remove();
  }, []);

  return <>
<main id="stage">
  <img className="world" src="assets/hall.jpg" alt="" />
  <img className="frost" src="assets/hall.jpg" alt="" />
  <div className="glass"></div>
  <canvas className="world"></canvas>
  <div id="flash"></div>
  <div id="card" hidden></div>
  <section id="copy"></section>
  <div id="actions"></div>
  <p id="say"></p>
  <nav><button id="prev" aria-label="Previous">‹</button><button id="next" aria-label="Next">›</button></nav>
</main>
<div id="black" hidden></div>
</>;
}
