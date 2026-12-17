// Effects: falling streak, bursts (dirt/leaves/sparks), smoke, escape pod, laser scan, holograms, phone, portal.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, clamp, lerp, smooth, invLerp, canvasTex } from './lib.js';

const add = (geo, mat, parent, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
};
const additive = (color, opacity = 1, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...extra });
const G = 9.8;

// ───────── falling glowing object ─────────
export function makeStreak(scene, softTex) {
  const g = new THREE.Group(); scene.add(g);
  const core = add(new THREE.SphereGeometry(0.35, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.2, 3.5), toneMapped: false }), g);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x66bbff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.scale.setScalar(4); g.add(halo);
  const trail = add(new THREE.ConeGeometry(0.33, 6, 24, 1, true), additive(0x6fd0ff, 0.55), g, [0, 3, 0]);
  const trail2 = add(new THREE.ConeGeometry(0.55, 9, 24, 1, true), additive(0xff9a40, 0.25), g, [0, 4.5, 0]);
  const light = new THREE.PointLight(0x88ccff, 0, 40, 1.5); g.add(light);
  g.visible = false;
  return {
    group: g,
    set(pos, vel, on, size = 1) {
      g.visible = on; if (!on) { light.intensity = 0; return; }
      g.position.copy(pos);
      const d = vel.clone().normalize();
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d); // cone tip points along motion, trail behind
      g.scale.setScalar(size); light.intensity = 60 * size;
    },
  };
}

// ───────── particle bursts (deterministic ballistic) ─────────
export function makeBursts(scene) {
  const MAX = 420;
  const dirtM = new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 1, flatShading: true });
  const leafM = new THREE.MeshStandardMaterial({ color: 0x4f8f2f, roughness: 0.8, side: THREE.DoubleSide });
  const sparkM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 1.2), toneMapped: false });
  const dirt = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.05), dirtM, MAX); dirt.castShadow = true;
  const leaf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.05), leafM, MAX);
  const spark = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.02, 0.12), sparkM, MAX);
  [dirt, leaf, spark].forEach((m) => { m.frustumCulled = false; scene.add(m); });
  const bursts = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  function define(t0, origin, opts) {
    const r = rng(opts.seed || 1);
    const parts = [];
    for (let i = 0; i < opts.count; i++) {
      const a = r() * Math.PI * 2, up = lerp(opts.upMin ?? 0.4, 1, r());
      const sp = (opts.speed || 6) * (0.4 + r() * 0.8);
      parts.push({ v: new THREE.Vector3(Math.cos(a) * (1 - up) * sp + (opts.bias?.[0] || 0), up * sp, Math.sin(a) * (1 - up) * sp + (opts.bias?.[2] || 0)), size: 0.5 + r() * 1.4, spin: (r() - 0.5) * 18, ph: r() * 6 });
    }
    bursts.push({ t0, origin: origin.clone(), type: opts.type, parts, drag: opts.type === 'leaf' ? 2.2 : 0.4, life: opts.life || 4 });
  }
  function update(t) {
    const counts = { dirt: 0, leaf: 0, spark: 0 }, meshes = { dirt, leaf, spark };
    for (const b of bursts) {
      const dt = t - b.t0; if (dt < 0 || dt > b.life) continue;
      for (const pt of b.parts) {
        const m = meshes[b.type], i = counts[b.type]++; if (i >= MAX) break;
        const k = b.drag, ek = (1 - Math.exp(-k * dt)) / k;
        p.set(b.origin.x + pt.v.x * ek, 0, b.origin.z + pt.v.z * ek);
        let y = b.origin.y + pt.v.y * ek - (b.type === 'leaf' ? 0.25 : 1) * G * (dt - ek) / k;
        if (b.type === 'leaf') { p.x += Math.sin(dt * 3 + pt.ph) * 0.15; }
        y = Math.max(y, 0.02); p.y = y;
        const grounded = y <= 0.021;
        e.set(grounded ? Math.PI / 2 : pt.spin * dt, grounded ? 0 : pt.spin * dt * 0.7, grounded ? pt.ph : 0); q.setFromEuler(e);
        const fade = b.type === 'spark' ? clamp(1 - dt / 0.8) : 1;
        s.setScalar(pt.size * fade);
        m4.compose(p, q, s); m.setMatrixAt(i, m4);
      }
    }
    for (const k in meshes) { const m = meshes[k]; m.count = counts[k]; m.instanceMatrix.needsUpdate = true; }
  }
  return { define, update };
}

