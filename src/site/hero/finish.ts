/**
 * How a mask looks. When it is put on it is photographed once from the front, and that picture tells the
 * shader where its edges, seams, shadows and lamps are: paint rubs off edges, dirt gathers in seams, and
 * its lights fall on what is near them. After that, one short shader draws all of it.
 */
import * as THREE from 'three';
import { Mask, PIVOT, VIEW } from './kit';
import { Forged, POSE, SKINS, forge } from './forge';
import { canvas2d } from './offpage';
import { ROOM, TOWARDS } from './studio';
import type { Film } from './film';
import type { Surfaces } from './surfaces';

const REST = new THREE.Vector4(VIEW.x - PIVOT.x, PIVOT.y - VIEW.y - VIEW.h, VIEW.w, VIEW.h);

/** Shared by the mask, the portrait and the pieces that fly off. */
export function createShared(surfaces: Surfaces) {
  const color = () => ({ value: new THREE.Color() });
  return {
    uHeat: { value: null as THREE.Texture | null }, uSize: { value: new THREE.Vector2(1, 1) }, uEdge: color(), uBurn: { value: 0 }, uTime: { value: 0 }, uHead: { value: new THREE.Matrix4() },
    uBaked: { value: null as THREE.Texture | null }, uSpill: { value: null as THREE.Texture | null }, uMarks: { value: null as THREE.Texture | null }, uMarkTint: color(), uGrime: { value: surfaces.grime }, uBumps: { value: surfaces.bumps }, uRestBox: { value: REST },
    uRoom: { value: null as THREE.Texture | null }, uSpin: { value: new THREE.Vector3() }, uAround: { value: Array.from({ length: 6 }, () => new THREE.Color()) },
    uKey: color(), uBack: color(), uKeyAt: { value: TOWARDS.key }, uBackAt: { value: TOWARDS.back }, uLights: { value: 1 },
    uApart: { value: 1 }, uPop: { value: 0 }, uWhirl: { value: 0 }, uSeam: { value: 0 }, uPower: { value: 1 }, uBoot: { value: 2 }, uEyes: { value: 1 }, uFire: { value: 1 }, uWorn: { value: 0 }, uLampsOnly: { value: 0 }
  };
}
export type Shared = ReturnType<typeof createShared>;

export const NOISE = `
float dHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float dNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(dHash(i), dHash(i+vec2(1,0)), f.x), mix(dHash(i+vec2(0,1)), dHash(i+1.), f.x), f.y); }`;

/** Where the pointer has been the mask is open: hexagons, or a burnt edge. Also hides plates once they are behind the head. */
const CUT = `
uniform sampler2D uHeat; uniform vec2 uSize; uniform float uBurn; varying vec4 vAway;
${NOISE}
void cut(out float hot, out float rimmed, out float charred){
  hot = 0.; rimmed = 1.; charred = 1.;
  if (vAway.w > .0 && vAway.w < 1.5 && vAway.x < 0. && vAway.y > 0.) discard;
  if (vAway.w > 1.5) {
    // A splinter burns up as it flies, from its cracks inwards.
    float left = dNoise(gl_FragCoord.xy*.05)*.35 + vAway.z*.75, gone = vAway.y*1.25 - .12 - left; if (gone > 0.) discard; hot = exp(gone*16.)*smoothstep(.02, .2, vAway.y); charred = 1. - .8*smoothstep(-.3, 0., gone);
  }
  vec2 screen = vec2(gl_FragCoord.x/uSize.x, 1. - gl_FragCoord.y/uSize.y), src = screen*vec2(600., 680.);
  float heat = texture2D(uHeat, screen).r*2., gone;
  if (heat < .02) return;
  if (uBurn > .5) {
    float thr = .16 + .62*(dNoise(src*.028 + 3.)*.6 + dNoise(src*.085)*.28 + dNoise(src*.27)*.12);
    gone = heat - thr; if (gone > 0.) discard;
    hot = max(hot, exp(gone*26.)); charred = min(charred, 1. - .85*smoothstep(-.2, -.02, gone));
  } else {
    vec2 p = src/8.5, r = vec2(1., 1.732), h = r*.5, a = mod(p, r)-h, b = mod(p-h, r)-h, g = dot(a,a) < dot(b,b) ? a : b, q = abs(g);
    float edgeDist = max(q.x, q.x*.5+q.y*.866)*2., thr = .22 + .5*mix(dNoise(src*.035 + 7.), dHash(floor((p-g)*7.)), .4);
    gone = heat - thr; float near = smoothstep(-.2, 0., gone);
    if (gone > 0. || (near > .001 && edgeDist > 1. - near*.96)) discard;
    // Each cell shrinks as it goes, and only its cut edge is hot.
    hot = max(hot, exp(-abs(gone)*11.)); rimmed = pow(clamp(edgeDist/max(1. - near*.96, .04), 0., 1.), 5.);
  }
}`;

