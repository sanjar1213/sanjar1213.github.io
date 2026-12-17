// ALI and BOLT — the one and only models used in every shot.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DEG, lerp, clamp } from './lib.js';

const std = (color, rough = 0.6, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

function mesh(geo, mat, parent, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}
function pivot(parent, pos = [0, 0, 0]) { const o = new THREE.Object3D(); o.position.set(...pos); parent.add(o); return o; }
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 8, 20);
const sph = (r, w = 32, h = 20) => new THREE.SphereGeometry(r, w, h);

// ───────────────────────────── ALI ─────────────────────────────
export const ALI_REST = {
  x: 0, y: 0, z: 0, ry: 0, hipY: 0, hipRx: 0,
  spX: 0, spY: 0, spZ: 0, nkX: 0, nkY: 0, nkZ: 0,
  shLx: 0, shLz: 6, shLy: 0, elL: 8, shRx: 0, shRz: 6, shRy: 0, elR: 8, wrL: 0, wrR: 0,
  lgLx: 0, lgLz: 0, knL: 0, ftL: 0, lgRx: 0, lgRz: 0, knR: 0, ftR: 0,
  eyeX: 0, eyeY: 0, blink: 0, browUp: 0, browAng: 0, mouth: 0, smile: 0.3, eyeWide: 0, squash: 0,
};

