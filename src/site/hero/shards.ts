/**
 * The pieces a mask comes apart into. Each cell of the opening is a small plate (or, for a burning
 * mask, a flake) that lifts off, tumbles in the light and is gone; closing plays it backwards, so
 * the mask builds itself on the face. Position comes from the same heat map that opens the mask.
 */
import * as THREE from 'three';
import { PIVOT, VIEW } from './kit';
import { TOWARDS } from './studio';
import { dice } from './surfaces';
import { NOISE, Shared } from './finish';

const PITCH = 8.5;
const VERT = `
attribute vec2 cell; attribute vec4 seed; uniform sampler2D uHeat, uHeights; uniform float uBurn, uTime; uniform mat4 uHead;
varying vec3 vNormal; varying float vGo, vEdge, vSeed;
${NOISE}
mat3 around(vec3 a, float t){ float s = sin(t), c = cos(t), k = 1. - c; return mat3(k*a.x*a.x + c, k*a.x*a.y + s*a.z, k*a.x*a.z - s*a.y, k*a.x*a.y - s*a.z, k*a.y*a.y + c, k*a.y*a.z + s*a.x, k*a.x*a.z + s*a.y, k*a.y*a.z - s*a.x, k*a.z*a.z + c); }
void main(){
  vec2 at = cell/vec2(600., 680.), up = vec2(at.x, 1. - at.y);
  vec2 heat = texture2D(uHeat, at).rg*2.;
  float thr = uBurn > .5 ? .16 + .62*(dNoise(cell*.028 + 3.)*.6 + dNoise(cell*.085)*.28 + dNoise(cell*.27)*.12) : .22 + .5*mix(dNoise(cell*.035 + 7.), dHash(floor(cell/8.5*7.)), .4);
  float z = texture2D(uHeights, up).r, on = step(.5, texture2D(uHeights, up).g)*step(thr, heat.r);
  float go = clamp((heat.g - thr)/.62, 0., 1.);
  // Up and away from the middle of the face, with a drift of its own.
  vec3 rest = vec3(cell.x + ${(VIEW.x - PIVOT.x).toFixed(1)}, ${(PIVOT.y - VIEW.y).toFixed(1)} - cell.y, z);
  vec2 out2 = normalize(rest.xy - vec2(0., 110.) + (seed.xy - .5)*90.);
  float far = go*go*(26. + 70.*seed.z);
  vec3 fly = vec3(out2*far, go*30.) + vec3(sin(uTime*1.3 + seed.w*40.)*4., mix(26., 74., uBurn)*go*go*(.4 + seed.x), 0.)*go;
  float size = mix(1., .72 + seed.w*.5, uBurn)*(1. - smoothstep(.45, 1., go))*on*(1. - step(.999, go));
  if (uBurn > .5) size *= .55;
  mat3 spin = around(normalize(seed.xyz - .5 + vec3(.01)), go*(2.5 + seed.w*5.));
  vNormal = mat3(uHead)*spin*normal; vGo = go; vSeed = seed.w; vEdge = length(position.xy)/4.9;
  gl_Position = projectionMatrix*viewMatrix*vec4((uHead*vec4(rest, 1.)).xyz + fly + mat3(uHead)*spin*(position*size), 1.);
}`;
const FRAG = `
uniform vec3 uEdge, uKey, uBack, uKeyAt, uBackAt; uniform float uBurn, uLights;
varying vec3 vNormal; varying float vGo, vEdge, vSeed;
void main(){
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal), h = normalize(uKeyAt + vec3(0., 0., 1.));
  // Dark lacquer that flashes as it turns; its cut edge is hot at first and cools on the way.
  float key = max(dot(n, uKeyAt), 0.), shine = pow(max(dot(n, h), 0.), 36.);
  vec3 col = (uKey*(.012 + .03*key + shine*1.5) + uBack*(.02*max(dot(n, uBackAt), 0.) + .12*pow(1. - abs(n.z), 3.)))*uLights;
  float cool = 1. - smoothstep(.0, .75, vGo), rim = pow(clamp(vEdge, 0., 1.), 11.);
  col += uEdge*cool*(rim*2.6 + .02) + vec3(1., .8, .65)*rim*pow(cool, 5.)*.7;
  if (uBurn > .5) col = mix(vec3(.004), uEdge*(2.4 + 3.*vSeed), pow(cool, 1.6)*(.3 + .7*rim)) + col*.2;
  gl_FragColor = vec4(col, 1.);
}`;

export function createShards(shared: Shared, heights: THREE.Texture) {
  const plate = new THREE.CylinderGeometry(4.75, 4.9, 1.3, 6), geometry = new THREE.InstancedBufferGeometry(), roll = dice(59), cells: number[] = [], seeds: number[] = [];
  plate.rotateX(Math.PI / 2); plate.rotateZ(Math.PI / 6);
  // The same lattice as the opening, over the part of the picture a mask can cover.
  for (let j = 0; j < 98; j++) for (let i = 0; i < 71; i++) {
    const x = (i + (j % 2) / 2) * PITCH, y = j * PITCH * .8660254;
    if (x < 90 || x > 550 || y > 470) continue;
    cells.push(x, y); seeds.push(roll(), roll(), roll(), roll());
  }
  geometry.index = plate.index;
  geometry.setAttribute('position', plate.getAttribute('position')); geometry.setAttribute('normal', plate.getAttribute('normal'));
  geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(cells), 2));
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  geometry.instanceCount = cells.length / 2;
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    uniforms: { uHeat: shared.uHeat, uHeights: { value: heights }, uBurn: shared.uBurn, uTime: shared.uTime, uEdge: shared.uEdge, uHead: { value: new THREE.Matrix4() }, uKey: { value: new THREE.Color() }, uBack: { value: new THREE.Color() }, uKeyAt: { value: TOWARDS.key }, uBackAt: { value: TOWARDS.back }, uLights: { value: 1 } }
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  return { mesh, uniforms: material.uniforms, dispose() { plate.dispose(); geometry.dispose(); material.dispose(); } };
}