const VERT = `
attribute vec2 info; uniform mat4 uHead; uniform vec2 uHub;
${POSE}
#ifdef OPEN
  varying vec4 vAway;
#endif
#ifndef DEPTH
  uniform vec4 uSkins[SKINS]; varying vec3 vRest, vNormal; varying vec2 vAt; varying float vPhase, vOrder;
  flat varying vec4 vTint, vFeel, vGlow, vBeat, vLookA, vLookB; flat varying vec3 vBare, vDust;
#endif
invariant gl_Position;
void main(){
  float code = info.x, skin = floor(code/1024.), go = 0., order = 0.; int id = int(code - skin*1024. + .5);
  vec3 p = position, n = normal;
  #ifdef OPEN
    pose(id, p, n, go, order);
    float kind = texelFetch(uParts, ivec2(1, id), 0).y; vAway = vec4(p.z, go, info.y, kind > 1.5 ? 2. : kind < .5 && position.z > 2. ? 1. : 0.);
  #else
    // Closed, nothing moves but the ear turbines.
    if (info.y < -.5) { float s = sin(uWhirl*sign(p.x)), k = cos(uWhirl*sign(p.x)); vec2 c = vec2(uHub.x*sign(p.x), uHub.y), d = p.xy - c; p.xy = c + vec2(d.x*k - d.y*s, d.x*s + d.y*k); n.xy = vec2(n.x*k - n.y*s, n.x*s + n.y*k); }
  #endif
  vec3 world = seen((uHead*vec4(rested(p), 1.)).xyz);
  gl_Position = projectionMatrix*viewMatrix*vec4(world, 1.);
  #ifndef DEPTH
    vRest = position; vNormal = mat3(uHead)*n; vPhase = info.y; vOrder = order;
    int s = int(skin + .5)*8;
    #define SKIN(i) uSkins[s + i]
    vTint = SKIN(0); vFeel = SKIN(1); vGlow = SKIN(2); vBeat = SKIN(3); vLookA = SKIN(4); vLookB = SKIN(5); vBare = SKIN(6).rgb; vDust = SKIN(7).rgb;
    #ifdef PICTURE
      vAt = uv;
    #else
      vAt = vec2(0.);
    #endif
  #endif
}`;