// ───────── smoke puffs (sprites) ─────────
export function makeSmoke(scene, softTex) {
  const pool = [];
  for (let i = 0; i < 160; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 }));
    sp.visible = false; scene.add(sp); pool.push(sp);
  }
  const emitters = [];
  /** emit puffs: {t0, t1, rate, origin, spread, vel, grow, life, color, opacity, seed, additive} */
  function define(o) {
    const r = rng(o.seed || 3); const puffs = [];
    const n = Math.max(1, Math.round((o.t1 - o.t0) * o.rate));
    for (let i = 0; i < n; i++) puffs.push({ tb: o.t0 + (i / n) * (o.t1 - o.t0), off: new THREE.Vector3((r() - 0.5) * o.spread, (r() - 0.2) * o.spread * 0.4, (r() - 0.5) * o.spread), v: new THREE.Vector3((r() - 0.5) * o.vel[0] * 2, o.vel[1] * (0.6 + r() * 0.8), (r() - 0.5) * o.vel[2] * 2), s0: 0.5 + r() * 0.5, rot: r() * 6 });
    emitters.push({ ...o, puffs });
  }
  function update(t, follow) {
    let i = 0;
    for (const em of emitters) {
      const org = em.follow ? follow[em.follow] : em.origin;
      for (const pf of em.puffs) {
        const a = t - pf.tb; if (a < 0 || a > em.life || i >= pool.length) continue;
        const sp = pool[i++]; sp.visible = true;
        const k = a / em.life;
        sp.position.set(org.x + pf.off.x + pf.v.x * a, org.y + pf.off.y + pf.v.y * a, org.z + pf.off.z + pf.v.z * a);
        sp.scale.setScalar(pf.s0 * em.size * (0.4 + em.grow * Math.sqrt(k)));
        sp.material.color.set(em.color); sp.material.blending = em.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
        sp.material.opacity = (em.opacity ?? 0.7) * smooth(clamp(k * 6)) * (1 - smooth(k));
        sp.material.rotation = pf.rot + a * 0.3;
      }
    }
    for (; i < pool.length; i++) pool[i].visible = false;
  }
  return { define, update };
}

