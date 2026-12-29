/**
 * Turns modelled parts into an object that has been worn. When a mask is put on it is photographed
 * once from the front, and that picture tells every material where its edges, seams and lamps are:
 * paint rubs off edges, dirt and shadow gather in seams, and its lights fall on what is near them.
 * The same shader code also breaks the mask open where the pointer has been.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Look, Mask, PIVOT, VIEW } from './kit';
import type { Film } from './film';
import type { Surfaces } from './surfaces';

const REST = new THREE.Vector4(VIEW.x - PIVOT.x, PIVOT.y - VIEW.y - VIEW.h, VIEW.w, VIEW.h);

/** Shared by all parts of the mask and by the portrait. */
export function createShared(surfaces: Surfaces) {
  return {
    uHeat: { value: null as THREE.Texture | null }, uSize: { value: new THREE.Vector2(1, 1) }, uEdge: { value: new THREE.Color() }, uIntro: { value: 0 }, uBurn: { value: 0 }, uTime: { value: 0 },
    uBaked: { value: null as THREE.Texture | null }, uSpill: { value: null as THREE.Texture | null }, uMarks: { value: null as THREE.Texture | null }, uMarkTint: { value: new THREE.Color() }, uGrime: { value: surfaces.grime }, uBumps: { value: surfaces.bumps },
    uRestBox: { value: REST }, uToRest: { value: new THREE.Matrix4() }, uPower: { value: 1 }, uFire: { value: 1 }, uLampsOnly: { value: 0 }
  };
}
export type Shared = ReturnType<typeof createShared>;

export const NOISE = `
float dHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float dNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(dHash(i), dHash(i+vec2(1,0)), f.x), mix(dHash(i+vec2(0,1)), dHash(i+1.), f.x), f.y); }`;

const HEAD = `
uniform sampler2D uHeat, uBaked, uSpill, uGrime, uBumps, uMarks; uniform vec2 uSize; uniform vec3 uEdge, uBare, uDust, uMarkTint; uniform vec4 uRestBox, uLookA, uLookB, uLookC;
uniform float uIntro, uBurn, uPower, uFire, uLampsOnly, uTime; varying vec3 vRest;
${NOISE}`;
const OPEN = `
  vec2 screen = vec2(gl_FragCoord.x/uSize.x, 1. - gl_FragCoord.y/uSize.y), src = screen*vec2(600., 680.);
  float heat = texture2D(uHeat, screen).r*2., gone = -1., hot = 0., rimmed = 1.;
  if (heat < .02) {
  } else if (uBurn > .5) {
    // Burns away like paper: a ragged front, a charred lip and a glowing line.
    float thr = .16 + .62*(dNoise(src*.028 + 3.)*.6 + dNoise(src*.085)*.28 + dNoise(src*.27)*.12);
    gone = heat - thr;
    if (gone > 0.) discard;
    hot = exp(gone*26.);
  } else {
    vec2 p = src/8.5, r = vec2(1., 1.732), h = r*.5, a = mod(p, r)-h, b = mod(p-h, r)-h, g = dot(a,a) < dot(b,b) ? a : b, q = abs(g);
    float edgeDist = max(q.x, q.x*.5+q.y*.866)*2.;
    float thr = .22 + .5*mix(dNoise(src*.035 + 7.), dHash(floor((p-g)*7.)), .4);
    gone = heat - thr;
    float near = smoothstep(-.2, 0., gone);
    if (gone > 0. || (near > .001 && edgeDist > 1. - near*.96)) discard;
    // Each cell shrinks as it goes, and only its cut edge is hot.
    hot = exp(-abs(gone)*11.); rimmed = pow(clamp(edgeDist/max(1. - near*.96, .04), 0., 1.), 5.);
  }
  if (uIntro < 1. && (1. - uIntro) > dHash(floor(src/5.))) discard;
  float char = 1. - .85*uBurn*smoothstep(-.2, -.02, gone);`;
