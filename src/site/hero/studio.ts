/**
 * The film set around the mask. `room` is what polished parts reflect: a paned softbox, tube lights
 * and a dim, cluttered warehouse, all brighter than white where they should be. `lamps` are the same
 * lights again as real ones, so that parts shade and shadow each other.
 */
import * as THREE from 'three';
import { dice } from './surfaces';

export interface SetColors { key: number; rim: number; cool: number; haze: number }

/** Directions towards each light: x right, y up, z towards the viewer. Shared with the portrait. */
export const TOWARDS = {
  key: new THREE.Vector3(-.52, .62, .72).normalize(),
  back: new THREE.Vector3(.2, .84, -.5).normalize(),
  kick: new THREE.Vector3(.93, .12, .05).normalize()
};

export function buildRoom(renderer: THREE.WebGLRenderer, colors: SetColors): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene(), made: { dispose(): void }[] = [], roll = dice(77);
  const tint = (hex: number, power: number) => new THREE.Color(hex).multiplyScalar(power);
  const panel = (at: [number, number, number], w: number, h: number, color: THREE.Color, turn = 0) => {
    const geometry = new THREE.PlaneGeometry(w, h), material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at); mesh.lookAt(0, 0, 0); mesh.rotateZ(turn);
    made.push(geometry, material); scene.add(mesh);
    return mesh;
  };
  // Walls: darker towards the floor, a breath of haze colour at the horizon.
  const shell = new THREE.SphereGeometry(14, 32, 20), walls = new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uHaze: { value: tint(colors.haze, .03) }, uTop: { value: tint(colors.key, .03) } },
    vertexShader: 'varying vec3 vAt; void main(){ vAt = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 uHaze, uTop; varying vec3 vAt; void main(){ float h = exp(-abs(vAt.y)*5.); gl_FragColor = vec4(uHaze*h*(1. + .6*sin(vAt.x*9.)*sin(vAt.z*7.)) + uTop*smoothstep(0., 1., vAt.y) + .002, 1.); }'
  });
  made.push(shell, walls); scene.add(new THREE.Mesh(shell, walls));

  // Key: a big window of six panes, up and to the left of the camera.
  const key = new THREE.Group();
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const geometry = new THREE.PlaneGeometry(1.02, 1.32), material = new THREE.MeshBasicMaterial({ color: tint(colors.key, j ? 9.5 : 6.5), side: THREE.DoubleSide }), pane = new THREE.Mesh(geometry, material);
    pane.position.set((i - 1) * 1.12, (j - .5) * 1.42, 0); key.add(pane); made.push(geometry, material);
  }
  key.position.copy(TOWARDS.key).multiplyScalar(6.4); key.lookAt(0, 0, 0); scene.add(key);
  panel([5.4, 1.2, 3.1], .28, 4.6, tint(colors.cool, 7), .12);                 // a cool tube on the right
  panel([-5.6, -.4, .6], .34, 4.2, tint(colors.rim, 2.6), -.1);                 // the sign's colour from the left
  panel([.8, 5.6, -2.6], 6.4, 1.5, tint(colors.rim, 7));                      // the lamp overhead and behind
  panel([0, -4.6, 3.4], 6, 1.5, tint(colors.haze, .16));                       // glow off a wet floor
  panel([2.2, .2, 6], 4.4, 3, tint(colors.key, .3));                           // a big dim card beside the camera: gives metal something to be grey with
  panel([-1.4, -1.2, 6.4], .5, 2.6, tint(colors.key, 1.6), .25);
  // Far off: small windows and signs. Tiny, but they are what makes a reflection look like a place.
  for (let i = 0; i < 46; i++) {
    const a = roll() * Math.PI * 2, y = -.7 + roll() * 2.6, far = 9 + roll() * 3, warm = roll();
    panel([Math.cos(a) * far, y * 1.6, Math.sin(a) * far], .08 + roll() * .3, .06 + roll() * .5, tint(warm < .3 ? colors.rim : warm < .55 ? colors.cool : colors.key, 1 + roll() * 5));
  }
  const cube = new THREE.WebGLCubeRenderTarget(navigator.maxTouchPoints ? 256 : 512, { type: THREE.HalfFloatType }), eye = new THREE.CubeCamera(.1, 40, cube);
  eye.update(renderer, scene);
  const pmrem = new THREE.PMREMGenerator(renderer), room = pmrem.fromCubemap(cube.texture);
  pmrem.dispose(); cube.dispose(); made.forEach(m => m.dispose());
  return room;
}

export function buildLamps() {
  const key = new THREE.DirectionalLight(0xffffff, 2), back = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.copy(TOWARDS.key).multiplyScalar(500); back.position.copy(TOWARDS.back).multiplyScalar(500);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -260, right: 260, top: 380, bottom: -120, near: 100, far: 900 });
  key.shadow.bias = -.0012; key.shadow.normalBias = 1.1; key.shadow.radius = 2.6;
  return { key, back };
}