// ───────── escape pod ─────────
export function makePod(scene) {
  const g = new THREE.Group(); scene.add(g);
  const tilt = new THREE.Group(); g.add(tilt);
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xe9edf2, metalness: 0.6, roughness: 0.3, clearcoat: 0.8 });
  const scorch = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, metalness: 0.5, roughness: 0.6 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff7a1a, metalness: 0.3, roughness: 0.4 });
  const glow = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x3ab4ff, emissiveIntensity: 3 });
  // body: capsule lying on its back; hatch on the front (+z local)
  add(new THREE.CapsuleGeometry(0.75, 1.0, 12, 32), shell, tilt, [0, 0, 0], [Math.PI / 2, 0, 0]);
  add(new THREE.TorusGeometry(0.76, 0.06, 12, 48), orange, tilt, [0, 0, 0.45]);
  add(new THREE.TorusGeometry(0.76, 0.06, 12, 48), orange, tilt, [0, 0, -0.45]);
  add(new THREE.CylinderGeometry(0.5, 0.78, 0.4, 32), scorch, tilt, [0, 0, -1.1], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) { const a = i * 2.09; add(new THREE.BoxGeometry(0.06, 0.5, 0.6), scorch, tilt, [Math.cos(a) * 0.75, Math.sin(a) * 0.75, -0.9], [0, 0, a + Math.PI / 2]); }
  const thruster = add(new THREE.CircleGeometry(0.35, 32), glow.clone(), tilt, [0, 0, -1.31], [Math.PI, 0, 0]);
  // hatch: hinged on the top edge, faces up (+y) after the pod lands on its side
  const hinge = new THREE.Group(); hinge.position.set(0, 0.74, -0.3); tilt.add(hinge);
  const hatch = add(new THREE.SphereGeometry(0.62, 32, 16, 0, Math.PI * 2, 0, 0.75), shell, hinge, [0, -0.62 * Math.cos(0.75) - 0.06, 0.35], [0, 0, 0], [1, 0.35, 1.25]);
  const windowM = new THREE.MeshStandardMaterial({ color: 0x0a1a30, emissive: 0x2a8cff, emissiveIntensity: 1.2, roughness: 0.1 });
  add(new THREE.CircleGeometry(0.18, 32), windowM, hinge, [0, 0.05, 0.35], [-Math.PI / 2, 0, 0]);
  const innerLight = new THREE.PointLight(0x40b0ff, 0, 6, 1.6); innerLight.position.set(0, 0.6, 0); tilt.add(innerLight);
  const innerGlow = add(new THREE.SphereGeometry(0.62, 24, 16), additive(0x3aa0ff, 0), tilt, [0, 0.25, 0], [0, 0, 0], [0.9, 0.5, 1.2]);
  const stripes = [];
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; stripes.push(add(new THREE.SphereGeometry(0.035, 10, 8), glow.clone(), tilt, [Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.45])); }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return {
    group: g, tilt, hinge, innerLight, thruster,
    set({ pos, rotY = 0, pitch = 0, roll = 0, open = 0, flash = 0, t = 0, on = true, heat = 0, look = null }) {
      g.visible = on; g.position.copy(pos);
      if (look) { g.lookAt(look); tilt.rotation.set(0, 0, roll); } else { g.rotation.set(0, rotY, 0); tilt.rotation.set(pitch, 0, roll); }
      hinge.rotation.x = -open * 1.9;
      innerLight.intensity = 6 * open + flash * 12;
      innerLight.color.setHSL(0.58 + Math.sin(t * 9) * 0.04 * flash, 1, 0.6);
      innerGlow.material.opacity = 0.5 * open + flash * 0.4;
      thruster.material.emissive.setRGB(1, 0.5 + heat * 0.3, 0.2); thruster.material.emissiveIntensity = heat * 6;
      stripes.forEach((s, i) => { s.material.emissiveIntensity = 1 + 3 * (0.5 + 0.5 * Math.sin(t * 6 + i)); });
    },
  };
}

// ───────── laser scan (Bolt's eyes → target) ─────────
export function makeLaser(scene) {
  const g = new THREE.Group(); scene.add(g);
  const fanGeo = new THREE.BufferGeometry();
  fanGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
  const fan = new THREE.Mesh(fanGeo, additive(0x2aa8ff, 0.35)); g.add(fan); fan.frustumCulled = false;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.012, 8, 64), additive(0x6fd6ff, 1)); ring.rotation.x = Math.PI / 2; g.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 48), additive(0x2a90ff, 0.18)); disc.rotation.x = -Math.PI / 2; g.add(disc);
  const light = new THREE.PointLight(0x40b8ff, 0, 3, 1.5); g.add(light);
  g.visible = false;
  const pos = fanGeo.attributes.position;
  return {
    set(on, eye, center, h, width = 0.4, scale = 1) {
      g.visible = on; if (!on) { light.intensity = 0; return; }
      ring.position.set(center.x, h, center.z); disc.position.copy(ring.position); light.position.copy(ring.position);
      ring.scale.setScalar(scale); disc.scale.setScalar(scale);
      light.intensity = 3;
      // fan: eye → two points on the ring
      pos.setXYZ(0, eye.x, eye.y, eye.z);
      const d = new THREE.Vector3(center.x - eye.x, 0, center.z - eye.z).normalize();
      const side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(width * scale);
      pos.setXYZ(1, center.x + side.x, h, center.z + side.z); pos.setXYZ(2, center.x - side.x, h, center.z - side.z);
      pos.needsUpdate = true; fanGeo.computeBoundingSphere();
    },
  };
}

