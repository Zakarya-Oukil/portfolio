/** The portrait, lit as if it had been standing on the set: its photo is only the paint, the light is ours. */
import * as THREE from 'three';
import { FRAME, PIVOT } from './kit';
import { TOWARDS } from './studio';
import type { Shared } from './finish';

const VERT = `
uniform sampler2D uDepth; uniform vec2 uLook; uniform float uBreath;
varying vec2 vUv, vRest; varying float vTurn;
vec3 turned(vec3 p, vec2 look){
  float cy = cos(look.x), sy = sin(look.x), cp = cos(look.y), sp = sin(look.y);
  p = vec3(p.x*cy + p.z*sy, p.y, -p.x*sy + p.z*cy);
  return vec3(p.x, p.y*cp - p.z*sp, p.y*sp + p.z*cp);
}
void main(){
  vUv = uv; vRest = position.xy;
  vec4 d = texture2D(uDepth, uv); vTurn = d.g;
  vec3 p = position + vec3(0., 0., d.r*mix(140., 158., d.g));
  vec3 head = turned(p, uLook), body = turned(p, uLook*vec2(.22, 0.));
  vec3 at = mix(body, head, d.g);
  at.y += uBreath*smoothstep(-330., -70., position.y);
  gl_Position = projectionMatrix*viewMatrix*vec4(at, 1.);
}`;
const FRAG = `
uniform sampler2D uPhoto, uRelief, uDepth, uHeat, uSpill, uGrime, uBumps; uniform vec2 uLook, uSize; uniform vec4 uRestBox;
uniform vec3 uKey, uKeyAt, uBack, uBackAt, uKick, uKickAt, uFill; uniform float uTuck, uWorn, uPower, uLights, uShow;
varying vec2 vUv, vRest; varying float vTurn;
vec3 turned(vec3 p, vec2 look){
  float cy = cos(look.x), sy = sin(look.x), cp = cos(look.y), sp = sin(look.y);
  p = vec3(p.x*cy + p.z*sy, p.y, -p.x*sy + p.z*cy);
  return vec3(p.x, p.y*cp - p.z*sp, p.y*sp + p.z*cp);
}
void main(){
  vec2 t = vec2(vUv.x, 1. - vUv.y), src = t*vec2(600., 624.) + vec2(228., 96.);
  vec4 c = texture2D(uPhoto, vUv);
  if (c.a < .01) discard;
  float open = smoothstep(.25, .65, texture2D(uHeat, vec2(gl_FragCoord.x/uSize.x, 1. - gl_FragCoord.y/uSize.y)).r*2.);
  float ear = smoothstep(272., 282., src.y)*(1. - smoothstep(364., 372., src.y))*smoothstep(0., 5., abs(src.x - 549.) - mix(92., 78., smoothstep(325., 365., src.y)));
  float alpha = c.a*smoothstep(1., .84, t.y)*(1. - uTuck*ear*(1. - open));

  vec3 relief = texture2D(uRelief, vUv).rgb;
  float cloth = texture2D(uDepth, vUv).b, ao = relief.b;
  vec4 grime = texture2D(uGrime, vRest*.0145), weave = texture2D(uBumps, vRest*.0145)*2. - 1.;
  vec3 n = vec3(relief.rg*2. - 1. + weave.zw*cloth*.1, 0.);
  n.z = sqrt(max(.015, 1. - dot(n.xy, n.xy)));
  n = normalize(turned(normalize(n), uLook*mix(vec2(.22, 0.), vec2(1.), vTurn)));

  // The mask overhangs the neck and collar: it takes their light, and gives back its own.
  vec2 at = (vRest - uRestBox.xy)/uRestBox.zw;
  vec4 here = texture2D(uSpill, at), above = texture2D(uSpill, at + vec2(-.006, .05));
  float over = max(here.a, above.a)*uWorn*(1. - open);
  // Where it sits on the skin, a soft dark seam runs all the way round.
  float touch = smoothstep(.02, .55, here.a)*uWorn*(1. - open);
  float shade = (1. - .8*smoothstep(.04, .72, over))*(1. - .55*touch);
  vec3 glow = (here.rgb*.6 + above.rgb*.7)*uPower*(1. - open)*uWorn;

  float flesh = (1. - cloth)*smoothstep(.012, .075, c.r), skin = mix(flesh, 1. - cloth, smoothstep(196., 236., src.y)*smoothstep(80., 66., abs(src.x - 549.))), wrap = mix(.2, .5, skin);
  float key = clamp((dot(n, uKeyAt) + wrap)/(1. + wrap), 0., 1.), back = clamp((dot(n, uBackAt) + mix(.06, .34, cloth))/mix(1.06, 1.34, cloth), 0., 1.), kick = clamp(dot(n, uKickAt), 0., 1.);
  key *= key*.35 + .65; back *= back;
  float graze = pow(1. - n.z, 2.5);
  // Faces are lit for the camera; shirts are not. More light finds the skin as the mask comes away.
  float lift = 1. + skin*(.95 + .5*max(open, uShow));
  vec3 light = uFill*(.55 + .45*n.y)*(1. + skin*2.2)*ao*mix(1., shade, .7) + uKey*key*lift*ao*shade + uBack*back*ao*mix(1., shade, .35)*mix(1., .5, cloth) + uKick*kick*kick*ao*(1. - cloth);
  vec3 col = c.rgb*light*uLights + c.rgb*glow*(1.6 + cloth*2.) + glow*.012*cloth;
  // Cotton catches light along its folds; the weave breaks that up.
  float nap = (.65 + grime.b*.5)*(.8 + weave.z*weave.w*.4);
  col += cloth*nap*(uBack*back*(.004 + graze*.012) + uKey*key*graze*shade*.006)*uLights;
  // Hair shines where the lamp behind grazes it.
  float hair = (1. - cloth)*(1. - flesh)*smoothstep(300., 200., src.y);
  col = mix(col, col*vec3(.62, .56, .5), hair) + hair*uBack*back*.022*(.35 + c.g*30.)*uLights;
  gl_FragColor = vec4(col*alpha, alpha);
}`;

export function createPerson(photo: THREE.Texture, relief: THREE.Texture, depth: THREE.Texture, shared: Shared) {
  const color = () => ({ value: new THREE.Color() });
  const uniforms = {
    uPhoto: { value: photo }, uRelief: { value: relief }, uDepth: { value: depth }, uLook: { value: new THREE.Vector2() }, uBreath: { value: 0 },
    uHeat: shared.uHeat, uSize: shared.uSize, uSpill: shared.uSpill, uGrime: shared.uGrime, uBumps: shared.uBumps, uRestBox: shared.uRestBox, uPower: shared.uPower,
    uKey: color(), uBack: color(), uKick: color(), uFill: color(), uKeyAt: { value: TOWARDS.key }, uBackAt: { value: TOWARDS.back }, uKickAt: { value: TOWARDS.kick },
    uTuck: { value: 0 }, uWorn: { value: 0 }, uLights: { value: 1 }, uShow: { value: 0 }
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(FRAME.w, FRAME.h, 200, 208), new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
  }));
  mesh.geometry.translate(FRAME.x + FRAME.w / 2 - PIVOT.x, PIVOT.y - (FRAME.y + FRAME.h / 2), 0);
  mesh.frustumCulled = false;
  // Drawn first, then its depth is forgotten: the mask always sits in front of the face.
  mesh.renderOrder = -10;
  mesh.onAfterRender = renderer => renderer.clearDepth();
  return { mesh, uniforms, dispose() { mesh.geometry.dispose(); mesh.material.dispose(); } };
}