export function makeAli() {
  const SKIN = std(0xcf9a74, 0.55);
  const SHIRT = std(0xe9e9e4, 0.85);
  const PANTS = std(0x16171b, 0.75);
  const SHOE = std(0xeeeeee, 0.5);
  const SOLE = std(0xb9bec6, 0.6);
  const HAIR = std(0x0d0b0a, 0.5);
  const DARK = std(0x2a0e0c, 0.7);
  const WHITE = std(0xffffff, 0.15);
  const IRIS = std(0x5b3418, 0.3);
  const BLACK = std(0x050505, 0.2);
  const TEETH = std(0xf2efe6, 0.4);

  const root = new THREE.Group(); root.name = 'ALI';
  const pelvis = pivot(root, [0, 0.94, 0]);
  mesh(sph(1), PANTS, pelvis, [0, 0, 0], [0, 0, 0], [0.175, 0.13, 0.125]);
  // belt line
  mesh(new THREE.TorusGeometry(0.155, 0.014, 8, 32), std(0x2b2520, 0.5), pelvis, [0, 0.07, 0], [Math.PI / 2, 0, 0], [1.08, 0.8, 1]);

  const spine = pivot(pelvis, [0, 0.02, 0]);
  const torso = mesh(cap(0.15, 0.27), SHIRT, spine, [0, 0.26, 0], [0, 0, 0], [1.22, 1, 0.82]);
  // collar (skin V)
  mesh(sph(0.05), SKIN, spine, [0, 0.49, 0.06], [0, 0, 0], [1, 0.7, 0.6]);

  const neck = pivot(spine, [0, 0.5, 0]);
  mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.1, 16), SKIN, neck, [0, 0.03, 0]);
  const head = pivot(neck, [0, 0.07, 0.005]);
  const face = pivot(head, [0, 0, 0]);
  mesh(sph(0.155, 48, 32), SKIN, face, [0, 0.15, 0], [0, 0, 0], [1, 1.1, 1.02]);
  // jaw/chin (same shading as head, tucked inside)
  mesh(sph(0.118, 40, 24), SKIN, face, [0, 0.085, 0.02], [0, 0, 0], [1, 0.8, 1]);
  // ears
  for (const s of [-1, 1]) mesh(sph(0.036), SKIN, face, [s * 0.152, 0.145, -0.005], [0, 0, 0], [0.45, 1, 0.75]);
  // hair: cap + soft swept fringe
  mesh(new THREE.SphereGeometry(0.168, 40, 24, 0, Math.PI * 2, 0, 1.38), HAIR, face, [0, 0.172, -0.02], [-0.72, 0, 0], [1.03, 1.08, 1.05]);
  const lockG = sph(0.06, 20, 12);
  [[-0.1, 0.29, 0.055, 0.6, 0.5], [-0.05, 0.315, 0.07, 0.5, 0.2], [0, 0.325, 0.072, 0.45, 0], [0.05, 0.315, 0.07, 0.5, -0.2], [0.1, 0.29, 0.055, 0.6, -0.5],
   [-0.07, 0.32, 0.02, 0.2, 0.3], [0.07, 0.32, 0.02, 0.2, -0.3], [0, 0.33, -0.03, 0.1, 0]].forEach(([x, y, z, rx, rz]) =>
    mesh(lockG, HAIR, face, [x, y, z], [rx, 0, rz], [0.95, 0.42, 1.05]));
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.02, 0.06, 0.05), HAIR, face, [s * 0.15, 0.2, 0.01]);
  // nose
  mesh(sph(0.026), SKIN, face, [0, 0.135, 0.158], [0, 0, 0], [0.9, 1, 1.05]);
  // eyes
  const eyes = [];
  for (const s of [-1, 1]) {
    const holder = pivot(face, [s * 0.057, 0.168, 0.114]);
    const ball = pivot(holder);
    mesh(sph(0.04), WHITE, ball);
    mesh(sph(0.025), IRIS, ball, [0, 0, 0.037], [0, 0, 0], [1, 1, 0.38]);
    mesh(sph(0.0125), BLACK, ball, [0, 0, 0.0415], [0, 0, 0], [1, 1, 0.35]);
    mesh(sph(0.0065), new THREE.MeshBasicMaterial({ color: 0xffffff }), ball, [0.009, 0.011, 0.044]);
    // upper lid (skin shell) – rotates down to blink
    const lid = mesh(new THREE.SphereGeometry(0.046, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), SKIN, holder, [0, 0, 0], [-1.25, 0, 0]);
    const brow = mesh(cap(0.012, 0.05), HAIR, face, [s * 0.06, 0.226, 0.14], [0, 0, Math.PI / 2], [1, 1, 0.8]);
    eyes.push({ holder, ball, lid, brow, s });
  }
  // mouth
  const mouthG = pivot(face, [0, 0.07, 0.142]);
  const mouthIn = mesh(sph(0.036), DARK, mouthG, [0, 0, 0], [0, 0, 0], [1.2, 0.2, 0.45]);
  const teeth = mesh(new THREE.BoxGeometry(0.05, 0.012, 0.02), TEETH, mouthG, [0, 0.012, 0.01]);
  const smileArc = mesh(new THREE.TorusGeometry(0.032, 0.0065, 8, 24, Math.PI), DARK, mouthG, [0, 0.012, 0.012], [0, 0, Math.PI]);

  // arms
  const arms = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const sh = pivot(spine, [s * 0.205, 0.45, 0]);
    mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.15, 18), SHIRT, sh, [0, -0.055, 0]);
    mesh(cap(0.054, 0.2), SKIN, sh, [0, -0.15, 0]);
    const el = pivot(sh, [0, -0.28, 0]);
    mesh(cap(0.045, 0.17), SKIN, el, [0, -0.11, 0]);
    const wr = pivot(el, [0, -0.24, 0]);
    mesh(sph(0.058), SKIN, wr, [0, -0.04, 0.005], [0, 0, 0], [0.85, 1.15, 0.62]);
    mesh(sph(0.02), SKIN, wr, [-s * -0.035, -0.02, 0.03], [0, 0, 0], [1, 1.6, 1]);
    arms[side] = { sh, el, wr };
  }
  // legs
  const legs = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const hp = pivot(pelvis, [s * 0.095, -0.04, 0]);
    mesh(cap(0.078, 0.3), PANTS, hp, [0, -0.21, 0]);
    const kn = pivot(hp, [0, -0.43, 0]);
    mesh(cap(0.066, 0.3), PANTS, kn, [0, -0.19, 0]);
    const an = pivot(kn, [0, -0.41, 0]);
    mesh(cap(0.058, 0.13), SHOE, an, [0, -0.035, 0.05], [Math.PI / 2, 0, 0], [1.05, 1, 0.85]);
    mesh(new THREE.BoxGeometry(0.115, 0.022, 0.25), SOLE, an, [0, -0.085, 0.05]);
    legs[side] = { hp, kn, an };
  }

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  const rightHand = arms.R.wr; const leftHand = arms.L.wr;
  function pose(p0) {
    const p = { ...ALI_REST, ...p0 };
    root.position.set(p.x, p.y, p.z); root.rotation.y = p.ry * DEG;
    pelvis.position.y = 0.94 + p.hipY; pelvis.rotation.x = p.hipRx * DEG;
    spine.rotation.set(p.spX * DEG, p.spY * DEG, p.spZ * DEG);
    neck.rotation.set(p.nkX * 0.35 * DEG, p.nkY * 0.3 * DEG, p.nkZ * 0.3 * DEG);
    head.rotation.set(p.nkX * 0.65 * DEG, p.nkY * 0.7 * DEG, p.nkZ * 0.7 * DEG);
    arms.L.sh.rotation.set(-p.shLx * DEG, p.shLy * DEG, p.shLz * DEG);
    arms.R.sh.rotation.set(-p.shRx * DEG, -p.shRy * DEG, -p.shRz * DEG);
    arms.L.el.rotation.set(-p.elL * DEG, 0, 0); arms.R.el.rotation.set(-p.elR * DEG, 0, 0);
    arms.L.wr.rotation.set(-p.wrL * DEG, 0, 0); arms.R.wr.rotation.set(-p.wrR * DEG, 0, 0);
    legs.L.hp.rotation.set(-p.lgLx * DEG, 0, p.lgLz * DEG); legs.R.hp.rotation.set(-p.lgRx * DEG, 0, -p.lgRz * DEG);
    legs.L.kn.rotation.x = p.knL * DEG; legs.R.kn.rotation.x = p.knR * DEG;
    legs.L.an.rotation.x = -p.ftL * DEG; legs.R.an.rotation.x = -p.ftR * DEG;
    // face
    const open = clamp(p.mouth);
    mouthIn.scale.set(1.15 + open * 0.15 - p.smile * 0.1, 0.12 + open * 0.95, 0.45);
    mouthIn.visible = open > 0.06;
    teeth.visible = open > 0.25; teeth.position.y = 0.012 + open * 0.01;
    smileArc.visible = open <= 0.06;
    smileArc.rotation.z = p.smile >= 0 ? Math.PI : 0;
    smileArc.scale.set(1, 0.35 + Math.abs(p.smile) * 0.6, 1);
    smileArc.position.y = p.smile >= 0 ? 0.012 : -0.012;
    for (const e of eyes) {
      e.ball.rotation.set(-p.eyeY * DEG, p.eyeX * DEG, 0);
      const b = clamp(p.blink);
      e.lid.rotation.x = lerp(-1.25 - p.eyeWide * 0.35, 0.05, b);
      e.holder.scale.setScalar(1 + p.eyeWide * 0.12);
      e.brow.position.y = 0.226 + p.browUp * 0.022 + p.eyeWide * 0.01;
      e.brow.rotation.z = Math.PI / 2 + e.s * (p.browAng * 0.35);
    }
    root.scale.set(1 + p.squash * 0.12, 1 - p.squash * 0.12, 1 + p.squash * 0.12);
  }
  pose({});
  return { root, pose, rightHand, leftHand, head: face, mats: { SKIN, SHIRT, PANTS, HAIR, SHOE } };
}

