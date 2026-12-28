import React, { useEffect, useRef, useState } from 'react';

/**
 * The portrait and its robotic mask, drawn in one WebGL canvas. The pointer paints "heat" into a small grid;
 * where the heat beats a per-cell threshold the mask breaks into hexagons and dissolves, then heals itself.
 * The art and the numbers below come from scripts/bake-mask.cjs.
 */
const FRAME = { w: 600, h: 624 };
const GRID = { w: 100, h: 104 };
const ASSETS = ['portrait', 'mask-albedo', 'mask-normal', 'mask-surface'].map(n => `/redline/${n}.webp`);

const VERT = `attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`;
const FRAG = `precision highp float;
varying vec2 uv;
uniform sampler2D uPortrait, uAlbedo, uNormal, uSurface, uHeat;
uniform vec2 uPointer; uniform float uTime, uIntro;

float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y); }
// xy: cell id, z: 0 at the centre of a hexagon, 1 on its edge
vec3 hex(vec2 p){ vec2 r = vec2(1., 1.732), h = r*.5;
  vec2 a = mod(p, r)-h, b = mod(p-h, r)-h;
  vec2 g = dot(a,a) < dot(b,b) ? a : b;
  vec2 q = abs(g);
  return vec3(p-g, max(q.x, q.x*.5+q.y*.866)*2.); }

void main(){
  vec2 src = uv*vec2(600.,624.);                       // source-photo pixels inside the portrait window
  vec4 person = texture2D(uPortrait, uv);
  // red light from the left, cold light from the right, following the silhouette
  float l = texture2D(uPortrait, uv - vec2(.014, .004)).a, r = texture2D(uPortrait, uv + vec2(.014, -.004)).a;
  vec3 col = person.rgb * vec3(1.02, .93, .92);
  col += vec3(1., .07, .12) * clamp(person.a - l, 0., 1.) * .5;
  col += vec3(.55, .08, .12) * clamp(person.a - r, 0., 1.) * .4;
  col *= mix(vec3(1.), vec3(1.16, .8, .8), smoothstep(.55, .0, uv.x));
  float alpha = person.a;

  vec2 muv = (src + vec2(228.,96.) - vec2(394.,160.)) / vec2(310.,300.);
  if (muv.x > 0. && muv.x < 1. && muv.y > 0. && muv.y < 1.) {
    vec4 albedo = texture2D(uAlbedo, muv);
    vec3 n = texture2D(uNormal, muv).rgb*2.-1.; n = normalize(n);
    vec3 surf = texture2D(uSurface, muv).rgb;

    float heat = texture2D(uHeat, uv).r * 2.;
    vec3 cell = hex(src / 8.5);
    float thr = .22 + .5*mix(noise(src*.035 + 7.), hash(floor(cell.xy*7.)), .4);
    float d = heat - thr;                               // > 0 means gone
    float near = smoothstep(-.2, .0, d);
    float shape = 1. - smoothstep(1. - near*.96 - .07, 1. - near*.96 + .07, cell.z);
    float keep = mix(1., shape, step(.001, near)) * (1. - step(0., d));
    float rim = exp(-abs(d)*15.) * step(.02, heat);

    vec3 key = normalize(vec3((uPointer - uv)*2.2 + vec2(0., -.18), .75));
    float diff = max(dot(n, key), 0.);
    float spec = pow(max(dot(reflect(-key, n), vec3(0.,0.,1.)), 0.), 10. + surf.g*44.);
    float side = pow(max(dot(n, normalize(vec3(-.92, -.1, .38))), 0.), 3.);
    float top = pow(max(dot(n, normalize(vec3(.25, -.85, .45))), 0.), 5.);
    vec3 metal = albedo.rgb * (.42 + .95*diff) * surf.b;
    metal += vec3(1., .86, .84) * spec * surf.g * .55;
    metal += vec3(.95, .05, .1) * side * (.2 + surf.g*.5);
    metal += vec3(.7, .75, .85) * top * surf.g * .22;
    float sweep = exp(-pow((muv.y - fract(uTime*.16)*1.8 + .4)*16., 2.));
    metal += vec3(.9, .2, .24) * sweep * .1;
    float pulse = .82 + .18*sin(uTime*2.4 - muv.y*7.);
    vec3 light = vec3(1., .08, .14)*surf.r*pulse*1.25 + vec3(1., .75, .7)*smoothstep(.82, 1., surf.r)*.7;

    float m = albedo.a * keep * uIntro;
    col = mix(col, metal + light, m);
    alpha = max(alpha, m);

    float edge = rim * albedo.a * uIntro;
    float frag = step(.001, near) * (1.-shape) * step(d, 0.) * albedo.a * uIntro;
    col += vec3(1., .13, .18) * (edge*1.05 + frag*.18) + vec3(1., .8, .7)*pow(edge, 4.)*.6;
    alpha = max(alpha, edge);
  }
  alpha *= smoothstep(1., .78, uv.y);
  gl_FragColor = vec4(col*alpha, alpha);
}`;

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

