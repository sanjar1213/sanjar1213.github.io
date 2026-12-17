// The courtyard ("hovli") in a village near Denov: house with ayvon, blue gate, grape trellis,
// garden with tomatoes, tapchan, chair + table with choynak/piyola/non, trees, mountains, sky.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, canvasTex, noise, lerp, clamp } from './lib.js';

const std = (color, rough = 0.8, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
function add(geo, mat, parent, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1], shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl);
  m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
}

// ── procedural textures ──
function speckle(g, w, h, base, spread, n, seed, size = 2) {
  g.fillStyle = base; g.fillRect(0, 0, w, h); const r = rng(seed);
  for (let i = 0; i < n; i++) { const v = (r() - 0.5) * spread; g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 240 : 0},${v > 0 ? 220 : 0},${Math.abs(v)})`; g.fillRect(r() * w, r() * h, size + r() * size, size + r() * size); }
}
const T = {};
function textures() {
  T.paving = canvasTex(512, 512, (g, w, h) => {
    const r = rng(7); g.fillStyle = '#9b7a5e'; g.fillRect(0, 0, w, h);
    const bw = 64, bh = 32;
    for (let y = 0; y < h; y += bh) for (let x = -bw; x < w; x += bw) {
      const ox = (y / bh) % 2 ? bw / 2 : 0, c = 150 + r() * 40;
      g.fillStyle = `rgb(${c + 30},${c - 15},${c - 45})`; g.fillRect(x + ox + 2, y + 2, bw - 4, bh - 4);
      g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(x + ox + 2, y + bh - 8, bw - 4, 6);
    }
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(60,40,20,${r() * 0.15})`; g.fillRect(r() * w, r() * h, 2, 2); }
  }, { repeat: [7, 7] });
  T.soil = canvasTex(256, 256, (g, w, h) => speckle(g, w, h, '#6b4a30', 0.35, 4000, 3), { repeat: [3, 2] });
  T.grass = canvasTex(256, 256, (g, w, h) => {
    speckle(g, w, h, '#6e8f3e', 0.3, 5000, 5);
  }, { repeat: [30, 30] });
  T.plaster = canvasTex(512, 512, (g, w, h) => {
    speckle(g, w, h, '#e6d3b3', 0.12, 9000, 9, 3);
    const r = rng(11); g.strokeStyle = 'rgba(120,90,60,0.18)'; g.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) { g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 40; y += r() * 30; g.lineTo(x, y); } g.stroke(); }
  }, { repeat: [3, 1] });
  T.mudwall = canvasTex(512, 256, (g, w, h) => {
    speckle(g, w, h, '#c9a57a', 0.18, 8000, 13, 3);
    g.fillStyle = 'rgba(90,60,30,0.12)'; for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 3);
  }, { repeat: [4, 1] });
  T.wood = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8a5a32'; g.fillRect(0, 0, w, h); const r = rng(17);
    for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(${r() > 0.5 ? '60,30,10' : '170,120,70'},${0.15 + r() * 0.2})`; g.lineWidth = 1 + r() * 2; const y = r() * h; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 3); g.stroke(); }
  });
  T.kurpacha = canvasTex(512, 256, (g, w, h) => {
    // ikat-like stripes: crimson, gold, deep blue
    const cols = ['#b3122e', '#e2a72e', '#1f3d8a', '#b3122e', '#f3e7c9', '#7a0f22'];
    for (let x = 0; x < w; x += 32) { g.fillStyle = cols[(x / 32) % cols.length]; g.fillRect(x, 0, 32, h); }
    g.globalAlpha = 0.55;
    for (let y = 0; y < h; y += 40) for (let x = 0; x < w; x += 32) {
      g.fillStyle = '#f7e2a8'; g.beginPath(); g.moveTo(x + 16, y + 4); g.lineTo(x + 28, y + 20); g.lineTo(x + 16, y + 36); g.lineTo(x + 4, y + 20); g.closePath(); g.fill();
    }
    g.globalAlpha = 1;
  });
  T.paxta = canvasTex(512, 256, (g, w, h) => {
    // "paxta gul" cobalt cotton-boll pattern on white porcelain
    g.fillStyle = '#f7f7fb'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d3fa6';
    for (let y = 30; y < h; y += 90) for (let x = 20; x < w; x += 70) {
      const ox = (y / 90) % 2 ? 35 : 0;
      g.beginPath(); g.arc(x + ox, y, 12, 0, 7); g.fill();
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.6; g.beginPath(); g.ellipse(x + ox + Math.cos(a) * 18, y + Math.sin(a) * 18, 9, 5, a, 0, 7); g.fill(); }
      g.strokeStyle = '#1d3fa6'; g.lineWidth = 3; g.beginPath(); g.arc(x + ox + 30, y + 40, 14, 3.5, 5.5); g.stroke();
    }
    g.fillRect(0, h - 14, w, 6); g.fillStyle = '#c9a03a'; g.fillRect(0, h - 6, w, 6); g.fillRect(0, 0, w, 5);
  });
  T.non = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(128, 128, 20, 128, 128, 128);
    gr.addColorStop(0, '#e9c48a'); gr.addColorStop(0.45, '#d9a25c'); gr.addColorStop(0.62, '#b36a2c'); gr.addColorStop(1, '#8e4f1e');
    g.fillStyle = gr; g.fillRect(0, 0, w, h); const r = rng(21);
    g.fillStyle = 'rgba(90,50,20,0.5)';
    for (let i = 0; i < 60; i++) { const a = r() * 7, d = r() * 52; g.beginPath(); g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2.2, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(30,20,10,0.8)'; for (let i = 0; i < 80; i++) { const a = r() * 7, d = r() * 50; g.fillRect(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2, 1.2); }
  });
  T.roof = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8f9aa3'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x, 0, 4, h); g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(x + 10, 0, 3, h); }
    speckle(g, w, h, 'rgba(0,0,0,0)', 0.1, 600, 23);
  }, { repeat: [6, 2] });
  T.gate = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#1f6fc0'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f2f2f2'; g.lineWidth = 6;
    for (const [x, y, ww, hh] of [[16, 16, w - 32, h / 2 - 24], [16, h / 2 + 8, w - 32, h / 2 - 24]]) {
      g.strokeRect(x, y, ww, hh);
      g.beginPath(); g.arc(x + ww / 2, y + hh / 2, 40, 0, 7); g.stroke();
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(x + ww / 2 + Math.cos(a) * 40, y + hh / 2 + Math.sin(a) * 40); g.lineTo(x + ww / 2 + Math.cos(a) * 70, y + hh / 2 + Math.sin(a) * 70); g.stroke(); }
    }
  });
  T.leaf = canvasTex(64, 64, (g) => {
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(32, 32, 14, 28, 0, 0, 7); g.fill();
  }, { linear: true });
  T.soft = canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  return T;
}

// ── sky dome with day/night uniform ──
function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { night: { value: 0 }, sunDir: { value: new THREE.Vector3(0.5, 0.35, -0.8).normalize() }, glow: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform float night, glow; uniform vec3 sunDir; varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 dayTop = vec3(0.16,0.42,0.86), dayHor = vec3(0.86,0.84,0.78);
        vec3 nTop = vec3(0.015,0.02,0.06), nHor = vec3(0.05,0.08,0.18);
        vec3 top = mix(dayTop, nTop, night), hor = mix(dayHor, nHor, night);
        vec3 c = mix(hor, top, pow(clamp(h,0.0,1.0), 0.55));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += (1.0-night) * (vec3(1.0,0.8,0.5) * pow(s, 18.0) * 0.6 + vec3(1.0,0.95,0.85) * pow(s, 900.0) * 6.0);
        c += glow * vec3(0.1,0.4,1.0) * pow(clamp(1.0-abs(h-0.1),0.0,1.0), 6.0) * 0.5;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), mat);
  m.frustumCulled = false; m.renderOrder = -1;
  return m;
}

function makeTree(parent, x, z, s, seed, kind = 'round') {
  const r = rng(seed); const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
  const bark = std(0x5a3d26, 0.95);
  add(new THREE.CylinderGeometry(0.16, 0.26, 2.4, 10), bark, g, [0, 1.2, 0], [0, 0, (r() - 0.5) * 0.12]);
  add(new THREE.CylinderGeometry(0.06, 0.1, 1.2, 8), bark, g, [0.35, 2.4, 0], [0, 0, -0.7]);
  add(new THREE.CylinderGeometry(0.06, 0.1, 1.1, 8), bark, g, [-0.3, 2.5, 0.1], [0.2, 0, 0.6]);
  const crown = new THREE.Group(); crown.position.y = 3.1; g.add(crown);
  const greens = [0x4f8a2e, 0x5f9c35, 0x3f7426, 0x6ea83c];
  const n = kind === 'poplar' ? 9 : 11;
  for (let i = 0; i < n; i++) {
    const rad = kind === 'poplar' ? 0.7 + r() * 0.3 : 0.9 + r() * 0.6;
    const m = add(new THREE.IcosahedronGeometry(rad, 2), std(greens[i % 4], 0.85, 0, { flatShading: true }), crown,
      kind === 'poplar' ? [(r() - 0.5) * 0.8, i * 0.55 - 0.5, (r() - 0.5) * 0.8] : [(r() - 0.5) * 2.4, (r() - 0.3) * 1.4, (r() - 0.5) * 2.4]);
    m.userData.ph = r() * 10;
  }
  g.userData.crown = crown; g.userData.seed = seed;
  return g;
}

export function makeWorld() {
  textures();
  const root = new THREE.Group();
  const refs = { trees: [], sways: [], tomatoes: [], lamps: [] };

  const sky = makeSky(); root.add(sky); refs.sky = sky;

  // ground: outer fields + courtyard paving + garden soil
  const outer = add(new THREE.PlaneGeometry(400, 400), std(0x9aa063, 1, 0, { map: T.grass }), root, [0, -0.01, 0], [-Math.PI / 2, 0, 0], [1, 1, 1], false);
  outer.material.map.repeat.set(120, 120);
  add(new THREE.PlaneGeometry(16, 17), std(0xffffff, 0.9, 0, { map: T.paving }), root, [0, 0.0, 0.5], [-Math.PI / 2, 0, 0], [1, 1, 1], false);
  // garden bed (left-back)
  const garden = new THREE.Group(); garden.position.set(-3.6, 0, -2.6); root.add(garden); refs.garden = garden;
  add(new RoundedBoxGeometry(4.2, 0.18, 3.0, 2, 0.06), std(0xffffff, 1, 0, { map: T.soil }), garden, [0, 0.06, 0]);
  add(new THREE.BoxGeometry(4.4, 0.16, 0.12), std(0x9a7550, 0.9), garden, [0, 0.08, 1.56]);
  add(new THREE.BoxGeometry(0.12, 0.16, 3.1), std(0x9a7550, 0.9), garden, [2.2, 0.08, 0]);
  // tomato plants
  const rg = rng(31);
  const leafM = std(0x3f7f2a, 0.8, 0, { flatShading: true }), stakeM = std(0x9c7b52, 0.9), tomM = std(0xd8261c, 0.35, 0, { emissive: 0x220000 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const px = -1.5 + i * 1.0 + (rg() - 0.5) * 0.15, pz = -1.0 + j * 0.95;
    const plant = new THREE.Group(); plant.position.set(px, 0.14, pz); garden.add(plant);
    add(new THREE.CylinderGeometry(0.015, 0.015, 1.0, 6), stakeM, plant, [0.08, 0.5, 0]);
    for (let k = 0; k < 6; k++) add(new THREE.IcosahedronGeometry(0.17 + rg() * 0.08, 1), leafM, plant, [(rg() - 0.5) * 0.35, 0.2 + k * 0.12, (rg() - 0.5) * 0.35]);
    for (let k = 0; k < 4; k++) {
      const t = add(new THREE.SphereGeometry(0.055 + rg() * 0.02, 16, 12), tomM, plant, [(rg() - 0.5) * 0.4, 0.2 + rg() * 0.5, (rg() - 0.5) * 0.4]);
      t.userData.home = t.position.clone(); t.userData.plant = plant; refs.tomatoes.push(t);
    }
    plant.userData.ph = rg() * 6; refs.sways.push(plant);
  }
  // a row of rayhon / flowers near front edge
  for (let i = 0; i < 9; i++) {
    const f = add(new THREE.IcosahedronGeometry(0.12, 1), std(i % 3 ? 0x4d8f3a : 0x7a3fa0, 0.8, 0, { flatShading: true }), garden, [-1.9 + i * 0.47, 0.25, 1.3]);
  }

  // house + ayvon (veranda) at back
  const house = new THREE.Group(); house.position.set(0, 0, -8); root.add(house); refs.house = house;
  const plasterM = std(0xffffff, 0.92, 0, { map: T.plaster });
  add(new THREE.BoxGeometry(14, 3.6, 5), plasterM, house, [0, 1.8, -2.5]);
  add(new THREE.BoxGeometry(14.6, 0.35, 1.2), std(0xcbb894, 0.9), house, [0, 0.17, 0.6]);
  // roof (tin, gently sloped)
  const roofM = std(0xffffff, 0.45, 0.6, { map: T.roof });
  const roof = add(new THREE.BoxGeometry(15.2, 0.12, 7.6), roofM, house, [0, 4.05, -1.2], [-0.12, 0, 0]);
  refs.roof = roof;
  // ayvon columns (carved wood) and beam
  const woodM = std(0xffffff, 0.75, 0, { map: T.wood });
  for (let i = 0; i < 6; i++) {
    const cx = -6 + i * 2.4;
    add(new THREE.CylinderGeometry(0.11, 0.13, 3.2, 12), woodM, house, [cx, 1.95, 0.9]);
    add(new THREE.CylinderGeometry(0.2, 0.16, 0.25, 12), woodM, house, [cx, 3.45, 0.9]);
    add(new THREE.SphereGeometry(0.17, 12, 8), woodM, house, [cx, 0.45, 0.9], [0, 0, 0], [1, 1.4, 1]);
  }
  add(new THREE.BoxGeometry(14.8, 0.3, 0.35), woodM, house, [0, 3.62, 0.9]);
  // windows + door (blue frames)
  const blueM = std(0x2170c2, 0.5), glassM = std(0x223344, 0.1, 0.3, { envMapIntensity: 1.2 });
  for (const wx of [-4.8, -1.6, 3.2]) {
    add(new THREE.BoxGeometry(1.4, 1.5, 0.12), blueM, house, [wx, 2.0, 0.01]);
    add(new THREE.BoxGeometry(1.2, 1.3, 0.05), glassM, house, [wx, 2.0, 0.06]);
    add(new THREE.BoxGeometry(0.06, 1.3, 0.08), blueM, house, [wx, 2.0, 0.08]);
    add(new THREE.BoxGeometry(1.2, 0.06, 0.08), blueM, house, [wx, 2.25, 0.08]);
  }
  add(new THREE.BoxGeometry(1.3, 2.4, 0.14), woodM, house, [0.8, 1.55, 0.02]);
  add(new THREE.BoxGeometry(0.05, 2.2, 0.06), std(0x3a2414, 0.6), house, [0.8, 1.55, 0.1]);
  // hanging lamp on ayvon (turns off in blackout)
  const lampM = std(0xfff2cc, 0.4, 0, { emissive: 0xffd28a, emissiveIntensity: 1.5 });
  const lamp = add(new THREE.SphereGeometry(0.13, 16, 12), lampM, house, [-0.6, 3.1, 1.2]); refs.lamps.push(lampM);
  add(new THREE.CylinderGeometry(0.005, 0.005, 0.5, 4), std(0x222222), house, [-0.6, 3.4, 1.2]);
  // kurpachas on the ayvon floor
  add(new RoundedBoxGeometry(2.4, 0.12, 0.8, 2, 0.05), std(0xffffff, 0.9, 0, { map: T.kurpacha }), house, [-3.2, 0.41, 0.3]);

  // perimeter walls (mud brick) + blue gate on right wall
  const wallM = std(0xffffff, 0.95, 0, { map: T.mudwall });
  add(new THREE.BoxGeometry(0.4, 2.4, 17), wallM, root, [-8.2, 1.2, 0.5]);
  add(new THREE.BoxGeometry(0.4, 2.4, 7.5), wallM, root, [8.2, 1.2, -4.25]);
  add(new THREE.BoxGeometry(0.4, 2.4, 6.5), wallM, root, [8.2, 1.2, 5.75]);
  add(new THREE.BoxGeometry(16.8, 2.4, 0.4), wallM, root, [0, 1.2, 9.0]);
  const gateM = std(0xffffff, 0.55, 0.2, { map: T.gate });
  add(new THREE.BoxGeometry(0.15, 2.6, 2.9), gateM, root, [8.2, 1.3, 1.0]);
  add(new THREE.BoxGeometry(0.5, 0.3, 3.4), std(0x1f6fc0, 0.5), root, [8.2, 2.75, 1.0]);

  // grape trellis (ishkom) over tapchan area (right-back)
  const trel = new THREE.Group(); trel.position.set(4.3, 0, -3.2); root.add(trel); refs.trellis = trel; // left posts kept clear of the portal spot
  const pipeM = std(0x6d6f73, 0.5, 0.7);
  for (const [x, z] of [[-2, -1.6], [2, -1.6], [-2, 1.6], [2, 1.6]]) add(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), pipeM, trel, [x, 1.4, z]);
  for (let i = -2; i <= 2; i += 0.5) add(new THREE.CylinderGeometry(0.02, 0.02, 3.4, 6), pipeM, trel, [i, 2.8, 0], [Math.PI / 2, 0, 0]);
  const vineM = std(0x4c8a2c, 0.85, 0, { flatShading: true });
  const rv = rng(41);
  for (let i = 0; i < 46; i++) {
    const v = add(new THREE.IcosahedronGeometry(0.32 + rv() * 0.2, 1), vineM, trel, [(rv() - 0.5) * 4.2, 2.85 + rv() * 0.18, (rv() - 0.5) * 3.4], [0, 0, 0], [1, 0.5, 1]);
    v.userData.ph = rv() * 6; refs.sways.push(v);
  }
  // grape bunches
  const grapeM = std(0x6b2d6e, 0.3);
  for (let i = 0; i < 10; i++) {
    const b = new THREE.Group(); b.position.set((rv() - 0.5) * 3.6, 2.55, (rv() - 0.5) * 3); trel.add(b);
    for (let k = 0; k < 9; k++) add(new THREE.SphereGeometry(0.04, 8, 6), grapeM, b, [(rv() - 0.5) * 0.12, -k * 0.035, (rv() - 0.5) * 0.12]);
  }
  // tapchan (so'ri) under the trellis
  const tap = new THREE.Group(); tap.position.set(3.6, 0, -3.2); root.add(tap);
  add(new THREE.BoxGeometry(2.4, 0.1, 2.0), woodM, tap, [0, 0.55, 0]);
  for (const [x, z] of [[-1.1, -0.9], [1.1, -0.9], [-1.1, 0.9], [1.1, 0.9]]) add(new THREE.BoxGeometry(0.1, 0.55, 0.1), woodM, tap, [x, 0.27, z]);
  for (const [x, z, w, d] of [[0, -0.95, 2.4, 0.06], [-1.17, 0, 0.06, 2.0], [1.17, 0, 0.06, 2.0]]) add(new THREE.BoxGeometry(w, 0.35, d), woodM, tap, [x, 0.78, z]);
  add(new RoundedBoxGeometry(2.2, 0.1, 1.8, 2, 0.04), std(0xffffff, 0.9, 0, { map: T.kurpacha }), tap, [0, 0.64, 0]);
  add(new RoundedBoxGeometry(0.9, 0.06, 0.6, 2, 0.02), std(0x8a5a2e, 0.6), tap, [0, 0.83, 0]); // xontaxta top
  for (const [x, z] of [[-0.4, -0.25], [0.4, -0.25], [-0.4, 0.25], [0.4, 0.25]]) add(new THREE.BoxGeometry(0.05, 0.15, 0.05), std(0x8a5a2e, 0.6), tap, [x, 0.73, z]);
  for (const [x, z, ry] of [[-0.85, -0.7, 0.3], [0.85, -0.7, -0.3]]) add(new RoundedBoxGeometry(0.55, 0.35, 0.2, 3, 0.08), std(0xb3122e, 0.8), tap, [x, 0.85, z], [0, ry, 0]);
  add(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 32), std(0xffffff, 0.8, 0, { map: T.non }), tap, [0.15, 0.875, 0.05]);

  // ── foreground set: Ali's chair, small table, choynak, piyolas, non ──
  const set = new THREE.Group(); root.add(set); refs.set = set;
  const chair = new THREE.Group(); chair.position.set(0, 0, 0); set.add(chair); refs.chair = chair;
  const chairM = std(0xffffff, 0.7, 0, { map: T.wood });
  add(new RoundedBoxGeometry(0.62, 0.08, 0.58, 2, 0.03), chairM, chair, [0, 0.46, 0]);
  add(new RoundedBoxGeometry(0.58, 0.12, 0.54, 3, 0.05), std(0xffffff, 0.9, 0, { map: T.kurpacha }), chair, [0, 0.53, 0.01]);
  for (const [x, z] of [[-0.27, -0.25], [0.27, -0.25], [-0.27, 0.25], [0.27, 0.25]]) add(new THREE.CylinderGeometry(0.03, 0.028, 0.46, 8), chairM, chair, [x, 0.23, z]);
  add(new RoundedBoxGeometry(0.62, 0.55, 0.07, 2, 0.03), chairM, chair, [0, 0.82, -0.28], [-0.12, 0, 0]);
  add(new RoundedBoxGeometry(0.55, 0.42, 0.1, 3, 0.05), std(0xb3122e, 0.85), chair, [0, 0.82, -0.22], [-0.12, 0, 0]);

  const table = new THREE.Group(); table.position.set(0.72, 0, 0.18); set.add(table); refs.table = table;
  add(new THREE.CylinderGeometry(0.34, 0.34, 0.045, 32), chairM, table, [0, 0.58, 0]);
  add(new THREE.CylinderGeometry(0.035, 0.05, 0.56, 10), chairM, table, [0, 0.29, 0]);
  add(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 20), chairM, table, [0, 0.015, 0]);
  const porc = std(0xffffff, 0.2, 0, { map: T.paxta });
  // choynak
  const tp = new THREE.Group(); tp.position.set(0.08, 0.6, -0.1); table.add(tp); refs.teapot = tp;
  add(new THREE.SphereGeometry(0.1, 32, 20), porc, tp, [0, 0.085, 0], [0, 0, 0], [1, 0.85, 1]);
  add(new THREE.CylinderGeometry(0.05, 0.07, 0.04, 24), porc, tp, [0, 0.17, 0]);
  add(new THREE.SphereGeometry(0.025, 12, 8), std(0xc9a03a, 0.3, 0.6), tp, [0, 0.2, 0]);
  add(new THREE.CylinderGeometry(0.012, 0.022, 0.12, 10), porc, tp, [0.12, 0.12, 0], [0, 0, -0.9]);
  add(new THREE.TorusGeometry(0.05, 0.012, 8, 20, Math.PI), porc, tp, [-0.1, 0.1, 0], [0, 0, Math.PI / 2]);
  // piyolas
  const cupGeo = new THREE.CylinderGeometry(0.048, 0.03, 0.055, 24, 1, true);
  const teaM = std(0x9a4b12, 0.15, 0, { emissive: 0x1a0800 });
  function makeCup() {
    const c = new THREE.Group();
    add(cupGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, map: T.paxta, side: THREE.DoubleSide }), c, [0, 0.028, 0]);
    add(new THREE.CircleGeometry(0.03, 16), porc, c, [0, 0.002, 0], [-Math.PI / 2, 0, 0]);
    add(new THREE.CircleGeometry(0.043, 20), teaM, c, [0, 0.042, 0], [-Math.PI / 2, 0, 0]);
    return c;
  }
  const cup2 = makeCup(); cup2.position.set(-0.14, 0.6, 0.06); table.add(cup2);
  const cup = makeCup(); set.add(cup); refs.cup = cup; // Ali's cup – parented each frame by the timeline
  const non = add(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 32), std(0xffffff, 0.8, 0, { map: T.non }), table, [0.02, 0.61, 0.14]);
  non.rotation.y = 0.4;
  // cup shards (hidden until the break)
  refs.shards = [];
  const rs = rng(51);
  for (let i = 0; i < 9; i++) {
    const s = add(new THREE.TetrahedronGeometry(0.012 + rs() * 0.01), porc, set, [0, -5, 0]);
    s.userData.v = new THREE.Vector3((rs() - 0.5) * 2.2, 1 + rs() * 1.5, (rs() - 0.5) * 2.2); s.userData.spin = (rs() - 0.5) * 20;
    refs.shards.push(s);
  }
  const spill = add(new THREE.CircleGeometry(0.22, 24), new THREE.MeshStandardMaterial({ color: 0x6b3510, roughness: 0.05, transparent: true, opacity: 0.85 }), set, [0, 0.004, 0], [-Math.PI / 2, 0, 0], [1, 1, 1], false);
  spill.visible = false; refs.spill = spill;

  // trees around the courtyard and outside
  for (const [x, z, s, k, seed] of [[-6.3, -5.8, 1.15, 'round', 1], [6.6, -6.6, 1.0, 'round', 2], [-6.6, 4.5, 1.05, 'round', 3], [6.4, 6.8, 0.95, 'round', 4],
    [-11, -12, 1.6, 'poplar', 5], [-13, -10, 1.5, 'poplar', 6], [12, -13, 1.6, 'poplar', 7], [14, -9, 1.4, 'poplar', 8], [-12, 10, 1.4, 'round', 9], [13, 11, 1.5, 'poplar', 10],
    [-20, -25, 1.8, 'poplar', 11], [22, -28, 1.7, 'poplar', 12], [-25, 5, 1.6, 'round', 13], [24, 3, 1.7, 'round', 14]]) {
    const t = makeTree(root, x, z, s, seed, k); refs.trees.push(t);
  }
  // neighbouring houses (simple)
  const nb = rng(61);
  for (const [x, z] of [[-18, -12], [18, -14], [-16, 14], [17, 15], [0, -22], [-30, -6], [30, -2], [6, 24], [-8, 26]]) {
    const w = 6 + nb() * 4, d = 5 + nb() * 3;
    add(new THREE.BoxGeometry(w, 3.2, d), std(0xe4d2b0, 0.95, 0, { map: T.plaster }), root, [x, 1.6, z]);
    add(new THREE.BoxGeometry(w + 0.6, 0.15, d + 0.6), std(0x9aa3ab, 0.5, 0.5), root, [x, 3.3, z], [0.08, 0, 0]);
  }
  // distant mountains (Hisor range behind Denov)
  const mtM = std(0x7c8aa6, 1, 0, { flatShading: true }), snowM = std(0xf4f6ff, 0.8, 0, { flatShading: true });
  const rm = rng(71);
  for (let i = 0; i < 16; i++) {
    const a = -1.2 + i * 0.16 + (rm() - 0.5) * 0.06, d = 150 + rm() * 40, h = 25 + rm() * 35;
    const x = Math.sin(a) * d, z = -Math.cos(a) * d;
    add(new THREE.ConeGeometry(28 + rm() * 18, h, 6 + Math.floor(rm() * 3)), mtM, root, [x, h / 2 - 2, z], [0, rm() * 3, 0], [1, 1, 1], false);
    if (h > 42) add(new THREE.ConeGeometry((28) * 0.32, h * 0.3, 6), snowM, root, [x, h - 2 - h * 0.15, z], [0, rm() * 3, 0], [1, 1, 1], false);
  }
  // clouds
  const cloudM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffeedd, emissiveIntensity: 0.25 });
  refs.clouds = [];
  for (let i = 0; i < 7; i++) {
    const c = new THREE.Group(); c.position.set(-80 + i * 28 + rm() * 10, 45 + rm() * 20, -90 - rm() * 40); root.add(c);
    for (let k = 0; k < 5; k++) add(new THREE.SphereGeometry(5 + rm() * 4, 12, 8), cloudM, c, [k * 5 - 10, rm() * 3, rm() * 3], [0, 0, 0], [1, 0.6, 1], false);
    refs.clouds.push(c);
  }
  refs.cloudM = cloudM;

  // wind animation (trees sway, plants sway); amount 0 freezes the world
  refs.wind = (t, amount) => {
    for (const tr of refs.trees) {
      const c = tr.userData.crown, s = tr.userData.seed;
      c.rotation.z = Math.sin(t * 1.1 + s) * 0.025 * amount + noise(t * 0.7 + s * 3) * 0.02 * amount;
      c.rotation.x = Math.sin(t * 0.8 + s * 2) * 0.02 * amount;
    }
    for (const p of refs.sways) p.rotation.z = Math.sin(t * 1.7 + p.userData.ph) * 0.05 * amount;
    refs.clouds.forEach((c, i) => { c.position.x += 0; c.userData.bx ??= c.position.x; c.position.x = c.userData.bx + t * 0.4 * amount; });
  };
  refs.T = T;
  return { root, refs, T };
}