// ───────── hologram helpers ─────────
function labelTex(text, color, w = 512, h = 160, font = '900 110px Nunito') {
  return canvasTex(w, h, (g) => { g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = color; g.shadowBlur = 20; g.fillStyle = color; g.fillText(text, w / 2, h / 2 + 6); });
}
export function makeHoloEarth(scene) {
  const g = new THREE.Group(); scene.add(g);
  const cone = add(new THREE.ConeGeometry(0.62, 1.0, 40, 1, true), additive(0x2aa8ff, 0.12), g, [0, -0.5, 0], [Math.PI, 0, 0]);
  cone.castShadow = false;
  const earth = new THREE.Group(); g.add(earth);
  const wire = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16), additive(0x47c3ff, 0.5, { wireframe: true })); earth.add(wire);
  const inner = new THREE.Mesh(new THREE.SphereGeometry(0.32, 32, 24), additive(0x1060ff, 0.18)); earth.add(inner);
  // "continents" patches and red crack/fire spots = destroyed planet
  const r = rng(91);
  const contM = additive(0x7fe0ff, 0.55), fireM = additive(0xff4422, 0.95);
  for (let i = 0; i < 16; i++) {
    const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    const c = add(new THREE.CircleGeometry(0.04 + r() * 0.06, 6), i % 3 ? contM : fireM, earth, v.clone().multiplyScalar(0.335).toArray());
    c.lookAt(v.clone().multiplyScalar(2)); c.castShadow = false;
  }
  // broken-off chunks drifting away
  const chunks = [];
  for (let i = 0; i < 7; i++) {
    const v = new THREE.Vector3(r() - 0.5, r() - 0.3, r() - 0.5).normalize();
    const c = add(new THREE.TetrahedronGeometry(0.04 + r() * 0.04), additive(i % 2 ? 0xff5533 : 0x5fd0ff, 0.8, { wireframe: false }), g, [0, 0, 0]);
    c.userData.v = v; c.castShadow = false; chunks.push(c);
  }
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.16), new THREE.MeshBasicMaterial({ map: labelTex('2050', '#7fe3ff'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  label.position.set(0, 0.52, 0); g.add(label);
  const ring = add(new THREE.TorusGeometry(0.5, 0.006, 6, 64), additive(0x47c3ff, 0.7), g, [0, 0, 0], [Math.PI / 2 - 0.2, 0, 0]); ring.castShadow = false;
  const light = new THREE.PointLight(0x40a8ff, 0, 4, 1.5); g.add(light);
  g.visible = false;
  return {
    group: g, label,
    set(on, pos, t, k = 1, camPos) {
      g.visible = on && k > 0.01; if (!g.visible) { light.intensity = 0; return; }
      g.position.copy(pos); g.scale.setScalar(0.2 + 0.8 * k);
      earth.rotation.y = t * 0.6; ring.rotation.z = t * 0.5;
      const flick = 0.85 + 0.15 * Math.sin(t * 37) * Math.sin(t * 13);
      [wire, inner].forEach((m) => (m.material.opacity = (m === wire ? 0.5 : 0.18) * flick * k));
      chunks.forEach((c, i) => { const d = 0.38 + ((t * 0.12 + i * 0.13) % 0.35); c.position.copy(c.userData.v).multiplyScalar(d); c.rotation.set(t * 2 + i, t * 1.3, 0); });
      if (camPos) label.lookAt(camPos);
      light.intensity = 2.5 * k;
    },
  };
}
export function makeHoloWarning(scene) {
  const tex = canvasTex(512, 512, (g) => {
    g.strokeStyle = '#ff2a1a'; g.lineWidth = 22; g.lineJoin = 'round'; g.shadowColor = '#ff2a1a'; g.shadowBlur = 25;
    g.beginPath(); g.moveTo(256, 40); g.lineTo(470, 400); g.lineTo(42, 400); g.closePath(); g.stroke();
    g.fillStyle = '#ff3a2a'; g.font = '900 230px Nunito'; g.textAlign = 'center'; g.fillText('!', 256, 360);
    g.font = '900 86px Nunito'; g.fillText('XAVF', 256, 495);
  });
  const g = new THREE.Group(); scene.add(g);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, color: new THREE.Color(2.2, 2.2, 2.2) }));
  g.add(plane);
  const beam = add(new THREE.ConeGeometry(0.18, 0.35, 32, 1, true), additive(0xff3020, 0.15), g, [0, -0.25, 0], [Math.PI, 0, 0]); beam.castShadow = false;
  const light = new THREE.PointLight(0xff3020, 0, 3, 1.5); g.add(light);
  g.visible = false;
  return {
    set(on, pos, t, k, camPos) {
      g.visible = on && k > 0.01; if (!g.visible) { light.intensity = 0; return; }
      g.position.copy(pos); if (camPos) { plane.lookAt(camPos); }
      const fl = (Math.sin(t * 22) > -0.6 ? 1 : 0.4) * k;
      plane.material.opacity = fl; plane.scale.setScalar(0.3 + 0.7 * k + Math.sin(t * 8) * 0.03);
      light.intensity = 3 * k;
    },
  };
}