export function MaskHero({ unmasked, area }: { unmasked: boolean; area: React.RefObject<HTMLElement> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reticle = useRef<HTMLDivElement>(null);
  const flag = useRef(unmasked);
  const wake = useRef<() => void>(() => {});
  const [failed, setFailed] = useState(false);
  flag.current = unmasked;
  useEffect(() => wake.current(), [unmasked]);

  useEffect(() => {
    const canvas = canvasRef.current, host = area.current;
    if (!canvas || !host) return;
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false });
    if (!gl) { setFailed(true); return; }
    let dead = false, raf = 0, visible = true;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const heat = new Float32Array(GRID.w * GRID.h);
    const bytes = new Uint8Array(GRID.w * GRID.h);
    const pointer = { x: .3, y: .2 }, eased = { x: .3, y: .2 };
    let stroke: { x: number; y: number } | null = null;
    let lastInput = -1e9, start = 0, last = 0;

    /** Paint a soft round brush (in frame uv) along a segment. */
    const brush = (ax: number, ay: number, bx: number, by: number, strength: number) => {
      const radius = 12.5;                                    // grid cells, about 75 source pixels
      const steps = Math.max(1, Math.ceil(Math.hypot((bx - ax) * GRID.w, (by - ay) * GRID.h) / 3));
      for (let s = 0; s <= steps; s++) {
        const cx = (ax + (bx - ax) * s / steps) * GRID.w, cy = (ay + (by - ay) * s / steps) * GRID.h;
        for (let y = Math.max(0, Math.floor(cy - radius)); y < Math.min(GRID.h, cy + radius); y++)
          for (let x = Math.max(0, Math.floor(cx - radius)); x < Math.min(GRID.w, cx + radius); x++) {
            const f = 1 - Math.hypot(x + .5 - cx, y + .5 - cy) / radius;
            if (f <= 0) continue;
            const target = Math.min(1.45, f * 2.4) * strength, k = y * GRID.w + x;
            if (target > heat[k]) heat[k] += (target - heat[k]) * .34;
          }
      }
    };

    const toFrame = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
    };
    const move = (event: PointerEvent) => {
      const p = toFrame(event);
      pointer.x = p.x; pointer.y = p.y;
      const onArt = p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1;
      if (onArt) { lastInput = performance.now(); if (stroke) brush(stroke.x, stroke.y, p.x, p.y, 1); stroke = p; } else stroke = null;
      const el = reticle.current;
      if (el && event.pointerType === 'mouse') {
        const box = host.getBoundingClientRect();
        el.style.transform = `translate(${event.clientX - box.left}px, ${event.clientY - box.top}px)`;
        el.classList.toggle('on', onArt && p.x > .2 && p.x < .8 && p.y < .62);
      }
    };
    const leave = () => { stroke = null; reticle.current?.classList.remove('on'); };
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerdown', move);
    host.addEventListener('pointerleave', leave);
    host.addEventListener('pointercancel', leave);

    let cleanupGl = () => {};
    Promise.all(ASSETS.map(load)).then(images => {
      if (dead) return;
      const program = gl.createProgram()!;
      for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(program)); setFailed(true); return; }
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(program, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const textures = ['uPortrait', 'uAlbedo', 'uNormal', 'uSurface', 'uHeat'].map((name, unit) => {
        const texture = gl.createTexture()!;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
        if (images[unit]) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, images[unit]);
        gl.uniform1i(gl.getUniformLocation(program, name), unit);
        return texture;
      });
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      const uPointer = gl.getUniformLocation(program, 'uPointer'), uTime = gl.getUniformLocation(program, 'uTime'), uIntro = gl.getUniformLocation(program, 'uIntro');

      const frame = (now: number) => {
        raf = 0;
        if (!start) start = last = now;
        const dt = Math.min(.05, (now - last) / 1000), t = (now - start) / 1000;
        last = now;
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }

        // With nobody touching it, a short scan passes over the eyes so visitors learn it opens.
        const idle = (now - lastInput) / 1000;
        const phase = (t - 1.6) % 7.5;
        if (!reduce && !flag.current && idle > 4 && t > 1.6 && phase < 1.5) {
          const at = (q: number) => ({ x: .34 + q * .38, y: .24 + Math.sin(q * Math.PI * 1.3) * .14 });
          const a = at(Math.max(0, phase - dt) / 1.5), b = at(phase / 1.5);
          brush(a.x, a.y, b.x, b.y, .9);
          pointer.x = b.x; pointer.y = b.y;
        }
        // The unmask switch sweeps the whole face from the top down.
        for (let y = 0; y < GRID.h; y++) {
          const fade = dt * .8;
          for (let x = 0; x < GRID.w; x++) {
            const k = y * GRID.w + x;
            if (flag.current) heat[k] = Math.max(heat[k] - fade, Math.min(1.5, heat[k] + (reduce ? 2 : Math.max(0, 1 - y / GRID.h * .9) * dt * 2.6)));
            else heat[k] = Math.max(0, heat[k] - fade);
            bytes[k] = Math.min(255, heat[k] * 127.5);
          }
        }
        eased.x += (pointer.x - eased.x) * .12; eased.y += (pointer.y - eased.y) * .12;
        gl.activeTexture(gl.TEXTURE4);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, GRID.w, GRID.h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes);
        gl.uniform2f(uPointer, eased.x, eased.y);
        gl.uniform1f(uTime, reduce ? 0 : t);
        gl.uniform1f(uIntro, reduce ? 1 : Math.min(1, t / .9));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        canvas.dataset.ready = 'true';
        if (visible) raf = requestAnimationFrame(frame);
      };
      wake.current = () => { if (!raf && !dead && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } };
      cleanupGl = () => { textures.forEach(x => gl.deleteTexture(x)); gl.deleteBuffer(buffer); gl.deleteProgram(program); };
      raf = requestAnimationFrame(frame);
    }).catch(() => setFailed(true));

    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake.current(); });
    observer.observe(canvas);
    return () => {
      dead = true; cancelAnimationFrame(raf); observer.disconnect(); wake.current = () => {}; cleanupGl();
      host.removeEventListener('pointermove', move); host.removeEventListener('pointerdown', move);
      host.removeEventListener('pointerleave', leave); host.removeEventListener('pointercancel', leave);
    };
  }, [area]);

  const alt = 'Portrait of Zakarya Oukil wearing a black and red robotic mask that dissolves under the pointer';
  return <>
    <div className="rl-art" style={{ aspectRatio: `${FRAME.w} / ${FRAME.h}` }}>
      {failed ? <img src={ASSETS[0]} alt="Portrait of Zakarya Oukil" /> : <canvas ref={canvasRef} role="img" aria-label={alt} />}
    </div>
    <div className="rl-reticle" ref={reticle} aria-hidden="true"><i /><span>decrypting identity</span></div>
  </>;
}