const FRAG = `
uniform sampler2D uBaked, uSpill, uGrime, uBumps, uMarks; uniform vec4 uRestBox; uniform vec3 uEdge, uMarkTint, uKey, uBack, uKeyAt, uBackAt;
uniform float uTime, uSeam, uPower, uBoot, uEyes, uFire, uLights, uLampsOnly, uPop;
varying vec3 vRest, vNormal; varying vec2 vAt; varying float vPhase, vOrder;
flat varying vec4 vTint, vFeel, vGlow, vBeat, vLookA, vLookB; flat varying vec3 vBare, vDust;
#ifdef PICTURE
  uniform sampler2D uPicture;
#endif
${ROOM}
#ifdef OPEN
  ${CUT}
#endif
vec3 shine(vec3 f0, float rough, vec3 n, vec3 l){
  vec3 h = normalize(l + vec3(0., 0., 1.)); float nh = clamp(dot(n, h), 0., 1.), lh = clamp(dot(l, h), 0., 1.), a = rough*rough, a2 = a*a, d = nh*nh*(a2 - 1.) + 1.0001;
  return f0*(a2/(d*d*max(.1, lh*lh)*(a*4. + 2.)));
}
vec2 split(float rough, float nv){ vec4 r = rough*vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float k = min(r.x*r.x, exp2(-9.28*nv))*r.x + r.y; return vec2(-1.04, 1.04)*k + r.zw; }

void main(){
  float hot = 0., rimmed = 1., charred = 1.;
  #ifdef OPEN
    cut(hot, rimmed, charred);
  #endif
  vec2 at = (vRest.xy - uRestBox.xy)/uRestBox.zw, detail = vRest.xy*.0068 + vec2(vLookB.w, fract(vLookB.w*1.7));
  vec4 baked = texture2D(uBaked, at), grime = texture2D(uGrime, detail), bumps = texture2D(uBumps, detail)*2. - 1.;
  float edge = max(baked.g*2. - 1., 0.), seam = max(1. - baked.g*2., 0.);
  vec3 base = vTint.rgb; float metal = vTint.a, rough = vFeel.x, coat = vFeel.y;

  // Wear: bare metal along the edges, dust in the seams, stencils that have been rubbed.
  float worn = clamp(vLookA.x*smoothstep(.34, .8, edge*(.3 + grime.a*.85 + grime.r*.3)), 0., 1.), dirt = vLookB.y*seam*(.45 + grime.g*.8), groove = 0.;
  if (vLookA.x > 0.) {
    vec3 marks = texture2D(uMarks, at).rgb*(1. - worn)*(.35 + .65*smoothstep(.22, .6, grime.a))*(1. - grime.r*.8); float ink = max(marks.r, marks.g); groove = baked.a;
    base = mix(mix(base, vec3(.5, .48, .45), marks.r*.8), uMarkTint, marks.g); metal *= 1. - ink; rough = mix(rough, .55, ink);
  }
  base = mix(base, vBare, worn)*(1. - groove*.85); metal = mix(metal, 1., worn); rough = mix(rough, .34, worn);
  base = mix(base*(1. - dirt*.6), vDust, dirt*.3);
  rough = clamp(rough + (grime.g - .5)*vLookA.y*.42 + grime.r*vLookA.z*.22 + dirt*.45 + groove*.3, .05, 1.);

  vec3 n0 = normalize(gl_FrontFacing ? vNormal : -vNormal), n = n0; float streak = 0.;
  if (vLookB.x > 0.) streak = texture2D(uGrime, vRest.xy*vec2(.0021, .115)).b + texture2D(uGrime, vRest.xy*vec2(.0052, .061)).b - 1.;
  n = normalize(n0 + vec3(bumps.xy*vLookB.z*.16 + bumps.zw*vLookA.w*.42 + vec2(0., streak*vLookB.x*.34), 0.) - vec3(dFdx(groove), dFdy(groove), 0.)*1.6);
  float nv = clamp(n.z, .02, 1.), ao = mix(baked.r, 1., uLampsOnly), dim = min(ao*ao*1.04, 1.), lee = mix(baked.b, 1., smoothstep(0., .3, uPop)*.6);

  // Two lamps, and everything else as a reflection of the room.
  vec3 f0 = mix(vec3(.04*vFeel.w), base, metal), paint = base*(1. - metal), col = vec3(0.);
  float key = max(dot(n, uKeyAt), 0.)*lee, back = max(dot(n, uBackAt), 0.);
  vec3 nn = n*n, sky = nn.x*(n.x > 0. ? uAround[0] : uAround[1]) + nn.y*(n.y > 0. ? uAround[2] : uAround[3]) + nn.z*(n.z > 0. ? uAround[4] : uAround[5]);
  vec2 ab = split(rough, nv); vec3 r = vec3(2.*n.z*n.xy, 2.*n.z*n.z - 1.);
  col += (paint + shine(f0, rough, n, uKeyAt))*uKey*key*mix(1., ao, .6) + (paint + shine(f0, rough, n, uBackAt))*uBack*back*mix(1., ao, .6);
  col += paint*sky*ao + room(r, rough)*(f0*ab.x + ab.y*min(1., vFeel.w*2.))*dim;
  if (coat > 0.) {
    vec3 c = normalize(n0 + vec3(bumps.xy*vLookB.z*.05, 0.)); float cv = clamp(c.z, .02, 1.), f = (.04 + .96*pow(1. - cv, 5.))*coat*(1. - worn);
    col = col*(1. - f) + room(vec3(2.*c.z*c.xy, 2.*c.z*c.z - 1.), clamp(vFeel.z + grime.g*vLookA.y*.1 + grime.r*vLookA.z*.1 + dirt*.3, .0, 1.))*f*dim;
  }
  col *= uLights*1.9;

  // Lamps. They come on one after another, each drawn from its near end, the eyes last of all.
  vec3 spill = texture2D(uSpill, at).rgb*(1. - uLampsOnly);
  float lit = uBoot >= 1.9 ? 1. : smoothstep(0., .05, uBoot*1.3 - vOrder - vPhase*.18), tip = uBoot >= 1.9 ? 0. : exp(-abs(uBoot*1.3 - vOrder - vPhase*.18)*16.);
  vec3 glow = vec3(0.), still = vec3(0.);
  if (vGlow.r + vGlow.g + vGlow.b > 0.) {
    float power = vBeat.w > .5 ? uEyes : lit + tip*2.2, core = n.z*n.z*n.z;
    if (vBeat.x < .5) {}
    else if (vBeat.x < 1.5) power *= 1. + vBeat.z*sin(uTime*vBeat.y);
    else if (vBeat.x < 2.5) power *= .16 + vBeat.z*(exp(-fract(uTime*vBeat.y - vPhase)*9.) + .5*exp(-fract(uTime*vBeat.y - vPhase + .5)*14.));
    else {
      // LED eyes: a band of light sweeps outwards, and now and then they blink.
      float beat = mod(uTime, 5.2), lid = beat < .28 ? sin(beat/.28*3.14159) : 0., wave = pow(.5 + .5*sin(abs(vRest.x)*.055 - uTime*2.6), 6.);
      power *= (.55 + wave*1.1)*(abs(vRest.y - 143.)/32. < 1. - lid ? 1. : .06); glow += vec3(wave*.5)*power;
    }
    // A lit tube is hottest along its middle.
    glow += vGlow.rgb*power*(.22 + .9*core) + dot(vGlow.rgb, vec3(.33))*vec3(.34, .3, .3)*power*core*core*(1. - uLampsOnly);
  }
  #ifdef PICTURE
    if (vGlow.a > .5) {
      // The artwork carries its own light: hold back its printed highlights, let its fire really burn.
      vec3 art = texture2D(uPicture, vAt).rgb, near = textureLod(uPicture, vAt, 5.).rgb; art *= art*.5; near *= near*.5;
      float fire = max(smoothstep(.05, .34, art.r - art.b*1.25), smoothstep(.12, .3, near.r - near.b)*smoothstep(.18, .4, art.r));
      still = art*(1. - fire)*(1. - uLampsOnly)*mix(1., ao, .5)*uLights; glow += art*fire*uFire*(lit + tip*1.5);
    }
  #endif
  col += glow*uPower + spill*uPower*min(uBoot, 1.)*(base*(1. - metal*.72) + .03) + still;

  // Light leaks out between the plates while they are unlocked, most of all down the middle.
  float leak = seam*seam*.27 + exp(-abs(vRest.x)*1.1)*1.5;
  #ifdef PICTURE
    leak = exp(-vPhase*7.)*2.4;
  #endif
  col += uEdge*leak*uSeam*2.6*(1. - uLampsOnly);
  col = col*charred + (uEdge*(hot*2. + pow(hot, 4.)*8.) + vec3(1., .82, .7)*pow(hot, 8.)*5.)*(.06 + .94*rimmed)*(1. - uLampsOnly);
  gl_FragColor = vec4(min(col, vec3(40.)), 1.);
}`;

