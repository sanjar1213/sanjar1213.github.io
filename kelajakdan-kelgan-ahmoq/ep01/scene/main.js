// Episode renderer entry: builds the world once, exposes window.renderAt(t) -> canvas.
import * as THREE from 'three';
import { createStage, W, H } from './stage.js';
import { makeAli, makeBolt } from './characters.js';
import { makeWorld } from './world.js';
import { makeLights } from './lights.js';
import { makeStreak, makeBursts, makeSmoke, makePod, makeLaser, makeHoloEarth, makeHoloWarning, makePhone, makePortal } from './fx.js';
import { makeTimeline, setEnvelopes } from './timeline.js';
import { clamp, invLerp, smooth, backOut, win, lerp } from './lib.js';

const st = createStage();
const { scene, camera, renderer } = st;
const world = makeWorld(); scene.add(world.root);
const L = makeLights(scene, renderer, world.refs.sky);
const ali = makeAli(); scene.add(ali.root);
const bolt = makeBolt(); scene.add(bolt.root);
// the future-Ali silhouette: same model, all-black
const silhouette = makeAli();
const silM = new THREE.MeshBasicMaterial({ color: 0x000000 });
const silFrom = new THREE.Color(0.72, 0.84, 1.0), silTo = new THREE.Color(0, 0, 0);
silhouette.root.traverse((o) => { if (o.isMesh) { o.material = silM; o.castShadow = false; } });
silhouette.setOpacity = (k) => { silM.color.copy(silFrom).lerp(silTo, Math.min(1, k * 1.25)); };
silhouette.root.visible = false; scene.add(silhouette.root);

const soft = world.T.soft;
const fx = {
  streak: makeStreak(scene, soft), bursts: makeBursts(scene), smoke: makeSmoke(scene, soft), pod: makePod(scene),
  laser: makeLaser(scene), holoEarth: makeHoloEarth(scene), holoWarn: makeHoloWarning(scene), phone: makePhone(), portal: makePortal(scene),
};
scene.add(fx.phone.group);

try { const r = await fetch('./audio/env.json'); if (r.ok) setEnvelopes(await r.json()); } catch (e) { /* no envelopes yet */ }
const tl = makeTimeline({ scene, camera, ali, bolt, silhouette, world, L, fx, stage: st });

// ── HUD: title card + ending card ──
function drawHud(g, t) {
  // title slam 7.0–9.7
  const tk = win(t, 7.0, 9.7, 0.35);
  if (tk > 0) {
    const s = backOut(clamp(invLerp(7.0, 7.45, t)));
    g.save();
    g.fillStyle = `rgba(0,0,0,${0.35 * tk})`; g.fillRect(0, 0, W, H);
    g.translate(W / 2, H * 0.4); g.scale(s, s); g.globalAlpha = tk;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '400 150px "Russo One"';
    g.lineWidth = 16; g.strokeStyle = '#0b2a5c'; g.lineJoin = 'round';
    const grad = g.createLinearGradient(0, -230, 0, 60); grad.addColorStop(0, '#fff6c8'); grad.addColorStop(1, '#ffb020');
    for (const [txt, y] of [['KELAJAKDAN', -190], ['KELGAN', -30], ['AHMOQ', 130]]) {
      g.shadowColor = 'rgba(40,160,255,0.9)'; g.shadowBlur = 40; g.strokeText(txt, 0, y); g.shadowBlur = 0;
      g.fillStyle = grad; g.fillText(txt, 0, y);
    }
    const sub = clamp(invLerp(7.5, 7.9, t));
    g.globalAlpha = tk * sub;
    g.fillStyle = '#41c8ff'; g.fillRect(-300, 235, 600, 6);
    g.font = '900 58px Nunito'; g.fillStyle = '#ffffff'; g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 12;
    g.fillText('01-QISM', 0, 305);
    g.font = '900 64px Nunito'; g.fillStyle = '#41c8ff';
    g.fillText('KUTILMAGAN MEHMON', 0, 385);
    g.restore();
  }
  // ending card
  if (t >= 118.4) {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const k = clamp(invLerp(118.75, 119.1, t));
    if (k > 0) {
      g.save(); g.globalAlpha = k; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '400 92px "Russo One"'; g.fillStyle = '#ffffff'; g.shadowColor = 'rgba(255,30,20,0.9)'; g.shadowBlur = 30;
      const dots = '.'.repeat(Math.min(3, Math.floor((t - 118.75) / 0.25)));
      g.fillText('2-QISMDA', W / 2, H / 2 - 60);
      g.fillText('DAVOM ETADI' + dots, W / 2 + (dots.length - 3) * 0, H / 2 + 60);
      g.restore();
    }
  }
}

window.renderAt = (tReal) => {
  const { t } = tl.update(tReal); // story time
  return st.frame((g) => drawHud(g, t));
};
// framing probe for tooling: projected head/hip positions + camera distance
window.probe = (tReal) => {
  const { t } = tl.update(tReal);
  camera.updateMatrixWorld();
  const out = { t: +t.toFixed(2), cam: camera.position.toArray().map((v) => +v.toFixed(2)) };
  const v = new THREE.Vector3();
  const pr = (name, obj) => {
    if (!obj || !obj.visible) return;
    obj.getWorldPosition(v); out[name + 'W'] = v.toArray().map((a) => +a.toFixed(2)); const d = v.distanceTo(camera.position); v.project(camera);
    out[name] = [+v.x.toFixed(2), +v.y.toFixed(2), +d.toFixed(2), v.z < 1 ? 'front' : 'behind'];
  };
  pr('aliHead', ali.head); pr('aliRoot', ali.root); pr('boltHead', bolt.head); pr('boltRoot', bolt.root);
  if (silhouette.root.visible) pr('silHead', silhouette.head);
  pr('phone', fx.phone.group);
  return out;
};
window.__scene = scene;
window.ready = true;