const GLOWING = `
  gl_FragColor.rgb = gl_FragColor.rgb*char + (uEdge*(hot*2. + pow(hot, 4.)*8.) + vec3(1., .82, .7)*pow(hot, 8.)*5.)*(.06 + .94*rimmed)*(1. - uLampsOnly);`;

const SURFACE = `
  vec2 bakedAt = (vRest.xy - uRestBox.xy)/uRestBox.zw;
  vec4 baked = texture2D(uBaked, bakedAt);
  vec2 detailAt = vRest.xy*.0068 + uLookC.xy;
  vec4 grime = texture2D(uGrime, detailAt), bumps = texture2D(uBumps, detailAt)*2. - 1.;
  float worn = clamp(uLookA.x*smoothstep(.34, .8, baked.g*(.3 + grime.a*.85 + grime.r*.3)), 0., 1.);
  float dirt = uLookB.y*baked.b*(.45 + grime.g*.8);
  float groove = baked.a*step(.001, uLookA.x);
  if (uLookA.x > 0.) {
    // Stencilled by hand, rubbed since: thin where the surface is blotchy, gone where it is worn.
    vec3 marks = texture2D(uMarks, bakedAt).rgb*(1. - worn)*(.35 + .65*smoothstep(.22, .6, grime.a))*(1. - grime.r*.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .48, .45), marks.r*.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, uMarkTint, marks.g);
    metalnessFactor *= 1. - max(marks.r, marks.g);
    roughnessFactor = mix(roughnessFactor, .55, max(marks.r, marks.g));
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, uBare, worn);
  diffuseColor.rgb *= 1. - groove*.85;
  metalnessFactor = mix(metalnessFactor, 1., worn);
  roughnessFactor = mix(roughnessFactor, .34, worn);
  diffuseColor.rgb = mix(diffuseColor.rgb*(1. - dirt*.6), uDust, dirt*.3);
  roughnessFactor = clamp(roughnessFactor + (grime.g - .5)*uLookA.y*.42 + grime.r*uLookA.z*.22 + dirt*.45 + groove*.3, .03, 1.);`;
const NORMALS = `
  float streak = 0.;
  if (uLookB.x > 0.) streak = texture2D(uGrime, vRest.xy*vec2(.0021, .115) + uLookC.zw).b + texture2D(uGrime, vRest.xy*vec2(.0052, .061) + uLookC.wz).b - 1.;
  normal = normalize(normal + vec3(bumps.xy*uLookB.z*.16 + bumps.zw*uLookA.w*.42 + vec2(0., streak*uLookB.x*.34), 0.) - vec3(dFdx(groove), dFdy(groove), 0.)*1.6);`;
const COAT = `
  #ifdef USE_CLEARCOAT
    clearcoatNormal = normalize(clearcoatNormal + vec3(bumps.xy*uLookB.z*.05, 0.));
  #endif`;
const COAT_ROUGH = `
  #ifdef USE_CLEARCOAT
    material.clearcoatRoughness = clamp(material.clearcoatRoughness + grime.g*uLookA.y*.1 + grime.r*uLookA.z*.1 + dirt*.3, .02, 1.);
    material.clearcoat *= 1. - worn;
  #endif`;