const MEASURE_VERT = 'varying float vZ; void main(){ vZ = position.z; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }';
const MEASURE_FRAG = 'varying float vZ; void main(){ gl_FragColor = vec4(vZ, 1., 0., 1.); }';
/** From heights, and the engraved lines in them, to: r openness, g edges (above a half) and seams (below), b shadow of the key lamp, a engraving. */
const READ = `
uniform sampler2D uZ, uMarks; uniform vec2 uUnit; uniform vec3 uKeyAt; varying vec2 vUv;
float cutAt(vec2 uv){ return texture2D(uMarks, uv).b; }
vec2 at(vec2 o){ vec2 uv = vUv + o*uUnit; vec2 h = texture2D(uZ, uv).rg; h.r -= cutAt(uv)*1.6; return h; }
void main(){
  vec2 c = at(vec2(0.)); if (c.g < .5) { gl_FragColor = vec4(1., .5, 1., 0.); return; }
  float spin = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453), closed = 0., bend = 0.;
  for (int d = 0; d < 16; d++) {
    float a = (float(d) + spin)*.392699, top = 0.; vec2 dir = vec2(cos(a), sin(a));
    for (int i = 1; i <= 6; i++) {
      float r = float(i*i)*.95 + .7; vec2 q = at(dir*r); if (q.g < .5) continue;
      float up = q.r - c.r - .5 - r*.05; top = max(top, up/sqrt(up*up + r*r)*(1. - r/42.));
    }
    closed += top;
    for (int i = 1; i <= 2; i++) { vec2 q = at(dir*(float(i)*1.15)); if (q.g > .5) bend += clamp(c.r - q.r, -1.5, 1.5)/float(i); }
  }
  bend /= 24.;
  // Walk towards the lamp: anything standing in the way throws a shadow, softer the further off it is.
  vec3 way = uKeyAt/max(length(uKeyAt.xy), .001); float open = 1.;
  for (int i = 1; i <= 34; i++) {
    float r = (float(i) - .5*spin)*(.7 + float(i)*.055); vec2 q = texture2D(uZ, vUv + way.xy*r*uUnit).rg; if (q.g < .5) continue;
    open = min(open, .5 + .5*(c.r + .7 + way.z*r - q.r)/(.6 + r*.13));
  }
  open = clamp(open, 0., 1.); open = open*open*(3. - 2.*open);
  gl_FragColor = vec4(clamp(1. - closed/16.*1.45, 0., 1.), .5 + .5*clamp(bend*3.2, -1., 1.), open, cutAt(vUv));
}`;
const SOFTEN = `
uniform sampler2D uMap; uniform vec2 uStep; varying vec2 vUv;
void main(){ vec4 sum = vec4(0.); float total = 0.; for (int i = -14; i <= 14; i++) { float w = exp(-float(i*i)/72.); sum += texture2D(uMap, vUv + uStep*float(i))*w; total += w; } gl_FragColor = sum/total; }`;
const BLEND = 'uniform sampler2D uNear, uFar; varying vec2 vUv; void main(){ vec4 n = texture2D(uNear, vUv), f = texture2D(uFar, vUv); gl_FragColor = vec4(n.rgb*.22 + f.rgb*.5, n.a); }';

