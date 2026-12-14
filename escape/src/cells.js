// The cells, built from bevelled primitives so they share the metal and glass of the hero models.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function builders(M) {
  const add = (p, geo, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = !m.transparent;
    p.add(o);
    return o;
  };
  const box = (p, w, h, d, m, x, y, z, r = .04) => add(p, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z);
  const cyl = (p, r, h, m, x, y, z, seg = 48) => add(p, new THREE.CylinderGeometry(r, r, h, seg), m, x, y, z);
  const ring = (p, r, t, m, x, y, z, flat = true) => { const o = add(p, new THREE.TorusGeometry(r, t, 16, 96), m, x, y, z); if (flat) o.rotation.x = Math.PI / 2; return o; };
  const tube = (p, pts, r, m) => add(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, r, 12), m);

  // a round pad every cell stands on: the same language as the title plinth
  function pad(p, r = 1.7) {
    cyl(p, r, .14, M.graphite, 0, .07, 0);
    cyl(p, r - .12, .06, M.brushed_alu, 0, .17, 0);
    ring(p, r - .42, .022, M.led_cyan, 0, .205, 0);
    ring(p, r - .02, .03, M.amber, 0, .13, 0);
  }

  function loose() {
    const g = new THREE.Group(), folders = [];
    pad(g, 1.5);
    for (let i = 0; i < 8; i++) {
      const f = new THREE.Group(), m = i % 2 ? M.amber : M.cobalt;
      box(f, .52, .4, .07, m, 0, 0, 0);
      box(f, .22, .1, .06, m, -.13, .23, 0, .02);
      box(f, .42, .3, .03, M.ceramic, .02, .03, .05, .01);
      for (let j = 0; j < 3; j++) box(f, .3, .022, .01, M.graphite, -.02, .11 - j * .075, .07, .004);
      const a = i / 8 * Math.PI * 2;
      f.userData.home = V(Math.cos(a) * 1.85, 2.1 + Math.sin(a * 2) * .55, Math.sin(a) * 1.15);
      f.position.copy(f.userData.home);
      g.add(f);
      folders.push(f);
    }
    return { group: g, folders };
  }

  // rope posts: a marked line with the whole front open
  function chroot() {
    const g = new THREE.Group();
    const posts = [[-1.55, 1], [-1.55, -1.1], [1.55, -1.1], [1.55, 1]];
    cyl(g, 1.9, .06, M.graphite, 0, .03, 0);
    posts.forEach(([x, z]) => {
      cyl(g, .24, .07, M.brushed_alu, x, .09, z);
      cyl(g, .065, 1.35, M.brushed_alu, x, .75, z, 20);
      add(g, new THREE.SphereGeometry(.13, 32, 24), M.amber, x, 1.48, z);
      ring(g, .085, .02, M.amber, x, 1.28, z);
    });
    for (let i = 0; i < 3; i++) {  // left, back, right: never the front
      const [a, b] = [posts[i], posts[i + 1]];
      const at = (t, sag) => V(a[0] + (b[0] - a[0]) * t, 1.28 - sag, a[1] + (b[1] - a[1]) * t);
      tube(g, [at(0, 0), at(.25, .2), at(.5, .28), at(.75, .2), at(1, 0)], .05, M.rope);
    }
    return { group: g };
  }

  function sandbox() {
    const g = new THREE.Group();
    pad(g, 1.75);
    cyl(g, 1.2, .05, M.sand, -.2, .22, 0);
    ring(g, 1.3, .09, M.brushed_alu, -.2, .27, 0);
    // the filter gate every request has to pass
    const lamp = M.glow.clone();
    for (const z of [-.6, .6]) { box(g, .2, 2.7, .2, M.graphite, 1.5, 1.45, z, .05); box(g, .05, 2.4, .05, lamp, 1.38, 1.4, z, .01); }
    box(g, .3, .34, 1.5, M.ceramic, 1.5, 2.92, 0, .08);
    box(g, .06, .12, 1.1, lamp, 1.34, 2.92, 0, .02);
    const net = add(g, new THREE.PlaneGeometry(1.05, 2.3, 8, 16), new THREE.MeshBasicMaterial({ color: 0x18b9ff, wireframe: true, transparent: true, opacity: .22 }), 1.5, 1.55, 0);
    net.rotation.y = Math.PI / 2;
    return { group: g, lamp };
  }

  // a shipping container with the front left open, so the program inside is visible
  function shipping(p, x, z, m) {
    const g = new THREE.Group(), w = 1.45, h = 1.6, d = 1.2;
    g.position.set(x, 0, z);
    p.add(g);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) box(g, .1, h, .1, M.graphite, sx * w / 2, h / 2, sz * d / 2, .02);
      for (let i = 0; i < 7; i++) box(g, i % 2 ? .05 : .09, h - .1, d / 7, m, sx * w / 2, h / 2, -d / 2 + d / 14 + i * d / 7, .015);
    }
    for (let i = 0; i < 11; i++) box(g, w / 11, h - .1, i % 2 ? .05 : .09, m, -w / 2 + w / 22 + i * w / 11, h / 2, -d / 2, .015);
    for (const y of [.05, h]) box(g, w + .14, .11, d + .14, y > 1 ? m : M.graphite, 0, y, 0, .03);
    box(g, .5, .07, .02, M.led_cyan, 0, h, d / 2 + .08, .01);
    return g;
  }
  function container() {
    const g = new THREE.Group(), kernel = M.amber.clone();
    box(g, 5.5, .34, 2.7, kernel, .1, .17, -.35, .08);
    for (let i = 0; i < 14; i++) box(g, .2, .06, .03, M.graphite, -2.4 + i * .385, .17, 1.02, .008);
    const boxes = [[-1.65, -.75, M.cobalt], [.1, .15, M.ceramic], [1.85, -.75, M.cobalt]].map(([x, z, m]) => {
      const b = shipping(g, x, z, m); b.position.y = .34; b.userData.x = x; return b;
    });
    // set back a little so the attacker never stands on the text
    const fit = new THREE.Group();
    fit.add(...g.children);
    fit.scale.setScalar(.86);
    fit.position.x = .25;
    g.add(fit);
    return { group: g, boxes, kernel };
  }

  function microvm() {
    const g = new THREE.Group(), bubble = new THREE.Group();
    pad(g, 1.55);
    bubble.position.y = 2.15;
    g.add(bubble);
    add(bubble, new THREE.SphereGeometry(1.42, 64, 48), M.pane);
    ring(bubble, 1.43, .025, M.led_cyan, 0, 0, 0);
    ring(bubble, 1.43, .018, M.brushed_alu, 0, 0, 0, false);
    // its own tiny kernel rides underneath
    cyl(bubble, .48, .16, M.graphite, 0, -1.36, 0);
    cyl(bubble, .34, .08, M.led_amber, 0, -1.25, 0);
    cyl(g, .2, .5, M.brushed_alu, 0, .42, 0, 24);
    return { group: g, bubble };
  }

  function vm() {
    const g = new THREE.Group(), s = 2.6, y0 = .62, flash = M.pane.clone();
    // the hypervisor: a server base with its lights
    box(g, 3.3, .5, 2.6, M.brushed_alu, 0, .25, 0, .1);
    box(g, 3, .12, 2.3, M.graphite, 0, .56, 0, .03);
    for (let i = 0; i < 12; i++) box(g, .12, .05, .02, i % 4 ? M.led_cyan : M.led_amber, -1.3 + i * .235, .25, 1.31, .01);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      box(g, .11, s, .11, M.graphite, a * s / 2, y0 + s / 2, b * .95, .03);
      box(g, s + .11, .11, .11, M.graphite, 0, y0 + s / 2 + b * s / 2, a * .95, .03);
      box(g, .11, .11, 1.9, M.graphite, a * s / 2, y0 + s / 2 + b * s / 2, 0, .03);
    }
    box(g, s, s, 1.9, flash, 0, y0 + s / 2, 0, .02);
    return { group: g, flash };
  }

  function special() {
    const g = new THREE.Group();
    pad(g, 1.55);
    const skin = new THREE.MeshPhysicalMaterial({ color: '#4aa8ff', transparent: true, opacity: .17, roughness: .04, metalness: .3, flatShading: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 3 });
    const shell = add(g, new THREE.IcosahedronGeometry(1.55, 1), skin, 0, 2.15, 0);
    shell.add(new THREE.LineSegments(new THREE.EdgesGeometry(shell.geometry), new THREE.LineBasicMaterial({ color: 0x1f8fe8 })));
    const tool = new THREE.Group();
    box(tool, .42, .42, .42, M.amber, 0, 0, 0, .09);
    ring(tool, .34, .03, M.led_cyan, 0, 0, 0);
    tool.position.set(1.9, 1.4, .7);
    tool.visible = false;
    g.add(tool);
    return { group: g, shell, skin, tool };
  }

  // three walls around one another: sandbox, container, virtual machine
  function layers() {
    const g = new THREE.Group();
    pad(g, 1.95);
    const sand = new THREE.Group(), cont = new THREE.Group(), mach = new THREE.Group();
    add(sand, new THREE.CylinderGeometry(1.05, 1.05, 2.1, 6, 1, true), M.pane, 0, 2.15, 0);
    for (const y of [1.1, 3.2]) ring(sand, 1.05, .045, M.amber, 0, y, 0);
    for (const x of [-1.3, 1.3]) for (const z of [-1, 1]) box(cont, .12, 2.7, .12, M.cobalt, x, 1.6, z, .03);
    for (const y of [.3, 2.95]) { for (const z of [-1, 1]) box(cont, 2.72, .12, .12, M.cobalt, 0, y, z, .03); for (const x of [-1.3, 1.3]) box(cont, .12, .12, 2.1, M.cobalt, x, y, 0, .03); }
    for (const x of [-1.72, 1.72]) for (const z of [-1.35, 1.35]) box(mach, .16, 3.4, .16, M.graphite, x, 1.95, z, .04);
    for (const z of [-1.35, 1.35]) box(mach, 3.6, .18, .18, M.brushed_alu, 0, 3.65, z, .05);
    for (const x of [-1.72, 1.72]) box(mach, .18, .18, 2.7, M.brushed_alu, x, 3.65, 0, .05);
    box(mach, 3.44, 3.3, 2.7, M.pane, 0, 1.95, 0, .02);
    const walls = [sand, cont, mach];
    walls.forEach((w) => g.add(w));
    return { group: g, walls };
  }

  // a request: the little cube the program hands to the kernel
  function request(ok) {
    const g = new THREE.Group();
    box(g, .3, .3, .3, ok ? M.ok : M.no, 0, 0, 0, .07);
    return g;
  }

  return { loose, chroot, sandbox, container, microvm, vm, special, layers, request };
}