// ───────── smartphone with live screen ─────────
export function makePhone() {
  const g = new THREE.Group();
  const body = add(new RoundedBoxGeometry(0.075, 0.155, 0.009, 4, 0.004), new THREE.MeshPhysicalMaterial({ color: 0x111317, metalness: 0.6, roughness: 0.25, clearcoat: 1 }), g);
  const cvs = document.createElement('canvas'); cvs.width = 432; cvs.height = 900;
  const ctx = cvs.getContext('2d');
  const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const screenM = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(1, 1, 1) });
  const screen = add(new THREE.PlaneGeometry(0.068, 0.145), screenM, g, [0, 0, 0.0047]); screen.castShadow = false;
  const light = new THREE.PointLight(0x9ecbff, 0, 1.2, 2); light.position.z = 0.08; g.add(light);
  let lastKey = '';
  const W = cvs.width, H = cvs.height;
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function statusBar(battery, dark = true) {
    ctx.fillStyle = dark ? '#fff' : '#111'; ctx.font = '800 26px Nunito'; ctx.textAlign = 'left'; ctx.fillText('16:47', 28, 44);
    ctx.textAlign = 'right'; ctx.fillText(battery + '%', W - 84, 44);
    ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 3; rr(W - 74, 22, 46, 24, 5); ctx.stroke();
    ctx.fillStyle = battery < 10 ? '#ff3b30' : '#34c759'; ctx.fillRect(W - 70, 26, Math.max(3, 38 * battery / 100), 16);
  }
  /** state: {mode:'feed'|'countdown'|'message'|'glitch'|'off', scroll, battery, n, t, flash} */
  function draw(s) {
    const key = JSON.stringify([s.mode, Math.round((s.scroll || 0) * 20), s.battery, s.n, s.mode === 'glitch' || s.mode === 'countdown' || s.mode === 'message' ? Math.round(s.t * 15) : 0, s.flash ? Math.round(s.flash * 10) : 0]);
    if (key === lastKey) return; lastKey = key;
    ctx.save();
    if (s.mode === 'off') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
    else if (s.mode === 'feed') {
      ctx.fillStyle = '#0f1115'; ctx.fillRect(0, 0, W, H);
      const off = -(s.scroll || 0) * 520;
      const cols = [['#ff7a59', '#ffd166'], ['#3a86ff', '#8338ec'], ['#06d6a0', '#118ab2'], ['#ef476f', '#ffd166'], ['#8ac926', '#1982c4'], ['#ff595e', '#6a4c93']];
      for (let i = 0; i < 12; i++) {
        const y = 90 + i * 520 + off; if (y > H || y < -520) continue;
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(52, y + 30, 22, 0, 7); ctx.fill();
        ctx.fillStyle = '#2b2f36'; rr(88, y + 16, 160, 26, 13); ctx.fill();
        const gr = ctx.createLinearGradient(0, y + 70, W, y + 420); gr.addColorStop(0, cols[i % 6][0]); gr.addColorStop(1, cols[i % 6][1]);
        ctx.fillStyle = gr; rr(16, y + 66, W - 32, 360, 18); ctx.fill();
        // simple pictogram: cat / plov / car silhouettes as circles
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(W / 2, y + 250, 80, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(36 + k * 56, y + 460, 14, 0, 7); ctx.fill(); }
      }
      statusBar(s.battery ?? 41);
    } else if (s.mode === 'countdown') {
      const pulse = s.flash || 0;
      ctx.fillStyle = `rgb(${10 + pulse * 120},${8},${18})`; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#ff2a2a'; ctx.lineWidth = 10; rr(24, 260, W - 48, 300, 26); ctx.stroke();
      ctx.fillStyle = '#ff3b30'; ctx.font = '900 150px Nunito'; ctx.textAlign = 'center'; ctx.shadowColor = '#ff2020'; ctx.shadowBlur = 30;
      ctx.fillText('00:' + String(s.n).padStart(2, '0'), W / 2, 465);
      statusBar(s.battery ?? 3);
    } else if (s.mode === 'message') {
      ctx.fillStyle = '#05070c'; ctx.fillRect(0, 0, W, H);
      const lines = ['ALI,', 'SEN BU', 'DUNYODA', 'BO‘LMASLIGING', 'KERAK.'];
      const shown = Math.floor(s.t * 22);
      ctx.font = '900 52px Nunito'; ctx.textAlign = 'center'; ctx.fillStyle = '#e9f4ff'; ctx.shadowColor = '#3aa0ff'; ctx.shadowBlur = 18;
      let c = 0;
      lines.forEach((ln, i) => { const part = ln.slice(0, Math.max(0, shown - c)); c += ln.length; ctx.fillText(part, W / 2, 330 + i * 70); });
      if (Math.floor(s.t * 3) % 2 === 0) { ctx.fillStyle = '#3aa0ff'; ctx.fillRect(W / 2 - 3, 690, 6, 40); }
    } else if (s.mode === 'glitch') {
      const r = rng(Math.floor(s.t * 30) + 5);
      ctx.fillStyle = '#04101f'; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 26; i++) { ctx.fillStyle = `rgba(${40 + r() * 80},${150 + r() * 100},255,${0.3 + r() * 0.7})`; ctx.fillRect(0, r() * H, W, 4 + r() * 50); }
      ctx.fillStyle = '#bfe6ff'; ctx.font = '900 70px Nunito'; ctx.textAlign = 'center'; ctx.fillText('??????', W / 2 + (r() - 0.5) * 30, H / 2);
    }
    ctx.restore();
    tex.needsUpdate = true;
  }
  return {
    group: g, draw, light, screenM,
    glow(k, color = 0x9ecbff) { light.intensity = k; light.color.set(color); },
  };
}