const SHADE = `
  float ao = mix(baked.r, 1., uLampsOnly), dim = clamp(pow(ao, 1.7)*1.04, 0., 1.);
  reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= dim;
  reflectedLight.directDiffuse *= mix(1., ao, .6); reflectedLight.directSpecular *= mix(1., ao, .55);
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= dim; clearcoatSpecularDirect *= mix(1., ao, .55);
  #endif
  // A picture used as skin carries its own light: hold back its printed highlights, let its fire really burn.
  vec3 still = vec3(0.);
  if (uLookB.w > .5) {
    float fire = smoothstep(.05, .34, totalEmissiveRadiance.r - totalEmissiveRadiance.b*1.25);
    #ifdef USE_EMISSIVEMAP
      // White heat has no colour of its own, but it always sits in the middle of orange.
      vec3 around = texture2D(emissiveMap, vEmissiveMapUv, 5.).rgb;
      fire = max(fire, smoothstep(.12, .3, around.r - around.b)*smoothstep(.18, .4, totalEmissiveRadiance.r));
    #endif
    still = totalEmissiveRadiance*(1. - fire)*(1. - uLampsOnly)*mix(1., ao, .5);
    totalEmissiveRadiance = totalEmissiveRadiance*fire*uFire;
  }
  // A lit tube is hottest along its middle.
  float core = pow(clamp(normal.z, 0., 1.), 3.);
  if (uLookB.w < .5) totalEmissiveRadiance = totalEmissiveRadiance*(.22 + .9*core) + dot(totalEmissiveRadiance, vec3(.33))*vec3(.34, .3, .3)*core*core*(1. - uLampsOnly);
  vec3 spill = texture2D(uSpill, bakedAt).rgb*(1. - uLampsOnly);
  totalEmissiveRadiance = (totalEmissiveRadiance + spill*(diffuseColor.rgb*(1. - metalnessFactor*.72) + .03))*uPower + still;`;

/** Soft shadows on a budget: five looks at the shadow map, turned differently at every pixel; the film's grain hides the rest. */
const SOFT_SHADOW = THREE.ShaderChunk.shadowmap_pars_fragment.replace('shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );', `
  float spin = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453)*6.2832; shadow = texture2DCompare(shadowMap, shadowCoord.xy, shadowCoord.z)*.2;
  for (int i = 0; i < 4; i++) { float a = spin + float(i)*1.5708; shadow += texture2DCompare(shadowMap, shadowCoord.xy + vec2(cos(a), sin(a))*shadowRadius*(.6 + .4*fract(float(i)*.5))/shadowMapSize, shadowCoord.z)*.2; }`);

let shift = 0;
function finish(material: THREE.Material, shared: Shared) {
  const look = (material.userData.look || {}) as Look, n = ++shift * .618034;
  const own = {
    uLookA: { value: new THREE.Vector4(look.wear ?? 0, look.smudge ?? 0, look.scratch ?? 0, look.weave ?? 0) },
    uLookB: { value: new THREE.Vector4(look.brush ?? 0, look.dirt ?? 0, look.peel ?? 0, look.picture ? 1 : 0) },
    uLookC: { value: new THREE.Vector4(n % 1, n * 1.7 % 1, n * 2.3 % 1, n * 3.1 % 1) },
    uBare: { value: new THREE.Color(look.bare ?? 0x8b9099) }, uDust: { value: new THREE.Color(look.dust ?? 0x14110f) }
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared, own);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uToRest; varying vec3 vRest;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 restAt = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
    restAt = instanceMatrix*restAt;
  #endif
  vRest = (uToRest*modelMatrix*restAt).xyz;`);
    let code = shader.fragmentShader.replace('void main() {', `${HEAD}\nvoid main() {${OPEN}`).replace('#include <dithering_fragment>', `#include <dithering_fragment>${GLOWING}`);
    if (code.includes('#include <lights_physical_fragment>')) code = code
      .replace('#include <shadowmap_pars_fragment>', SOFT_SHADOW)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>${SURFACE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${NORMALS}`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>${COAT}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${COAT_ROUGH}`)
      .replace('#include <aomap_fragment>', SHADE);
    else code = code.replace('#include <opaque_fragment>', 'outgoingLight *= uPower;\n#include <opaque_fragment>');
    shader.fragmentShader = code;
  };
  material.needsUpdate = true;
}

