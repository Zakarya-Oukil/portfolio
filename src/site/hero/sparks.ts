/** Sparks: thrown from the seam when the two halves of a mask slam shut, or from the ears when they swallow it. */
import * as THREE from 'three';
import { dice } from './surfaces';
import type { Shared } from './finish';

const VERT = `
attribute vec4 seed, seed2; uniform float uAge, uFrom; uniform mat4 uHead;
varying float vHeat, vAcross;
void main(){
  float life = .35 + seed.w*.95, t = uAge - seed2.w*.07, k = t/life, side = seed.x < .5 ? -1. : 1.;
  // From the centre line, a fan out to both sides; from the ears, a shower outwards and down.
  vec3 from = uFrom < .5 ? vec3(0., mix(-26., 222., seed.y), 112.) : vec3(side*104., 84. + (seed.y - .5)*34., 40.);
  float a = uFrom < .5 ? (seed.z - .5)*2.3 : (seed.z - .5)*2.8, pace = mix(150., 620., seed2.x*seed2.x);
  vec3 v = vec3(side*cos(a), sin(a) + .12, .4)*pace, now = from + v*t*(1. - .34*min(k, 1.)) + vec3(0., -300.*t*t, 0.), way = v*(1. - .68*min(k, 1.)) + vec3(0., -600.*t, 0.);
  vec2 dir = normalize(way.xy), off = vec2(-dir.y, dir.x);
  float alive = step(0., t)*step(k, 1.), tall = (5. + length(way.xy)*.03)*(1. - k*.6);
  vec3 p = (uHead*vec4(from, 1.)).xyz - from + now; p.xy += (dir*position.y*tall + off*position.x*(.7 + seed2.y*.9))*alive;
  vHeat = alive*(1. - k)*(1. - k); vAcross = position.x*2.;
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); if (alive < .5) gl_Position = vec4(2., 2., 2., 1.);
}`;
const FRAG = `
uniform vec3 uEdge; varying float vHeat, vAcross;
void main(){ float core = 1. - abs(vAcross); gl_FragColor = vec4((mix(uEdge, vec3(1., .86, .72), vHeat*.8)*(1.5 + 9.*vHeat))*vHeat*core, 1.); }`;

export function createSparks(shared: Shared, count = 170) {
  const plane = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry(), roll = dice(83);
  geometry.index = plane.index; geometry.setAttribute('position', plane.getAttribute('position'));
  for (const name of ['seed', 'seed2']) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, roll), 4));
  geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uHead: shared.uHead, uEdge: shared.uEdge, uAge: { value: 9 }, uFrom: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.visible = false;
  return {
    mesh,
    burst(from: 'seam' | 'ears') { material.uniforms.uAge.value = 0; material.uniforms.uFrom.value = from === 'seam' ? 0 : 1; mesh.visible = true; },
    step(dt: number) { if (!mesh.visible) return; material.uniforms.uAge.value += dt; if (material.uniforms.uAge.value > 1.5) mesh.visible = false; },
    dispose() { plane.dispose(); geometry.dispose(); material.dispose(); }
  };
}