// ───────── portal ─────────
export function makePortal(scene) {
  const g = new THREE.Group(); scene.add(g);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { t: { value: 0 }, k: { value: 0 }, open: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `uniform float t, k, open; varying vec2 vUv;
      void main(){
        vec2 p = vUv*2.0-1.0; float r = length(p); float a = atan(p.y,p.x);
        float sw = sin(a*5.0 + r*14.0 - t*5.0)*0.5+0.5;
        float sw2 = sin(a*3.0 - r*9.0 + t*3.3)*0.5+0.5;
        float edge = smoothstep(1.0, 0.82, r);
        vec3 c = mix(vec3(0.05,0.25,1.0), vec3(0.4,0.85,1.0), sw*sw2);
        float rim = smoothstep(0.7, 0.98, r) * edge;
        float core = 1.0 - smoothstep(0.0, 0.55 + open*0.3, r);
        vec3 col = c * (0.9 + rim*3.0) + vec3(0.7,0.9,1.0) * core * (0.45 + open*0.55);
        float alpha = edge * k * (0.55 + 0.45*sw + rim);
        gl_FragColor = vec4(col * 1.8, alpha);
      }`,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), mat); g.add(disc);
  const ring = add(new THREE.TorusGeometry(1.0, 0.035, 12, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 2.5, 4), toneMapped: false }), g); ring.castShadow = false;
  const light = new THREE.PointLight(0x3a8cff, 0, 14, 1.2); light.position.z = 0.6; g.add(light);
  // orbiting sparks
  const sparks = [];
  const sM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 3, 4), toneMapped: false });
  for (let i = 0; i < 40; i++) { const s = add(new THREE.SphereGeometry(0.012, 6, 4), sM, g); s.castShadow = false; s.userData.ph = i * 0.61; s.userData.r = 0.95 + (i % 5) * 0.06; sparks.push(s); }
  g.visible = false;
  return {
    group: g,
    set(on, pos, radius, t, k, open = 0, camPos) {
      g.visible = on && k > 0.01; if (!g.visible) { light.intensity = 0; return; }
      g.position.copy(pos); g.scale.setScalar(radius);
      if (camPos) { const c = camPos.clone(); c.y = pos.y; g.lookAt(c); }
      mat.uniforms.t.value = t; mat.uniforms.k.value = k; mat.uniforms.open.value = open;
      ring.scale.setScalar(1 + Math.sin(t * 7) * 0.01);
      light.intensity = (4 + open * 4) * k;
      sparks.forEach((s) => { const a = s.userData.ph + t * 2.2; s.position.set(Math.cos(a) * s.userData.r, Math.sin(a) * s.userData.r, 0.05 + Math.sin(a * 3) * 0.05); });
    },
  };
}