// ───────────────────────────── BOLT ─────────────────────────────
export const BOLT_REST = {
  x: 0, y: 0, z: 0, ry: 0, bob: 0, spX: 0, spZ: 0, spY: 0,
  nkX: 0, nkY: 0, nkZ: 0, spin: 0,
  shLx: 0, shLz: 12, elL: 10, shRx: 0, shRz: 12, elR: 10, clawL: 0.3, clawR: 0.3,
  lgLx: 0, knL: 0, lgRx: 0, knR: 0,
  eyeX: 0, eyeY: 0, blink: 0, eyeSquint: 0, red: 0, reactor: 1, antenna: 0, eyeGlow: 1, talk: 0,
};

export function makeBolt() {
  const METAL = new THREE.MeshPhysicalMaterial({ color: 0xc9cfd6, metalness: 0.92, roughness: 0.24, clearcoat: 0.6, clearcoatRoughness: 0.15 });
  const DARKM = new THREE.MeshStandardMaterial({ color: 0x2c323b, metalness: 0.7, roughness: 0.4 });
  const VISOR = new THREE.MeshPhysicalMaterial({ color: 0x05070c, metalness: 0.3, roughness: 0.08, clearcoat: 1 });
  const GLOW = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x2fb8ff, emissiveIntensity: 3 });
  const EYE = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x1e9bff, emissiveIntensity: 2.2 });
  const BLUEP = new THREE.MeshStandardMaterial({ color: 0x1b6fd1, metalness: 0.5, roughness: 0.35 });

  const root = new THREE.Group(); root.name = 'BOLT';
  const body = pivot(root, [0, 0, 0]);
  body.scale.setScalar(0.86);
  // legs
  const legs = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const hp = pivot(body, [s * 0.11, 0.36, 0]);
    mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 14), DARKM, hp, [0, -0.08, 0]);
    const kn = pivot(hp, [0, -0.16, 0]);
    mesh(sph(0.052), METAL, kn);
    mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.13, 18), METAL, kn, [0, -0.08, 0]);
    const ft = mesh(new RoundedBoxGeometry(0.14, 0.07, 0.21, 3, 0.03), METAL, kn, [0, -0.165, 0.03]);
    mesh(new THREE.BoxGeometry(0.12, 0.012, 0.03), BLUEP, ft, [0, 0.02, 0.1]);
    legs[side] = { hp, kn };
  }
  const torso = pivot(body, [0, 0.36, 0]);
  mesh(sph(0.12), DARKM, torso, [0, 0.02, 0], [0, 0, 0], [1.1, 0.55, 1]);
  const chest = mesh(cap(0.21, 0.16), METAL, torso, [0, 0.3, 0], [0, 0, 0], [1.12, 1, 0.92]);
  mesh(new THREE.TorusGeometry(0.235, 0.012, 8, 48), DARKM, torso, [0, 0.14, 0], [Math.PI / 2, 0, 0], [1, 0.92, 1]);
  mesh(new THREE.TorusGeometry(0.235, 0.008, 8, 48), BLUEP, torso, [0, 0.47, 0], [Math.PI / 2, 0, 0], [0.92, 0.82, 1]);
  // reactor
  const reactorG = pivot(torso, [0, 0.31, 0.185]);
  mesh(new THREE.TorusGeometry(0.072, 0.02, 12, 36), DARKM, reactorG, [0, 0, 0.01]);
  const core = mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.03, 32), GLOW, reactorG, [0, 0, 0.012], [Math.PI / 2, 0, 0]);
  mesh(new THREE.TorusGeometry(0.032, 0.006, 8, 24), new THREE.MeshBasicMaterial({ color: 0xe8fbff }), reactorG, [0, 0, 0.03]);
  const reactorLight = new THREE.PointLight(0x39b6ff, 0.6, 1.6, 2); reactorG.add(reactorLight); reactorLight.position.z = 0.12;
  // bolts on chest
  for (const [x, y] of [[-0.13, 0.42], [0.13, 0.42], [-0.15, 0.2], [0.15, 0.2]]) mesh(sph(0.012), DARKM, torso, [x, y, 0.19]);
  // neck/head
  const neck = pivot(torso, [0, 0.58, 0]);
  mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 16), DARKM, neck, [0, 0.03, 0]);
  const head = pivot(neck, [0, 0.07, 0]);
  const spinner = pivot(head, [0, 0, 0]);
  mesh(new RoundedBoxGeometry(0.44, 0.31, 0.36, 5, 0.12), METAL, spinner, [0, 0.16, 0]);
  mesh(new RoundedBoxGeometry(0.35, 0.2, 0.04, 4, 0.02), VISOR, spinner, [0, 0.15, 0.17]);
  const eyes = [];
  const eyeGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.012, 32);
  for (const s of [-1, 1]) {
    const eg = pivot(spinner, [s * 0.078, 0.155, 0.193]);
    const e = mesh(eyeGeo, EYE, eg, [0, 0, 0], [Math.PI / 2, 0, 0]);
    e.castShadow = false;
    eyes.push(eg);
  }
  // "mouth" speaker grill (lights when talking)
  const grill = [];
  for (let i = 0; i < 5; i++) {
    const g = mesh(new THREE.BoxGeometry(0.012, 0.022, 0.006), EYE.clone(), spinner, [(i - 2) * 0.024, 0.085, 0.193]);
    grill.push(g);
  }
  for (const s of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 24), DARKM, spinner, [s * 0.225, 0.16, 0], [0, 0, Math.PI / 2]);
    mesh(new THREE.TorusGeometry(0.045, 0.008, 8, 24), GLOW, spinner, [s * 0.252, 0.16, 0], [0, Math.PI / 2, 0]);
  }
  const ant = pivot(spinner, [0, 0.31, -0.02]);
  mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.15, 8), DARKM, ant, [0, 0.075, 0]);
  const antBall = mesh(sph(0.03), GLOW, ant, [0, 0.16, 0]);
  // arms
  const arms = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const sh = pivot(torso, [s * 0.275, 0.46, 0]);
    mesh(sph(0.072), METAL, sh);
    mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.14, 12), DARKM, sh, [0, -0.08, 0]);
    const el = pivot(sh, [0, -0.16, 0]);
    mesh(sph(0.046), METAL, el);
    mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.13, 16), METAL, el, [0, -0.07, 0]);
    const hand = pivot(el, [0, -0.15, 0]);
    mesh(sph(0.032), DARKM, hand);
    const c1 = pivot(hand, [0, -0.01, 0.015]); mesh(new RoundedBoxGeometry(0.03, 0.08, 0.025, 2, 0.008), METAL, c1, [0, -0.04, 0]);
    const c2 = pivot(hand, [0, -0.01, -0.015]); mesh(new RoundedBoxGeometry(0.03, 0.08, 0.025, 2, 0.008), METAL, c2, [0, -0.04, 0]);
    arms[side] = { sh, el, hand, c1, c2 };
  }
  root.traverse((o) => { if (o.isMesh && o.material !== EYE) { o.castShadow = true; o.receiveShadow = true; } });

  const blue = new THREE.Color(0x1e9bff), red = new THREE.Color(0xff0000), tmp = new THREE.Color();
  function pose(p0) {
    const p = { ...BOLT_REST, ...p0 };
    root.position.set(p.x, p.y, p.z); root.rotation.y = p.ry * DEG;
    body.position.y = p.bob;
    torso.rotation.set(p.spX * DEG, p.spY * DEG, p.spZ * DEG);
    head.rotation.set(p.nkX * DEG, p.nkY * DEG, p.nkZ * DEG);
    spinner.rotation.y = p.spin * DEG;
    for (const [side, sx] of [['L', 1], ['R', -1]]) {
      const a = arms[side];
      a.sh.rotation.set(-p['sh' + side + 'x'] * DEG, 0, sx * p['sh' + side + 'z'] * DEG);
      a.el.rotation.x = -p['el' + side] * DEG;
      const c = p['claw' + side];
      a.c1.rotation.x = c * 0.6; a.c2.rotation.x = -c * 0.6;
    }
    legs.L.hp.rotation.x = -p.lgLx * DEG; legs.L.kn.rotation.x = p.knL * DEG;
    legs.R.hp.rotation.x = -p.lgRx * DEG; legs.R.kn.rotation.x = p.knR * DEG;
    tmp.copy(blue).lerp(red, clamp(p.red));
    EYE.emissive.copy(tmp); EYE.emissiveIntensity = 2.2 * p.eyeGlow * (1 - 0.82 * clamp(p.red));
    GLOW.emissive.copy(blue).lerp(red, clamp(p.red) * 0.85); GLOW.emissiveIntensity = 3 * p.reactor;
    reactorLight.color.copy(GLOW.emissive); reactorLight.intensity = 0.6 * p.reactor;
    for (const e of eyes) {
      e.scale.set(1 + p.eyeSquint * 0.1, Math.max(0.06, (1 - clamp(p.blink)) * (1 - p.eyeSquint * 0.55)), 1);
      e.position.x = Math.sign(e.position.x) * 0.078 + p.eyeX * 0.012;
      e.position.y = 0.155 + p.eyeY * 0.012;
    }
    grill.forEach((g, i) => {
      const k = clamp(p.talk * (1.25 - Math.abs(i - 2) * 0.3));
      g.scale.y = 0.3 + k * 1.4; g.material.emissive.copy(tmp); g.material.emissiveIntensity = 0.3 + k * 2.6;
    });
    ant.rotation.z = p.antenna * 0.5; ant.rotation.x = p.antenna * 0.2;
  }
  pose({});
  return { root, pose, handL: arms.L.hand, handR: arms.R.hand, head: spinner, reactor: reactorG, mats: { METAL, EYE, GLOW } };
}