/** Joins parts that share a material and never move on their own: a mask becomes a handful of draws, not a hundred. */
function weld(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert(), sets = new Map<THREE.Material, THREE.Mesh[]>();
  group.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || mesh.userData.live || Array.isArray(mesh.material)) return;
    sets.set(mesh.material, [...(sets.get(mesh.material) || []), mesh]);
  });
  sets.forEach((meshes, material) => {
    const parts = meshes.map(mesh => {
      const part = new THREE.BufferGeometry(), from = mesh.geometry;
      for (const name of ['position', 'normal', 'uv']) part.setAttribute(name, (from.getAttribute(name) as THREE.BufferAttribute).clone());
      part.setIndex(from.index ? from.index.clone() : Array.from({ length: from.getAttribute('position').count }, (_, i) => i));
      return part.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
    });
    const whole = new THREE.Mesh(mergeGeometries(parts), material);
    parts.forEach(p => p.dispose());
    meshes.forEach(m => { m.removeFromParent(); m.geometry.dispose(); });
    const lamp = !(material as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial;
    whole.castShadow = !lamp; whole.receiveShadow = !lamp;
    // Laid down once as depth alone, so that parts hidden by others are never shaded.
    const twin = new THREE.Mesh(whole.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, side: material.side, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
    twin.renderOrder = -1; material.depthWrite = false;
    group.add(twin, whole);
  });
}

const MEASURE_VERT = `
varying float vZ;
void main(){
  vec4 p = vec4(position, 1.);
  #ifdef USE_INSTANCING
    p = instanceMatrix*p;
  #endif
  p = modelMatrix*p; vZ = p.z; gl_Position = projectionMatrix*viewMatrix*p;
}`;
const MEASURE_FRAG = 'varying float vZ; void main(){ gl_FragColor = vec4(vZ, 1., 0., 1.); }';
/** From heights, and the engraved lines in them, to: r openness, g raised edges, b seams, a engraving. */
const READ = `
uniform sampler2D uZ, uMarks; uniform vec2 uUnit; varying vec2 vUv;
float cut(vec2 uv){ return texture2D(uMarks, uv).b; }
vec2 at(vec2 o){ vec2 uv = vUv + o*uUnit; vec2 h = texture2D(uZ, uv).rg; h.r -= cut(uv)*1.6; return h; }
void main(){
  vec2 c = at(vec2(0.)); if (c.g < .5) { gl_FragColor = vec4(1., 0., 0., 0.); return; }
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
  gl_FragColor = vec4(clamp(1. - closed/16.*1.45, 0., 1.), clamp(bend*3.4, 0., 1.), clamp(-bend*3., 0., 1.), cut(vUv));
}`;
const SOFTEN = `
uniform sampler2D uMap; uniform vec2 uStep; varying vec2 vUv;
void main(){ vec4 sum = vec4(0.); float total = 0.; for (int i = -14; i <= 14; i++) { float w = exp(-float(i*i)/72.); sum += texture2D(uMap, vUv + uStep*float(i))*w; total += w; } gl_FragColor = sum/total; }`;
const BLEND = 'uniform sampler2D uNear, uFar; varying vec2 vUv; void main(){ vec4 n = texture2D(uNear, vUv), f = texture2D(uFar, vUv); gl_FragColor = vec4(n.rgb*.22 + f.rgb*.5, n.a); }';

export function createFinisher(renderer: THREE.WebGLRenderer, film: Film, shared: Shared) {
  const float = renderer.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
  const heights = new THREE.WebGLRenderTarget(900, 1020, { type: float, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const baked = new THREE.WebGLRenderTarget(900, 1020, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const lit = film.buffer({ samples: 4, depthBuffer: true }), soft = Array.from({ length: 4 }, () => film.buffer()), spill = film.buffer();
  lit.setSize(300, 340); [...soft, spill].forEach(t => t.setSize(150, 170));
  const measure = new THREE.ShaderMaterial({ vertexShader: MEASURE_VERT, fragmentShader: MEASURE_FRAG, side: THREE.DoubleSide });
  const read = film.shader(READ, { uZ: { value: heights.texture }, uUnit: { value: new THREE.Vector2(1 / VIEW.w, 1 / VIEW.h) }, uMarks: shared.uMarks });
  const soften = film.shader(SOFTEN, { uMap: { value: null }, uStep: { value: new THREE.Vector2() } });
  const blend = film.shader(BLEND, { uNear: { value: soft[1].texture }, uFar: { value: soft[3].texture } });
  const blur = (from: THREE.WebGLRenderTarget, via: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, reach: number) => {
    soften.uniforms.uMap.value = from.texture; soften.uniforms.uStep.value.set(reach / VIEW.w, 0); film.pass(soften, via);
    soften.uniforms.uMap.value = via.texture; soften.uniforms.uStep.value.set(0, reach / VIEW.h); film.pass(soften, to);
  };
  shared.uBaked.value = baked.texture; shared.uSpill.value = spill.texture;
  const sheet = document.createElement('canvas'), ink = sheet.getContext('2d')!, marks = new THREE.CanvasTexture(sheet), SCALE = 2;
  sheet.width = VIEW.w * SCALE; sheet.height = VIEW.h * SCALE; marks.anisotropy = 2; shared.uMarks.value = marks;
  const stencil = (mask: Mask) => {
    ink.setTransform(1, 0, 0, 1, 0, 0); ink.globalCompositeOperation = 'source-over'; ink.fillStyle = '#000'; ink.fillRect(0, 0, sheet.width, sheet.height);
    ink.setTransform(SCALE, 0, 0, SCALE, -VIEW.x * SCALE, -VIEW.y * SCALE); ink.globalCompositeOperation = 'lighter'; ink.lineJoin = 'round';
    mask.marks?.(ink); marks.needsUpdate = true;
  };

  return {
    heights: heights.texture,
    /** Gives every part of the mask its surface. Call once, before the mask joins the scene. */
    prepare(mask: Mask) {
      stencil(mask);
      weld(mask.group);
      const seen = new Set<THREE.Material>();
      mask.group.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !seen.has(m)) { seen.add(m); finish(m, shared); } });
    },
    /** Photographs the mask from the front, at rest: once for its shape, once in the dark with only its own lamps on. */
    study(scene: THREE.Scene, head: THREE.Object3D, camera: THREE.Camera) {
      const pose = { at: head.position.clone(), turn: head.rotation.clone() }, lamps: [THREE.Light, number][] = [], room = scene.environmentIntensity, intro = shared.uIntro.value, power = shared.uPower.value, heat = shared.uHeat.value;
      head.position.set(0, 0, 0); head.rotation.set(0, 0, 0); head.updateMatrixWorld(true);
      shared.uToRest.value.identity(); shared.uIntro.value = 1; shared.uPower.value = 1; shared.uHeat.value = null;
      renderer.setClearColor(0x000000, 0);
      scene.overrideMaterial = measure;
      renderer.setRenderTarget(heights); renderer.clear(); renderer.render(scene, camera);
      scene.overrideMaterial = null;
      film.pass(read, baked);
      scene.traverse(o => { const l = o as THREE.Light; if (l.isLight) { lamps.push([l, l.intensity]); l.intensity = 0; } });
      scene.environmentIntensity = 0; shared.uLampsOnly.value = 1;
      const size = shared.uSize.value.clone(); shared.uSize.value.set(lit.width, lit.height);
      renderer.setRenderTarget(lit); renderer.clear(); renderer.render(scene, camera);
      shared.uSize.value.copy(size); shared.uLampsOnly.value = 0; scene.environmentIntensity = room; lamps.forEach(([l, i]) => { l.intensity = i; });
      blur(lit, soft[0], soft[1], 1.6); blur(soft[1], soft[2], soft[3], 7.5); film.pass(blend, spill);
      head.position.copy(pose.at); head.rotation.copy(pose.turn); shared.uIntro.value = intro; shared.uPower.value = power; shared.uHeat.value = heat;
    },
    dispose() { [heights, baked, lit, spill, ...soft].forEach(t => t.dispose()); measure.dispose(); marks.dispose(); }
  };
}