export interface Worn { forged: Forged; group: THREE.Group; /** The shaders for when it is closed. */ quick: THREE.Material[]; /** Switches to the shaders that can open the mask, or back to the quicker ones that cannot. */ setOpen(open: boolean): void; dispose(): void }

export function createFinisher(renderer: THREE.WebGLRenderer, film: Film, shared: Shared) {
  const float = renderer.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
  const heights = new THREE.WebGLRenderTarget(900, 1020, { type: float, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const baked = new THREE.WebGLRenderTarget(900, 1020, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const lit = film.buffer({ samples: 4, depthBuffer: true }), soft = Array.from({ length: 4 }, () => film.buffer()), spill = film.buffer();
  lit.setSize(300, 340); [...soft, spill].forEach(t => t.setSize(150, 170));
  const measure = new THREE.ShaderMaterial({ vertexShader: MEASURE_VERT, fragmentShader: MEASURE_FRAG, side: THREE.DoubleSide });
  const read = film.shader(READ, { uZ: { value: heights.texture }, uUnit: { value: new THREE.Vector2(1 / VIEW.w, 1 / VIEW.h) }, uMarks: shared.uMarks, uKeyAt: shared.uKeyAt });
  const soften = film.shader(SOFTEN, { uMap: { value: null }, uStep: { value: new THREE.Vector2() } });
  const blend = film.shader(BLEND, { uNear: { value: soft[1].texture }, uFar: { value: soft[3].texture } });
  const blur = (from: THREE.WebGLRenderTarget, via: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, reach: number) => {
    soften.uniforms.uMap.value = from.texture; soften.uniforms.uStep.value.set(reach / VIEW.w, 0); film.pass(soften, via);
    soften.uniforms.uMap.value = via.texture; soften.uniforms.uStep.value.set(0, reach / VIEW.h); film.pass(soften, to);
  };
  shared.uBaked.value = baked.texture; shared.uSpill.value = spill.texture;
  const SCALE = 2, ink = canvas2d(VIEW.w * SCALE, VIEW.h * SCALE), sheet = ink.canvas, marks = new THREE.CanvasTexture(sheet);
  marks.anisotropy = 2; shared.uMarks.value = marks;
  const stencil = (mask: Mask) => {
    ink.setTransform(1, 0, 0, 1, 0, 0); ink.globalCompositeOperation = 'source-over'; ink.fillStyle = '#000'; ink.fillRect(0, 0, sheet.width, sheet.height);
    ink.setTransform(SCALE, 0, 0, SCALE, -VIEW.x * SCALE, -VIEW.y * SCALE); ink.globalCompositeOperation = 'lighter'; ink.lineJoin = 'round';
    mask.marks?.(ink); marks.needsUpdate = true;
  };
  const scene = new THREE.Scene();
  /** The shaders of a mask: a quick pair for when it is closed, and a pair that can open it. */
  const dress = (own: Record<string, THREE.IUniform>, picture: boolean) => [false, true].map(open => {
    const defines = { SKINS: SKINS * 8, ...(open ? { OPEN: 1 } : {}), ...(picture ? { PICTURE: 1 } : {}) }, common = { vertexShader: VERT, uniforms: { ...shared, ...own }, side: THREE.DoubleSide };
    return [
      new THREE.ShaderMaterial({ ...common, defines: { ...defines, DEPTH: 1 }, fragmentShader: open ? `${CUT}\nvoid main(){ float a, b, c; cut(a, b, c); gl_FragColor = vec4(0.); }` : 'void main(){ gl_FragColor = vec4(0.); }', colorWrite: false }),
      new THREE.ShaderMaterial({ ...common, defines, fragmentShader: FRAG, depthWrite: false })
    ];
  });
  const kept: THREE.Material[] = [];

  return {
    heights: heights.texture, spill: spill.texture,
    /** The shaders a mask opens with, on no mask in particular: built from these, they are ready by the time a mask is. */
    shaders() { const [, open] = dress({ uParts: { value: null }, uSkins: { value: new Float32Array(SKINS * 32) }, uHub: { value: new THREE.Vector2() }, uPicture: { value: null } }, false); kept.push(...open); return [...open, measure]; },
    /** Turns a modelled mask into something the stage can draw. */
    make(mask: Mask): Worn {
      const forged = forge(mask), materials = dress({ uParts: { value: forged.parts }, uSkins: { value: forged.skins }, uHub: { value: forged.hub }, uPicture: { value: forged.picture } }, !!forged.picture);
      // Laid down once as depth alone, so that parts hidden by others are never shaded.
      const depth = new THREE.Mesh(forged.geometry, materials[1][0]), shaded = new THREE.Mesh(forged.geometry, materials[1][1]), group = new THREE.Group();
      depth.renderOrder = 1; shaded.renderOrder = 2; depth.frustumCulled = shaded.frustumCulled = false;
      group.add(depth, shaded); stencil(mask);
      return {
        forged, group, quick: materials[0],
        setOpen(open) { depth.material = materials[+open][0]; shaded.material = materials[+open][1]; },
        dispose() { materials.flat().forEach(m => m.dispose()); forged.dispose(); }
      };
    },
    /** Photographs the mask from the front, at rest: once for its shape, once in the dark with only its own lamps on. */
    study(worn: Worn, camera: THREE.Camera) {
      const [depth, shaded] = worn.group.children as THREE.Mesh[], plain = new THREE.Mesh(worn.forged.geometry, measure), keep = { head: shared.uHead.value.clone(), size: shared.uSize.value.clone(), heat: shared.uHeat.value, n: {} as Record<string, number> };
      const steady = { uApart: 0, uPop: 0, uSeam: 0, uPower: 1, uBoot: 2, uEyes: 1, uFire: 4.4, uLights: 0, uLampsOnly: 1 };
      Object.entries(steady).forEach(([k, v]) => { const u = shared[k as keyof typeof steady]; keep.n[k] = u.value; u.value = v; });
      shared.uHead.value.identity(); plain.frustumCulled = false;
      renderer.setClearColor(0x000000, 0);
      scene.add(plain); renderer.setRenderTarget(heights); renderer.clear(); renderer.render(scene, camera); scene.remove(plain);
      film.pass(read, baked);
      const home = worn.group.parent;
      worn.setOpen(false); scene.add(depth, shaded); shared.uSize.value.set(lit.width, lit.height);
      renderer.setRenderTarget(lit); renderer.clear(); renderer.render(scene, camera);
      worn.group.add(depth, shaded); worn.setOpen(true); home?.add(worn.group);
      Object.entries(keep.n).forEach(([k, v]) => { shared[k as keyof typeof steady].value = v; });
      shared.uHead.value.copy(keep.head); shared.uSize.value.copy(keep.size); shared.uHeat.value = keep.heat;
      blur(lit, soft[0], soft[1], 1.6); blur(soft[1], soft[2], soft[3], 7.5); film.pass(blend, spill);
    },
    dispose() { [heights, baked, lit, spill, ...soft].forEach(t => t.dispose()); measure.dispose(); marks.dispose(); kept.forEach(m => m.dispose()); }
  };
}
