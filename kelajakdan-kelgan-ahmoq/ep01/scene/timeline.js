// EPISODE 01 — "KUTILMAGAN MEHMON". Everything that happens, as a pure function of time t (seconds, 0..120).
import * as THREE from 'three';
import { clamp, lerp, invLerp, smooth, smoother, easeIn, easeOut, easeInOut, backOut, elasticOut, win, track, noise, fbm, rng, DEG, v3 } from './lib.js';
import { CUES } from './cues.js';

// ── blocking ──
export const CHAIR = [0.9, 0, 0.2];
export const TABLE = [1.75, 0, -0.25];
export const POD = new THREE.Vector3(-3.15, 0.62, -2.15);
const POD_ROTY = 0.95, POD_PITCH = 0.16, POD_ROLL = 0.12;
const ALI_STAND = [1.05, 0, 0.85];
const ALI_HIDE = [1.5, 0, 0.62];
const ALI_TALK = [1.35, 0, 0.78];
const BOLT_SPOT = [-0.35, 0, 0.55];
const PHONE_GROUND = [0.3, 0.008, 1.3];
const PORTAL = [1.45, 0, -2.05];
const yawTo = (from, to) => Math.atan2(to[0] - from[0], to[2] - from[2]) / DEG;
const ALI_TO_BOLT = yawTo(ALI_TALK, BOLT_SPOT), BOLT_TO_ALI = yawTo(BOLT_SPOT, ALI_TALK);

// ── poses ──
const SIT = { hipY: -0.4, lgLx: 82, lgRx: 78, knL: 86, knR: 92, lgLz: 6, lgRz: 6, spX: -8, nkX: 8 };
const SIT_PHONE = { ...SIT, shRx: 38, shRz: 10, elR: 92, wrR: -20, shLx: 22, shLz: 12, elL: 70, nkX: 22, eyeY: -12 };
const STAND = {};
const CROUCH = { hipY: -0.46, lgLx: 95, lgRx: 70, knL: 130, knR: 120, spX: 30, nkX: -25, shLx: 60, elL: 70, shRx: 65, elR: 75, ftL: -30, ftR: -20 };
const SCARED_JUMP = { hipY: 0.45, lgLx: 60, lgRx: 35, knL: 100, knR: 80, shLx: 160, shLz: 30, elL: 10, shRx: 150, shRz: 35, elR: 20, spX: -12, nkX: -15, mouth: 1, eyeWide: 1, browUp: 1, squash: -0.6 };
const SHOUT = { shLx: 40, shLz: 55, elL: 40, shRx: 40, shRz: 55, elR: 40, spX: -6, nkX: -10, browUp: 0.6, browAng: 0.3, eyeWide: 0.5 };
const SHRUG = { shLx: 20, shLz: 35, elL: 95, shRx: 20, shRz: 35, elR: 95, nkZ: 10, browUp: 0.8, smile: 0.2 };
const ARMS_CROSS = { shLx: 45, shLz: 18, elL: 120, shRx: 50, shRz: 18, elR: 115, spX: -4 };
const HOLD_PHONE = { shRx: 55, shRz: 12, elR: 85, wrR: -30, nkX: 25, eyeY: -15 };
const FREEZE = { shLx: 15, shLz: 20, elL: 30, shRx: 55, shRz: 12, elR: 80, wrR: -30, spX: -4, eyeWide: 1, browUp: 1, smile: -0.6 };

const B_HERO = { spX: -10, shLz: 55, elL: 110, shLx: -10, shRz: 55, elR: 110, shRx: -10, lgLx: 8, lgRx: -8, nkX: -10 };
const B_POINT = { shRx: 80, shRz: 10, elR: 10, clawR: 0.1, spX: 4 };
const B_PROJECT = { shLx: 30, shLz: 40, elL: 60, shRx: 30, shRz: 40, elR: 60, spX: -8, nkX: -6 };

// walk cycles
function aliWalk(ph, amt = 1) {
  const s = Math.sin(ph), c = Math.cos(ph);
  return { lgLx: s * 28 * amt, lgRx: -s * 28 * amt, knL: Math.max(0, -c) * 45 * amt + 5, knR: Math.max(0, c) * 45 * amt + 5, shLx: -s * 22 * amt, shRx: s * 22 * amt, elL: 18, elR: 18, hipY: -Math.abs(c) * 0.03 * amt, spX: 4 * amt };
}
function boltWalk(ph, amt = 1, run = 0) {
  const s = Math.sin(ph), c = Math.cos(ph);
  const a = amt * (1 + run * 0.6);
  return { lgLx: s * 30 * a, lgRx: -s * 30 * a, knL: Math.max(0, -c) * 40 * a, knR: Math.max(0, c) * 40 * a, shLx: -s * 25 * a + run * 120, shRx: s * 25 * a + run * 120, shLz: 12 + run * 30, shRz: 12 + run * 30, elL: 20 + run * 30 * s, elR: 20 - run * 30 * s, bob: Math.abs(c) * 0.035 * a, spZ: s * 4 * a, spX: run * 12 };
}
const blinkAt = (t, seed) => { // deterministic periodic blinks
  const period = 3.1 + (seed % 3) * 0.6, ph = (t + seed * 1.37) % period;
  return ph < 0.14 ? Math.sin(ph / 0.14 * Math.PI) : 0;
};

// ── lip sync from voice envelopes + story/real time warp ──
// Animation is authored in "story time" (cue t values). Real voice clips are longer/shorter, so
// audio/env.json carries a piecewise-linear warp [[story, real], ...]; renderAt(real) -> story.
let ENV = null, WARP = [[0, 0], [120, 120]], REAL = 0;
export function setEnvelopes(e) { ENV = e; if (e && e._warp) WARP = e._warp; }
function mapPW(x, a, b) {
  for (let i = 1; i < WARP.length; i++) {
    const p = WARP[i - 1], q = WARP[i];
    if (x <= q[a] || i === WARP.length - 1) return p[b] + (q[b] - p[b]) * (x - p[a]) / ((q[a] - p[a]) || 1);
  }
  return x;
}
export const toStory = (r) => mapPW(r, 1, 0);
export const toReal = (s) => mapPW(s, 0, 1);
const realStart = (c) => (ENV && ENV[c.id]) ? ENV[c.id].start : c.t;
const realDur = (c) => (ENV && ENV[c.id]) ? ENV[c.id].dur : (c.est || 2.5);
function voiceLevel(_t, who) { // uses the real clock so mouths match the audio exactly
  let v = 0;
  for (const c of CUES) {
    if (c.who !== who) continue;
    const d = REAL - realStart(c); if (d < 0) continue;
    const env = ENV && ENV[c.id];
    if (env) { const i = Math.floor(d * env.fps); if (i < env.v.length) v = Math.max(v, env.v[i]); }
    else if (d < (c.est || 2.5)) v = Math.max(v, 0.35 + 0.35 * Math.abs(Math.sin(d * 13)) * (0.5 + 0.5 * Math.sin(d * 5.1)));
  }
  return v;
}
const cue = (id) => CUES.find((x) => x.id === id);
const cueT = (id) => toStory(realStart(cue(id)));
const cueEnd = (id) => { const c = cue(id); return toStory(realStart(c) + realDur(c)); };
const lineActive = (t, id, pad = 0) => t >= cueT(id) - pad && t <= cueEnd(id) + pad;

// ── camera shots ──
// each shot: [t0, t1, fn(lt, k) -> {p:[..], l:[..], fov, roll}]
const lp = (a, b, k) => a.map((x, i) => lerp(x, b[i], k));
const SHOTS = [
  // S01 — hook: aerial, streak falls, whip-zoom, roof pop, Ali
  [0, 2.55, (lt, k) => { const e = easeIn(k); return { p: lp([6, 46, 34], [1.5, 22, 14], smooth(k)), l: lp([0, 0, -3], [-2.6, 8, -7.5], e), fov: lerp(50, 22, e * e) }; }],
  [2.55, 3.6, (lt, k) => ({ p: lp([3.5, 3.2, 3.5], [3.1, 3.0, 3.0], k), l: [-2.4, 4.2, -6.8], fov: lerp(30, 26, k) })],
  [3.6, 7.0, (lt, k) => ({ p: lp([1.75, 1.0, 2.3], [1.6, 0.95, 2.0], smooth(k)), l: [0.85, 1.15, 0.15], fov: 38 })],
  // S02 — ordinary life: establishing (title), then slow push on Ali
  [7.0, 9.7, (lt, k) => ({ p: lp([-1.2, 2.6, 7.2], [-0.4, 2.0, 5.6], smooth(k)), l: lp([0.4, 1.0, -1.5], [0.7, 0.95, -0.5], smooth(k)), fov: 44 })],
  [9.7, 14.55, (lt, k) => ({ p: lp([1.25, 1.12, 2.65], [1.05, 1.08, 1.75], smooth(k)), l: [0.88, 1.02, 0.25], fov: 36 })],
  // S03 — the crash
  [14.55, 15.8, (lt, k) => ({ p: [3.4, 1.35, 3.6], l: [-1.6, 1.4, -1.9], fov: 46 })],
  [15.8, 16.32, (lt, k) => ({ p: [1.7, 1.45, 3.9], l: [1.0, 1.45, 0.7], fov: 46 })],
  [16.32, 16.85, (lt, k) => ({ p: lp([1.6, 0.18, 1.55], [1.55, 0.2, 1.5], k), l: [1.25, 0.05, 0.75], fov: 34 })],
  [16.85, 21.0, (lt, k) => ({ p: lp([2.75, 1.35, 2.55], [2.5, 1.4, 2.3], smooth(k)), l: lp([0.95, 1.45, 0.8], [0.95, 1.5, 0.8], k), fov: 42 })],
  // S04 — the mysterious pod
  [21.0, 24.3, (lt, k) => ({ p: lp([-0.4, 1.3, 1.0], [-1.6, 1.15, -0.6], smoother(k)), l: [-3.05, 1.0, -2.1], fov: 38 })],
  [24.3, 26.9, (lt, k) => ({ p: lp([0.0, 1.3, -0.8], [0.1, 1.27, -0.68], k), l: [1.45, 1.1, 0.6], fov: 40 })],
  [26.9, 28.0, (lt, k) => ({ p: [-0.6, 1.0, 1.6], l: [-2.9, 1.2, -2.0], fov: 42 })],
  // S05 — Bolt appears
  [28.0, 31.0, (lt, k) => ({ p: lp([-1.1, 0.5, 0.5], [-1.25, 0.55, 0.3], k), l: lp([-3.0, 1.55, -2.1], [-2.4, 1.2, -1.6], smooth(invLerp(0.75, 1, k))), fov: 44 })],
  [31.0, 34.0, (lt, k) => ({ p: lp([2.3, 1.35, 2.5], [2.05, 1.28, 2.2], smooth(k)), l: lp([-1.3, 0.75, -0.6], [-0.4, 0.85, 0.5], smooth(k)), fov: 40 })],
  [34.0, 36.0, (lt, k) => ({ p: lp([-0.15, 1.45, 1.15], [0.0, 1.45, 1.05], k), l: [1.35, 1.5, 0.78], fov: 34 })],
  // S06 — scan
  [36.0, 38.4, (lt, k) => ({ p: lp([3.05, 1.35, 3.15], [2.9, 1.3, 2.95], k), l: [0.5, 1.05, 0.65], fov: 48 })],
  [38.4, 41.3, (lt, k) => ({ p: lp([0.65, 1.0, 1.35], [0.55, 0.98, 1.25], k), l: [-0.35, 0.88, 0.55], fov: 34 })],
  [41.3, 43.6, (lt, k) => ({ p: lp([0.15, 1.6, 1.4], [0.3, 1.58, 1.3], k), l: [1.35, 1.55, 0.78], fov: 30 })],
  // S07 — future mission hologram
  [43.6, 47.4, (lt, k) => ({ p: lp([0.3, 1.15, 3.4], [0.3, 1.15, 3.0], smooth(k)), l: [0.05, 1.15, 0.6], fov: 46 })],
  [47.4, 50.3, (lt, k) => ({ p: lp([0.0, 1.55, 1.35], [0.1, 1.55, 1.25], k), l: [1.35, 1.55, 0.78], fov: 32 })],
  // S08 — robot's confidence
  [50.3, 52.6, (lt, k) => ({ p: lp([0.2, 0.25, 1.4], [0.15, 0.28, 1.25], smooth(k)), l: [-0.35, 0.95, 0.55], fov: 42, roll: lerp(-4, -2, k) })],
  [52.6, 54.6, (lt, k) => ({ p: [0.55, 1.0, 1.55], l: [-0.35, 0.95, 0.55], fov: 36 })],
  [54.6, 57.2, (lt, k) => ({ p: lp([0.15, 1.6, 1.4], [0.3, 1.58, 1.3], k), l: [1.35, 1.55, 0.78], fov: 30 })],
  // S09 — the device
  [57.2, 60.8, (lt, k) => ({ p: lp([-1.1, 0.7, 2.4], [-0.9, 0.6, 2.2], k), l: lp([-0.2, 0.6, 0.8], [0.25, 0.55, 1.15], smooth(k)), fov: 42 })],
  [60.8, 62.4, (lt, k) => ({ p: lp([0.95, 1.0, 2.05], [0.9, 0.98, 1.95], k), l: [0.14, 0.88, 1.15], fov: 40 })],
  [62.4, 64.4, (lt, k) => ({ p: lp([0.1, 1.55, 1.3], [0.2, 1.55, 1.25], k), l: [1.35, 1.5, 0.78], fov: 32 })],
  // S10 — the big discovery
  [64.4, 68.2, (lt, k) => ({ p: lp([0.9, 0.95, 2.05], [0.8, 0.95, 1.85], smooth(k)), l: [0.1, 0.92, 1.0], fov: 38 })],
  [68.2, 71.0, (lt, k) => ({ p: lp([0.2, 1.55, 1.6], [0.35, 1.55, 1.5], k), l: [1.35, 1.5, 0.78], fov: 32 })],
  // S11 — comedy action
  [71.0, 74.6, (lt, k) => ({ p: lp([0.15, 5.4, 5.7], [0.15, 5.2, 5.4], k), l: [-0.15, 0.4, 1.5], fov: 58 })],
  [74.6, 76.8, (lt, k) => { const b = boltRunPos(74.6 + lt); return { p: [b[0] + 1.0, 0.75, b[2] + 1.6], l: [b[0], 0.75, b[2]], fov: 40 }; }],
  [76.8, 78.0, (lt, k) => ({ p: lp([2.1, 1.55, 1.9], [2.0, 1.55, 1.8], k), l: [1.35, 1.5, 0.78], fov: 34 })],
  // S12 — a strange signal
  [78.0, 80.6, (lt, k) => ({ p: lp([1.95, 1.4, -0.65], [1.88, 1.38, -0.5], k), l: [1.35, 1.25, 0.8], fov: 42 })],
  [80.6, 82.4, (lt, k) => ({ p: lp([2.3, 0.95, 0.25], [2.25, 0.92, 0.15], k), l: [1.7, 0.63, -0.13], fov: 34 })],
  [82.4, 85.0, (lt, k) => ({ p: lp([0.6, 0.9, 2.6], [0.4, 0.85, 2.5], k), l: [-0.2, 0.75, 1.3], fov: 38 })],
  // S13 — the countdown
  [85.0, 86.6, (lt, k) => ({ p: lp([1.95, 0.88, 0.2], [1.9, 0.84, 0.08], k), l: [1.7, 0.64, -0.13], fov: 30 })],
  [86.6, 90.0, (lt, k) => ({ p: lp([1.7, 1.1, -1.2], [1.75, 1.15, -1.0], k), l: lp([1.25, 1.2, 1.0], [1.55, 1.25, 0.5], smooth(k)), fov: 40 })],
  [90.0, 90.65, (lt, k) => ({ p: [2.9, 1.45, 1.1], l: [1.6, 1.35, 0.4], fov: 40 })],
  [90.65, 92.0, (lt, k) => ({ p: lp([1.78, 1.88, 1.45], [1.74, 1.86, 1.3], easeIn(k)), l: [1.58, 1.58, 0.45], fov: 38 })],
  // S14 — the shock: blackout + portal, slow orbit
  [92.0, 100.0, (lt, k) => { const a = lerp(-0.35, 0.35, smooth(k)), c = [0.95, 1.1, -0.35]; return { p: [c[0] + Math.sin(a) * 4.8, 1.4 + k * 0.2, c[2] + Math.cos(a) * 4.8], l: [c[0], 1.1, c[2]], fov: 50 }; }],
  // S15 — the unknown message
  [100.0, 103.6, (lt, k) => ({ p: lp([1.5, 1.95, 0.6], [1.45, 1.88, 0.66], k), l: [1.31, 1.49, 0.86], fov: 38 })],
  [103.6, 107.6, (lt, k) => ({ p: lp([1.55, 1.62, 1.65], [1.55, 1.6, 1.4], smooth(k)), l: [1.55, 1.55, 0.4], fov: 30 })],
  [107.6, 112.0, (lt, k) => ({ p: lp([-0.4, 1.0, 2.5], [-0.2, 1.0, 2.3], k), l: [0.3, 0.9, 1.2], fov: 40 })],
  // S16 — cliffhanger
  [112.0, 115.4, (lt, k) => ({ p: lp([2.65, 1.38, 2.3], [2.5, 1.42, 2.0], smoother(k)), l: [0.85, 1.35, -2.05], fov: 44 })],
  [115.4, 117.5, (lt, k) => ({ p: lp([1.62, 1.66, -0.55], [1.61, 1.66, -0.35], k), l: [1.58, 1.62, 0.46], fov: 34 })],
  [117.5, 120.0, (lt, k) => ({ p: lp([0.18, 1.08, 2.0], [0.2, 1.07, 1.88], k), l: [0.26, 0.95, 1.0], fov: 28 })],
];

// Bolt's panic loop in S11
const RUN_C = [-0.6, 0, 1.75], RUN_R = 1.45;
function boltRunAngle(t) { return (t - 71.7) * 3.1 - 1.2; }
function boltRunPos(t) { const a = boltRunAngle(t); return [RUN_C[0] + Math.cos(a) * RUN_R, 0, RUN_C[2] + Math.sin(a) * RUN_R]; }

// camera shake events [t, strength, decay]
const SHAKES = [[2.62, 0.35, 5], [15.42, 0.9, 3.2], [27.05, 0.25, 4], [30.9, 0.12, 6], [92.0, 0.25, 3], [112.1, 0.3, 2], [114.4, 0.15, 2]];
function shakeAt(t) {
  let s = 0; for (const [t0, a, d] of SHAKES) if (t >= t0) s += a * Math.exp(-(t - t0) * d);
  return s;
}

export function makeTimeline(ctx) {
  const { scene, camera, ali, bolt, silhouette, world, L, fx, stage } = ctx;
  const R = world.refs;
  R.chair.position.set(...CHAIR); R.table.position.set(...TABLE);
  const phone = fx.phone;
  // tin can for the roof gag
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 16), new THREE.MeshStandardMaterial({ color: 0xd23a2a, metalness: 0.6, roughness: 0.3 }));
  can.castShadow = true; scene.add(can);
  // dramatic spot for S08
  const heroSpot = new THREE.SpotLight(0xfff0d0, 0, 8, 0.5, 0.6, 1.2); heroSpot.position.set(-0.9, 3.4, 1.4); heroSpot.target.position.set(...BOLT_SPOT); scene.add(heroSpot, heroSpot.target);
  const heroRim = new THREE.SpotLight(0x5fb6ff, 0, 8, 0.6, 0.6, 1.2); heroRim.position.set(-1.6, 1.5, -1.2); heroRim.target.position.set(...BOLT_SPOT); scene.add(heroRim, heroRim.target);
  // portal-side fill so faces read in the dark
  const nightFill = new THREE.PointLight(0x6aa8ff, 0, 6, 1.5); scene.add(nightFill);

  // tomato flight plans
  const gpos = R.garden.position;
  const rt = rng(77);
  const tomPlans = R.tomatoes.map((tm, i) => {
    const home = tm.getWorldPosition(new THREE.Vector3());
    const out = home.clone().sub(POD).setY(0).normalize();
    return { home, v: new THREE.Vector3(out.x * (1.5 + rt() * 3) + (rt() - 0.5), 7 + rt() * 9, out.z * (1.5 + rt() * 3) + (rt() - 0.5)), spin: rt() * 10, delay: rt() * 0.08 };
  });
  const BONK = 0; // index of the tomato that lands on Ali's head
  // bursts
  fx.bursts.define(2.6, new THREE.Vector3(-2.4, 4.25, -6.7), { type: 'spark', count: 50, speed: 7, seed: 2, life: 1.2 });
  fx.bursts.define(2.6, new THREE.Vector3(-2.4, 4.25, -6.7), { type: 'dirt', count: 25, speed: 4, seed: 3, life: 3 });
  fx.bursts.define(15.42, POD.clone().setY(0.4), { type: 'dirt', count: 200, speed: 8, seed: 4, life: 5 });
  fx.bursts.define(15.42, POD.clone().setY(0.6), { type: 'leaf', count: 160, speed: 6, seed: 5, life: 7 });
  fx.bursts.define(15.42, POD.clone().setY(0.6), { type: 'spark', count: 80, speed: 10, seed: 6, life: 1.2 });
  fx.bursts.define(16.36, new THREE.Vector3(1.25, 0.05, 0.75), { type: 'leaf', count: 0, seed: 7 });
  // smoke
  const roofHit = new THREE.Vector3(-2.4, 4.3, -6.7);
  fx.smoke.define({ t0: 2.6, t1: 2.95, rate: 40, origin: roofHit, spread: 0.6, vel: [0.7, 1.3, 0.7], grow: 2.2, life: 3.0, size: 1.1, color: 0x5d5a58, opacity: 0.85, seed: 11 });
  fx.smoke.define({ t0: 2.95, t1: 21, rate: 3, origin: roofHit, spread: 0.3, vel: [0.15, 0.9, 0.1], grow: 3, life: 4.5, size: 0.9, color: 0x7a7877, opacity: 0.45, seed: 12 });
  fx.smoke.define({ t0: 15.42, t1: 15.9, rate: 110, origin: POD.clone().setY(0.5), spread: 1.4, vel: [2.4, 1.5, 2.4], grow: 2.4, life: 4.0, size: 1.5, color: 0x6e5a44, opacity: 0.8, seed: 13 });
  fx.smoke.define({ t0: 15.9, t1: 28, rate: 5, origin: POD.clone().setY(0.9), spread: 0.8, vel: [0.25, 0.7, 0.25], grow: 3, life: 4, size: 1.1, color: 0x6c6a69, opacity: 0.4, seed: 14 });
  fx.smoke.define({ t0: 22.0, t1: 27.0, rate: 9, origin: POD.clone().add(new THREE.Vector3(0.15, 0.75, 0.1)), spread: 0.3, vel: [0.3, 0.5, 0.3], grow: 3, life: 2.8, size: 0.7, color: 0x5fb0ff, opacity: 0.35, additive: true, seed: 15 });
  fx.smoke.define({ t0: 27.0, t1: 27.6, rate: 60, origin: POD.clone().add(new THREE.Vector3(0.1, 0.8, 0.1)), spread: 0.7, vel: [1.2, 1.4, 1.2], grow: 3, life: 2.6, size: 1.0, color: 0x7cc4ff, opacity: 0.25, additive: true, seed: 16 });
  fx.smoke.define({ t0: 27.6, t1: 33, rate: 14, origin: POD.clone().add(new THREE.Vector3(0.5, -0.4, 0.6)), spread: 1.2, vel: [0.3, 0.12, 0.3], grow: 2.5, life: 3.5, size: 0.8, color: 0x8fd0ff, opacity: 0.1, additive: true, seed: 17 });
  fx.smoke.define({ t0: 71.8, t1: 78, rate: 14, follow: 'boltFeet', spread: 0.15, vel: [0.3, 0.4, 0.3], grow: 2, life: 0.9, size: 0.45, color: 0xb59a7a, opacity: 0.6, seed: 18 });
  fx.smoke.define({ t0: 93, t1: 120, rate: 10, origin: new THREE.Vector3(PORTAL[0], 0.2, PORTAL[2] + 0.4), spread: 1.2, vel: [0.25, 0.1, 0.12], grow: 2.2, life: 4, size: 0.9, color: 0x2a6cff, opacity: 0.1, additive: true, seed: 19 });

  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
  const camPos = new THREE.Vector3();

  function setCam(t) {
    let shot = SHOTS[SHOTS.length - 1];
    for (const s of SHOTS) if (t >= s[0] && t < s[1]) { shot = s; break; }
    const lt = t - shot[0], k = clamp(lt / (shot[1] - shot[0]));
    const c = shot[2](lt, k);
    const sh = shakeAt(t);
    const hand = 0.012; // subtle handheld
    camera.position.set(c.p[0] + fbm(t * 0.7) * hand + noise(t * 31) * sh * 0.12, c.p[1] + fbm(t * 0.6 + 9) * hand + noise(t * 29 + 5) * sh * 0.12, c.p[2] + fbm(t * 0.5 + 3) * hand);
    camera.lookAt(c.l[0] + noise(t * 23 + 1) * sh * 0.05, c.l[1] + noise(t * 27 + 2) * sh * 0.05, c.l[2]);
    camera.rotateZ(((c.roll || 0) * DEG) + noise(t * 17) * sh * 0.03);
    camera.fov = c.fov; camera.updateProjectionMatrix();
    camPos.copy(camera.position);
    return shot;
  }

  // ───────── ALI ─────────
  function aliState(t) {
    let p = { ...SIT_PHONE, x: CHAIR[0], z: CHAIR[2] + 0.02, ry: 0 };
    const talk = voiceLevel(t, 'ali');
    let hold = { phone: 'hand', cup: 'hand' };
    if (t < 7.0) {
      // looks up toward the roof bang (over left shoulder)
      const k = smooth(invLerp(2.75, 3.4, t));
      p = { ...p, nkY: lerp(0, 38, k), nkX: lerp(22, -32, k), eyeY: lerp(-12, 18, k), eyeX: lerp(0, 18, k), spY: lerp(0, 10, k), browAng: lerp(0, 0.7, k), smile: lerp(0.3, -0.4, k) };
      p.shRx = lerp(38, 30, k);
    } else if (t < 14.3) {
      // sip of tea, then scroll + brag
      const sip = win(t, 7.6, 9.3, 0.5);
      p = { ...p, shLx: lerp(22, 70, sip), elL: lerp(70, 135, sip), shLz: lerp(12, 22, sip), nkX: lerp(22, 2, sip), eyeY: lerp(-12, -4, sip) };
      if (t > 9.6) { const r = smooth(invLerp(9.6, 10.2, t)); p.spX = lerp(-8, -16, r); p.smile = lerp(0.3, 0.8, r); p.nkX = lerp(p.nkX, 14, r); p.nkZ = lerp(0, -6, r); }
      if (t > 12.6) { const k = smooth(invLerp(12.6, 13.4, t)); p.eyeY = lerp(p.eyeY, 6, k); p.eyeX = lerp(0, -18, k); p.browUp = k * 0.6; }
    } else if (t < 15.5) {
      // hears the whistle, looks up and left
      const k = smooth(invLerp(14.2, 14.7, t));
      p = { ...p, nkY: lerp(0, 30, k), nkX: lerp(14, -25, k), eyeX: 20 * k, eyeY: 16 * k, eyeWide: k * 0.6, browUp: k, smile: lerp(0.8, -0.3, k), spX: lerp(-16, -8, k) };
    } else if (t < 16.4) {
      // jumps out of the chair
      const k1 = invLerp(15.5, 15.62, t), k2 = invLerp(15.62, 16.05, t), k3 = invLerp(16.05, 16.4, t);
      const air = Math.sin(clamp(k2) * Math.PI);
      const base = { ...SIT, x: lerp(CHAIR[0], ALI_STAND[0], smooth(k2)), z: lerp(CHAIR[2] + 0.02, ALI_STAND[2], smooth(k2)), ry: lerp(0, -40, smooth(k2)) };
      p = k2 <= 0 ? { ...base, ...SIT, squash: 0.3 * smooth(k1), mouth: 0.6, eyeWide: 1, browUp: 1 } : { ...base, ...SCARED_JUMP, hipY: lerp(-0.4, 0.0, smooth(k2)) + air * 0.55, squash: -0.4 * air };
      if (k3 > 0) p = { ...p, ...STAND, hipY: -0.12 * Math.sin(k3 * Math.PI), squash: 0.25 * Math.sin(k3 * Math.PI), shLx: lerp(160, 40, k3), shRx: lerp(150, 40, k3), shLz: 45, shRz: 45, elL: 30, elR: 30, mouth: 0.5, eyeWide: 1, browUp: 1, lgLx: 0, lgRx: 0, knL: 15, knR: 15 };
      hold = { phone: 'fly', cup: 'fly' };
    } else if (t < 21.0) {
      // shouting about the tomatoes, gesturing to the garden; bonk at 20.6
      const face = yawTo(ALI_STAND, [POD.x, 0, POD.z]);
      p = { ...SHOUT, x: ALI_STAND[0], z: ALI_STAND[2], ry: lerp(-40, 42, smooth(invLerp(16.4, 17.0, t))) };
      const gest = Math.sin((t - 17) * 4.2) * 0.5 + 0.5;
      p.shLx = 60 + gest * 60; p.shLz = 70; p.elL = 30; p.shRx = 30 + (1 - gest) * 40; p.nkY = 8 + Math.sin(t * 2) * 8; p.nkX = -10 + Math.sin(t * 3) * 4;
      if (t > 20.55) { const b = invLerp(20.55, 21.0, t); p.squash = 0.5 * Math.sin(b * Math.PI); p.nkX = 25 * Math.sin(b * Math.PI); p.eyeWide = 0; p.blink = b < 0.6 ? 1 : 0; p.browAng = 1; p.smile = -1; }
      hold = { phone: 'ground', cup: 'broken' };
    } else if (t < 31.0) {
      // hide behind the chair and peek
      const k = smooth(invLerp(21.0, 21.6, t));
      const face = yawTo(ALI_HIDE, [POD.x, 0, POD.z]);
      p = { ...STAND, x: lerp(ALI_STAND[0], ALI_HIDE[0], k), z: lerp(ALI_STAND[2], ALI_HIDE[2], k), ry: lerp(-60, face, k) };
      p = { ...p, ...blendIn(STAND, CROUCH, k), x: p.x, z: p.z, ry: p.ry };
      p.eyeWide = 0.7; p.browUp = 0.8; p.smile = -0.5;
      const peek = win(t, 23.5, 30.6, 0.5);
      p.hipY = lerp(CROUCH.hipY, -0.3, peek); p.spX = lerp(30, 12, peek); p.nkX = lerp(-25, -6, peek);
      if (t > 27.0) { const s = smooth(invLerp(27.0, 27.3, t)) * (1 - smooth(invLerp(28.6, 29.2, t))); p.hipY -= s * 0.12; p.eyeWide = 1; }
      p.eyeX = Math.sin(t * 1.3) * 6;
      hold.phone = 'ground'; hold.cup = 'broken';
    } else {
      // ── standing conversation zone ──
      const k = smooth(invLerp(31.0, 31.9, t));
      p = { ...STAND, x: lerp(ALI_HIDE[0], ALI_TALK[0], k), z: lerp(ALI_HIDE[2], ALI_TALK[2], k), ry: lerp(-120, ALI_TO_BOLT, k) };
      if (k < 1) p = { ...p, ...blendIn(CROUCH, aliWalk((t - 31) * 9, 0.6), k), x: p.x, z: p.z, ry: p.ry };
      p.smile = 0; p.browUp = 0.2;
      // per-beat acting
      if (t >= 33.9 && t < 37.2) { const s = win(t, 33.9, 37.2, 0.4); p = { ...p, ...blendIn(STAND, SHRUG, s * 0.7), x: p.x, z: p.z, ry: p.ry }; p.smile = 0.25; }
      if (t >= 38.0 && t < 41.3) { p.browAng = 0.4; p.smile = -0.1; }
      if (t >= 41.3 && t < 44.6) { p = { ...p, ...blendIn(STAND, ARMS_CROSS, win(t, 41.3, 44.6, 0.4)), x: p.x, z: p.z, ry: p.ry }; p.smile = 0.4; p.nkZ = 8; p.blink = win(t, 41.6, 42.2, 0.1) * 0.6; }
      if (t >= 44.6 && t < 47.4) { p.eyeWide = 0.5; p.nkX = -8; p.eyeY = 8; } // looks at hologram
      if (t >= 47.4 && t < 50.6) { const s = win(t, 47.4, 50.6, 0.4); p.nkX = 6; p.blink = 0.35 * s; p.smile = -0.2; p.shLx = 35 * s; p.elL = 120 * s; p.shLz = 10; }
      if (t >= 50.6 && t < 57.2) { p = { ...p, ...blendIn(STAND, ARMS_CROSS, win(t, 53.0, 57.2, 0.4)), x: p.x, z: p.z, ry: p.ry }; p.smile = 0.5 * win(t, 54.5, 57.2); p.nkZ = -8 * win(t, 54.5, 57.2); p.blink = 0.3 * win(t, 54.6, 56.8); }
      if (t >= 57.2 && t < 71.0) {
        // follows Bolt to the phone
        const to = boltPos(t); const yaw = yawTo(ALI_TALK, to);
        p.ry = lerp(ALI_TO_BOLT, yaw, smooth(invLerp(57.2, 58.2, t)));
        if (t >= 61.0 && t < 64.4) { const s = win(t, 61.2, 64.4, 0.3); p.shRx = 75 * s; p.elR = 10 * s; p.browAng = 0.6 * s; p.smile = -0.3; }
        if (t >= 64.4 && t < 71.0) { p.eyeWide = 0.4; p.browUp = 0.6; if (t > 68.2) { p.smile = -0.3; p.blink = 0.3; p.nkZ = 6; } }
      }
      if (t >= 70.6 && t < 78.4) {
        // catches the phone, watches Bolt run
        const c = smooth(invLerp(71.0, 71.5, t));
        p = { ...p, ...blendIn(p, HOLD_PHONE, c), x: p.x, z: p.z };
        const b = boltRunPos(Math.max(t, 71.7)); const yaw = yawTo(ALI_TALK, b);
        p.ry = lerp(p.ry, ALI_TO_BOLT, 0) ; p.nkY = clamp(yaw - p.ry, -70, 70) * smooth(invLerp(71.6, 72.2, t)); p.nkX = 0; p.eyeY = 0;
        p.eyeX = clamp(yaw - p.ry - p.nkY, -25, 25);
        if (t > 72.2 && t < 74.6) { p.smile = 0.7; p.browUp = 0.5; p.shLx = 30; p.shLz = 35; p.elL = 80; }
        hold.phone = t < 71.45 ? 'toss' : 'hand';
      }
      if (t >= 78.0 && t < 85.0) {
        // phone goes crazy: juggle, toss onto table, step back
        const j = invLerp(78.25, 79.9, t);
        p = { ...p, ...HOLD_PHONE, x: ALI_TALK[0], z: ALI_TALK[2], ry: lerp(p.ry, 160, smooth(invLerp(78.0, 78.6, t))) };
        p.nkY = 0; p.eyeX = 0;
        if (j > 0 && j < 1) { p.shRx = 70 + Math.sin(j * 30) * 25; p.shLx = 60 + Math.cos(j * 30) * 25; p.elL = 60; p.mouth = Math.max(talk, 0.5); p.eyeWide = 1; p.browUp = 1; }
        hold.phone = t < 79.9 ? 'hand' : (t < 80.35 ? 'toss2' : 'table');
        if (t >= 79.9) { const b = smooth(invLerp(80.0, 81.2, t)); p.x = lerp(ALI_TALK[0], 1.25, b); p.z = lerp(ALI_TALK[2], 1.3, b); p = { ...p, ...blendIn(HOLD_PHONE, { shLx: 35, shLz: 25, elL: 60, shRx: 35, shRz: 25, elR: 60, spX: -8 }, b), x: p.x, z: p.z, ry: lerp(160, 150, b) }; p.eyeWide = 0.8; p.browUp = 0.8; p.smile = -0.4; }
      }
      if (t >= 85.0) {
        // slowly approaches the phone on the table, picks it up, turns
        const a = smooth(invLerp(86.2, 89.0, t));
        const from = [1.25, 0, 1.3], to = [1.58, 0, 0.42];
        p = { ...STAND, x: lerp(from[0], to[0], a), z: lerp(from[2], to[2], a), ry: 165 };
        if (a > 0 && a < 1) p = { ...p, ...aliWalk((t - 86.2) * 5.5, 0.45), x: p.x, z: p.z, ry: p.ry };
        p.spX = 10 * a; p.nkX = 20; p.eyeY = -10; p.browUp = 0.5; p.smile = 0;
        if (t >= 88.9) {
          const pick = smooth(invLerp(88.9, 89.5, t)), turn = smooth(invLerp(89.7, 90.6, t));
          p = { ...p, ...blendIn(p, HOLD_PHONE, pick), x: p.x, z: p.z };
          p.ry = lerp(165, 360, turn);
          p.smile = 0.3;
          hold.phone = pick > 0.5 ? 'hand' : 'table';
        } else hold.phone = 'table';
        if (t >= 92.0) {
          p = { ...STAND, ...HOLD_PHONE, x: to[0], z: to[2], ry: 360 };
          const look = smooth(invLerp(92.05, 92.5, t)) * (1 - smooth(invLerp(94.0, 94.8, t)));
          p.nkX = lerp(25, -10, look); p.eyeWide = 0.6 * look; p.browUp = look; p.nkY = Math.sin(t * 2) * 15 * look;
          if (t > 97.8 && t < 100.5) { const s = win(t, 97.8, 100.5, 0.3); p.nkX = lerp(p.nkX, -5, s); p.nkY = lerp(p.nkY, 35, s); p.eyeWide = s; p.browUp = s; p.shLx = 40 * s; p.shLz = 30 * s; p.elL = 80 * s; }
        }
        if (t >= 100.0) {
          // reads the message: confusion → fear
          const fear = smooth(invLerp(103.0, 104.6, t));
          p.nkX = lerp(28, 18, fear); p.eyeY = -14; p.eyeWide = fear; p.browUp = lerp(0.6, 1, fear); p.browAng = lerp(0.5, -0.4, fear); p.smile = lerp(0, -0.8, fear);
          p.shLx = 0; p.shLz = 6; p.elL = 8;
          if (t > 104.4) { p.nkX = lerp(18, 2, smooth(invLerp(104.4, 105.0, t))); p.nkY = lerp(0, -40, smooth(invLerp(104.4, 105.0, t))); p.eyeX = -20; p.eyeY = 0; }
          p.squash = Math.sin(t * 40) * 0.012 * fear; // trembling
        }
        if (t >= 112.0) {
          // turns to the portal, freezes
          const turn = smooth(invLerp(112.6, 113.8, t));
          p = { ...STAND, ...FREEZE, x: to[0], z: to[2], ry: lerp(360, 180, turn) };
          p.nkY = 0; p.nkX = -6; p.eyeX = 0; p.eyeY = 4; p.blink = 0;
          p.squash = Math.sin(t * 46) * 0.01;
        }
      }
    }
    // mouth from voice; blinks
    p.mouth = Math.max(p.mouth || 0, talk * 1.15);
    if (p.blink === undefined || p.blink === 0) p.blink = t >= 112 ? 0 : blinkAt(t, 2);
    return { p, hold };
  }
  function blendIn(a, b, k) { const o = { ...a }; for (const key in b) o[key] = lerp(a[key] ?? 0, b[key], k); return o; }

  // ───────── BOLT ─────────
  const HOP_FROM = new THREE.Vector3(), LAND = [-2.0, 0.15, -1.45];
  function boltPos(t) {
    if (t < 31.0) return [LAND[0], 0, LAND[2]];
    if (t < 32.8) { const k = smooth(invLerp(31.0, 32.8, t)); return [lerp(LAND[0], BOLT_SPOT[0], k), 0, lerp(LAND[2], BOLT_SPOT[2], k)]; }
    if (t < 57.4) return BOLT_SPOT;
    if (t < 58.9) { const k = smooth(invLerp(57.4, 58.9, t)); return [lerp(BOLT_SPOT[0], 0.05, k), 0, lerp(BOLT_SPOT[2], 0.95, k)]; }
    if (t < 71.7) return [0.05, 0, 0.95];
    if (t < 78.6) return boltRunPos(t);
    const end = boltRunPos(78.6), hide = [-0.15, 0, 1.55];
    if (t < 79.6) { const k = smooth(invLerp(78.6, 79.6, t)); return [lerp(end[0], hide[0], k), 0, lerp(end[2], hide[2], k)]; }
    if (t < 89.0) return hide;
    const k = smooth(invLerp(89.0, 91.0, t)); return [lerp(hide[0], 0.25, k), 0, lerp(hide[2], 1.05, k)];
  }
  function boltState(t, podHatch) {
    const talk = voiceLevel(t, 'bolt');
    let p = { talk: talk * 1.3, blink: blinkAt(t, 5) * 0.9, antenna: Math.sin(t * 2.3) * 0.05 };
    let holdPhone = false;
    if (t < 28.0) return { p: { ...p, x: 0, y: -10, z: 0 }, holdPhone, hidden: true };
    if (t < 30.4) {
      // rises from the hatch, scans the world
      const r = easeOut(invLerp(28.2, 29.4, t));
      p = { ...p, x: podHatch.x, z: podHatch.z, y: podHatch.y - 1.05 + r * 0.62, ry: 54 + Math.sin(Math.max(0, t - 29.3) * 2.6) * 45 * smooth(invLerp(29.3, 29.6, t)), eyeX: Math.sin(t * 5) * 0.8, red: 0, nkX: -5 };
      p.shLx = 10; p.shRx = 10; p.antenna = Math.sin(t * 9) * 0.3 * (1 - r);
      p.eyeGlow = 0.4 + 0.6 * smooth(invLerp(28.6, 29.1, t)) + (Math.sin(t * 40) > 0.6 && t < 29.0 ? 0.6 : 0);
      HOP_FROM.set(p.x, p.y, p.z);
      return { p, holdPhone };
    }
    if (t < 31.0) {
      const k = invLerp(30.4, 30.95, t), from = [podHatch.x, podHatch.y - 0.43, podHatch.z];
      const arc = Math.sin(clamp(k) * Math.PI) * 0.55;
      p = { ...p, x: lerp(from[0], LAND[0], k), y: lerp(from[1], LAND[1], k) + arc, z: lerp(from[2], LAND[2], k), ry: 54, lgLx: 40 * Math.sin(k * Math.PI), knL: 60 * Math.sin(k * Math.PI), lgRx: 30 * Math.sin(k * Math.PI), knR: 50 * Math.sin(k * Math.PI), shLx: 120 * Math.sin(k * Math.PI), shRx: 120 * Math.sin(k * Math.PI), antenna: Math.sin(t * 20) * 0.4 };
      if (k >= 1) { p.bob = -0.04; }
      return { p, holdPhone };
    }
    const pos = boltPos(t);
    p = { ...p, x: pos[0], z: pos[2], y: t < 31.35 ? lerp(LAND[1], 0, smooth(invLerp(31.0, 31.35, t))) : 0, ry: BOLT_TO_ALI };
    // walking segments
    const walking = (t > 31.0 && t < 32.8) || (t > 57.4 && t < 58.9) || (t > 78.6 && t < 79.6) || (t > 89.0 && t < 91.0);
    if (walking) {
      const nxt = boltPos(t + 0.05);
      p.ry = Math.atan2(nxt[0] - pos[0], nxt[2] - pos[2]) / DEG;
      p = { ...p, ...boltWalk(t * 10, 1) };
    }
    if (t >= 32.8 && t < 36.0) { p.nkZ = Math.sin(t * 2) * 6; p.shRx = 60 * win(t, 32.9, 34.0, 0.25); p.shRz = 40 * win(t, 32.9, 34.0, 0.25); p.elR = 80 * win(t, 32.9, 34.0, 0.25); /* wave */ p.elR += Math.sin(t * 18) * 25 * win(t, 32.9, 34.0, 0.25); }
    if (t >= 34.0 && t < 36.0) { p.nkX = 8; p.eyeSquint = 0.3; p.nkZ = 12 * smooth(invLerp(35.0, 35.6, t)); } // "Denov?" confused tilt
    if (t >= 36.0 && t < 38.2) { p.nkX = -4; p.eyeGlow = 1.4; p.antenna = Math.sin(t * 25) * 0.15; }
    if (t >= 38.2 && t < 41.3) { p = { ...p, ...blendIn(p, B_POINT, win(t, 38.6, 41.3, 0.3)) }; p.spX = -6; }
    if (t >= 43.6 && t < 50.3) { p = { ...p, ...blendIn(p, B_PROJECT, win(t, 43.7, 50.0, 0.4)) }; p.reactor = 1 + win(t, 44.0, 49.8, 0.4) * 1.6; }
    if (t >= 50.3 && t < 57.2) {
      p = { ...p, ...blendIn(p, B_HERO, win(t, 50.4, 54.0, 0.35)) };
      // the wrong-way head rotation gag
      const s1 = easeInOut(invLerp(cueEnd('B04') - 0.6, cueEnd('B04') + 0.15, t));
      const s2 = elasticOut(invLerp(54.6, 55.6, t));
      p.spin = s1 * 200 + s2 * 160;
      if (t > cueEnd('B04') - 0.6 && t < 54.6) p.eyeSquint = 0;
      if (t > 55.6) { p.nkZ = -6; p.eyeSquint = 0.4; }
    }
    if (t >= 57.2 && t < 64.4) {
      // notices the phone, picks it up, scans it
      const ph = [PHONE_GROUND[0], 0, PHONE_GROUND[2]];
      if (t < 57.4) { p.nkX = 25; p.eyeY = -1; }
      if (t >= 58.9) {
        const bend = win(t, 58.9, 59.9, 0.3);
        p.ry = yawTo([0.05, 0, 0.95], ph); p.spX = 35 * bend; p.nkX = 20; p.shRx = lerp(10, 60, bend); p.elR = 20 * bend; p.knL = 40 * bend; p.knR = 40 * bend; p.lgLx = 25 * bend; p.lgRx = 25 * bend; p.bob = -0.06 * bend;
        if (t > 59.4) holdPhone = true;
        if (t > 59.9) { const lift = smooth(invLerp(59.9, 60.4, t)); p.ry = lerp(p.ry, 70, lift); p.shRx = lerp(60, 75, lift); p.elR = 70 * lift; p.nkX = 15; p.spX = 35 * bend; p.eyeSquint = 0.4; }
      }
    }
    if (t >= 64.4 && t < 71.7) {
      holdPhone = true;
      p.ry = 70; p.shRx = 90; p.elR = 50; p.red = smooth(invLerp(64.5, 65.0, t)); p.nkX = 5;
      p.antenna = Math.sin(t * 30) * 0.3 * p.red;
      if (t > 68.2) { p.shRx = 100; p.elR = 10; p.spX = -12; p.nkX = -10; } // holds it far away
      if (t > 70.6) { const k = invLerp(70.6, 71.05, t); p.shRx = lerp(100, 160, k); p.elR = lerp(10, 0, k); p.ry = lerp(70, BOLT_TO_ALI + 30, smooth(k)); holdPhone = t < 70.95; }
      if (t > 69.8) p.red = 1 - smooth(invLerp(69.8, 70.6, t)) * 0.0;
    }
    if (t >= 71.7 && t < 78.6) {
      const a = boltRunAngle(t);
      p.ry = Math.atan2(-Math.sin(a), Math.cos(a)) / DEG; // tangent of the circle
      p = { ...p, ...boltWalk(t * 16, 1, 1) };
      p.antenna = Math.sin(t * 25) * 0.6; p.red = 0.0; p.eyeSquint = -0.2; p.nkX = -6;
    }
    if (t >= 78.6 && t < 92.0) {
      if (t > 79.6) { p.ry = yawTo([-0.15, 0, 1.55], [1.75, 0, -0.25]); p.shLx = 40; p.shLz = 30; p.elL = 100; p.shRx = 40; p.shRz = 30; p.elR = 100; p.spX = 15; p.bob = -0.05 + Math.sin(t * 50) * 0.005; p.knL = 25; p.knR = 25; p.lgLx = 15; p.lgRx = 15; p.eyeSquint = -0.3; }
      if (t > 81.2 && t < 85.0) { p.spX = 0; p.nkX = -10; p.eyeSquint = 0; }
      if (t > 89.0 && t < 91.0) { /* walking: handled above */ }
      if (t > 89.3 && t < 92.0) { p.shRx = 80 * win(t, 89.3, 92.0, 0.3); p.elR = 10; }
    }
    if (t >= 92.0) {
      p.ry = yawTo([0.25, 0, 1.05], [PORTAL[0], 0, PORTAL[2]]);
      p.eyeGlow = 1 + Math.sin(t * 3) * 0.1; p.spX = -6;
      p.antenna = Math.sin(t * 40) * 0.08;
      if (t > 104.8) p.ry = yawTo([0.25, 0, 1.05], [1.58, 0, 0.42]);
      if (t > 107.6 && t < 112) { p.nkX = 14; p.nkZ = -10; p.shLx = 20; p.shRx = 20; p.eyeSquint = 0.2; }
      if (t > 112) { p.ry = yawTo([0.25, 0, 1.05], [PORTAL[0], 0, PORTAL[2]]); p.nkX = -8; p.eyeSquint = 0; }
      p.red = smooth(invLerp(117.75, 117.95, t));
      if (t > 117.5) { p.ry = yawTo([0.25, 0, 1.05], [0.18, 0, 1.95]) - 10; p.nkY = 0; p.nkX = 0; p.blink = 0; p.eyeGlow = 1 + p.red * 0.8; }
    }
    return { p, holdPhone };
  }

  // ───────── frame ─────────
  const handPos = new THREE.Vector3(), q = new THREE.Quaternion();
  const PHONE_IN_HAND = { pos: [0.0, -0.075, 0.03], rot: [-1.3, 0.0, Math.PI] };
  let cupBreakPos = new THREE.Vector3(1.25, 0.03, 0.75);
  function place(obj, parent, pos, rot) { if (obj.parent !== parent) parent.add(obj); obj.position.set(...pos); obj.rotation.set(...rot); }

  function update(tReal) {
    REAL = tReal;
    const t = toStory(tReal);
    // ── lighting / world state ──
    const night = smooth(invLerp(92.0, 92.35, t));
    const portalK = smooth(invLerp(93.0, 94.4, t));
    const portalOpen = smooth(invLerp(112.0, 113.4, t));
    L.setNight(night, portalK * 0.6);
    R.lamps.forEach((m) => (m.emissiveIntensity = 1.5 * (1 - night)));
    R.cloudM.emissiveIntensity = 0.25 * (1 - night);
    const windClock = Math.min(t, 92.0);
    R.wind(windClock, 1);

    // ── pod ──
    const podOn = t >= 14.6;
    let podPos = POD.clone();
    if (t < 15.42) {
      const k = easeIn(invLerp(14.6, 15.42, t));
      const start = new THREE.Vector3(-26, 34, -40);
      podPos = start.clone().lerp(POD, k);
      fx.pod.set({ pos: podPos, look: POD.clone().add(POD.clone().sub(start).normalize()), on: podOn, heat: 1, t });
      fx.streak.set(podPos, POD.clone().sub(start), podOn && k < 0.995, 1.6);
    } else {
      const b = invLerp(15.42, 16.3, t);
      podPos.y = POD.y + Math.abs(Math.sin(b * Math.PI * 2.5)) * 0.25 * (1 - b);
      const crack = smooth(invLerp(22.0, 23.0, t)) * 0.12 + Math.sin(t * 13) * 0.02 * win(t, 22, 27);
      const open = Math.max(crack, backOut(clamp(invLerp(27.0, 27.6, t))));
      const flash = win(t, 22.0, 28.5, 0.3) * (0.5 + 0.5 * Math.sin(t * 17)) + win(t, 26.95, 27.6, 0.05) * 2;
      fx.pod.set({ pos: podPos, rotY: POD_ROTY, pitch: POD_PITCH, roll: POD_ROLL, open, flash, t, heat: Math.max(0, 1 - (t - 15.42) / 3) });
    }
    // S01 streak (small debris)
    if (t < 2.62) {
      const k = easeIn(invLerp(0.5, 2.62, t));
      const a = new THREE.Vector3(18, 60, -40), b = new THREE.Vector3(-2.4, 4.3, -6.7);
      fx.streak.set(a.clone().lerp(b, k), b.clone().sub(a), t > 0.5, 0.9);
    } else if (t > 2.62 && t < 14.6) fx.streak.set(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), false);
    // tin can gag
    if (t < 2.62) can.position.set(-2.4, -5, -6.7);
    else {
      const k = invLerp(2.62, 3.55, t);
      const p0 = [-2.4, 4.3, -6.7], p1 = [-1.9, 0.06, -4.6];
      const arc = Math.sin(clamp(k) * Math.PI) * 2.2 + bounceAfter(t, 3.55);
      can.position.set(lerp(p0[0], p1[0], clamp(k)), lerp(p0[1], p1[1], clamp(k)) + arc, lerp(p0[2], p1[2], clamp(k)));
      can.rotation.set(clamp(k) * 14 + (t > 3.55 ? Math.PI / 2 : 0), 0, clamp(k) * 9);
      if (t > 3.9) can.rotation.set(Math.PI / 2, 0, 0.4);
    }

    // ── characters ──
    const A = aliState(t);
    ali.pose(A.p);
    // hatch world pos for Bolt's emergence
    const hatchW = fx.pod.hinge.getWorldPosition(tmpV).clone();
    const B = boltState(t, hatchW);
    bolt.root.visible = !B.hidden;
    if (!B.hidden) bolt.pose(B.p);
    scene.updateMatrixWorld(true);

    // ── props ──
    // cup
    const cup = R.cup;
    if (t < 15.65) { place(cup, ali.leftHand, [0, -0.085, 0.04], [0.3, 0, 0]); cup.visible = true; }
    else if (t < 16.36) {
      if (cup.parent !== scene) { scene.add(cup); }
      const k = invLerp(15.65, 16.36, t);
      const from = [1.0, 1.25, 0.55];
      cup.position.set(lerp(from[0], cupBreakPos.x, k), lerp(from[1], 0.03, easeIn(k)) + Math.sin(k * Math.PI) * 0.6, lerp(from[2], cupBreakPos.z, k));
      cup.rotation.set(k * 9, 0, k * 6); cup.visible = true;
    } else cup.visible = false;
    R.shards.forEach((s) => {
      const d = t - 16.36;
      if (d < 0) { s.position.y = -5; return; }
      const v = s.userData.v, e = Math.min(d, 0.6);
      s.position.set(cupBreakPos.x + v.x * e * 0.6, Math.max(0.01, 0.03 + v.y * e - 4.9 * e * e), cupBreakPos.z + v.z * e * 0.6);
      s.rotation.set(s.userData.spin * e, s.userData.spin * e * 0.5, 0);
    });
    R.spill.visible = t > 16.36; R.spill.position.set(cupBreakPos.x, 0.004, cupBreakPos.z); R.spill.scale.setScalar(smooth(invLerp(16.36, 17.5, t)) + 0.01);

    // phone
    let screen = { mode: 'feed', scroll: Math.max(0, t - 9.6) * 0.55 + Math.max(0, Math.min(t, 7.6)) * 0.1, battery: 41 };
    const hp = A.hold.phone;
    if (B.holdPhone) place(phone.group, bolt.handR, [0, -0.09, 0.0], [0, Math.PI / 2, Math.PI / 2 + 0.3]);
    else if (hp === 'hand') place(phone.group, ali.rightHand, PHONE_IN_HAND.pos, PHONE_IN_HAND.rot);
    else if (hp === 'fly') {
      if (phone.group.parent !== scene) scene.add(phone.group);
      const k = invLerp(15.6, 16.25, t);
      const from = [0.75, 1.2, 0.55];
      phone.group.position.set(lerp(from[0], PHONE_GROUND[0], k), lerp(from[1], PHONE_GROUND[1], easeIn(k)) + Math.sin(clamp(k) * Math.PI) * 0.9, lerp(from[2], PHONE_GROUND[2], k));
      phone.group.rotation.set(k * 16 - Math.PI / 2, k * 5, 0);
    } else if (hp === 'ground' || (t >= 21 && t < 59.4)) {
      place(phone.group, scene, [PHONE_GROUND[0], PHONE_GROUND[1], PHONE_GROUND[2]], [-Math.PI / 2, 0, 0.5]);
    } else if (hp === 'toss') {
      if (phone.group.parent !== scene) scene.add(phone.group);
      const k = invLerp(70.95, 71.45, t);
      const hb = bolt.handR.getWorldPosition(new THREE.Vector3()), ha = ali.rightHand.getWorldPosition(new THREE.Vector3());
      phone.group.position.set(lerp(0.2, ha.x, k), lerp(1.3, ha.y, k) + Math.sin(clamp(k) * Math.PI) * 0.5, lerp(0.9, ha.z, k));
      phone.group.rotation.set(k * 12, k * 7, 0);
    } else if (hp === 'toss2') {
      if (phone.group.parent !== scene) scene.add(phone.group);
      const k = invLerp(79.9, 80.35, t);
      phone.group.position.set(lerp(1.4, TABLE[0] - 0.05, k), lerp(1.2, 0.633, easeIn(k)) + Math.sin(clamp(k) * Math.PI) * 0.35, lerp(0.75, TABLE[2] + 0.12, k));
      phone.group.rotation.set(k * 11 - Math.PI / 2, 0, k * 4);
    } else if (hp === 'table') {
      const buzz = t < 85.0 ? win(t, 80.35, 85.0, 0.1) : 0.3 * (Math.sin(t * 6) > 0.7 ? 1 : 0);
      place(phone.group, scene, [TABLE[0] - 0.05 + noise(t * 60) * 0.012 * buzz, 0.633 + Math.abs(noise(t * 80)) * 0.006 * buzz, TABLE[2] + 0.12 + noise(t * 55 + 3) * 0.012 * buzz], [-Math.PI / 2, 0, 0.3 + noise(t * 40) * 0.25 * buzz]);
    }
    // phone vibration in hand (S12)
    if (t >= 78.25 && t < 79.9 && hp === 'hand') { phone.group.position.x += noise(t * 90) * 0.012; phone.group.rotation.z += noise(t * 70) * 0.3; }
    // screen content
    if (t >= 57.0 && t < 64.4) screen = { mode: 'feed', scroll: 3, battery: 3 };
    if (t >= 64.4 && t < 78.25) screen = { mode: 'feed', scroll: 3, battery: 3 };
    if (t >= 78.25 && t < 85.0) screen = { mode: 'glitch', t };
    if (t >= 85.0 && t < 92.0) { const n = Math.max(0, 10 - Math.floor((t - 85.0) / 0.7)); const tick = ((t - 85.0) / 0.7) % 1; screen = { mode: 'countdown', n, t, flash: Math.max(0, 1 - tick * 3), battery: 3 }; }
    if (t >= 92.0 && t < 100.0) { const n = 0; screen = { mode: 'countdown', n, t, flash: Math.sin(t * 6) > 0 ? 0.6 : 0, battery: 3 }; }
    if (t >= 100.0) screen = { mode: 'message', t: t - 100.4 };
    if (t >= 100.0 && t < 100.4) screen = { mode: 'off' };
    phone.draw(screen);
    const scrB = screen.mode === 'glitch' ? 1.4 + Math.sin(t * 40) * 0.6 : screen.mode === 'countdown' ? 1.0 : 0.85;
    phone.screenM.color.setScalar(scrB);
    phone.glow(0.35 * (screen.mode === 'glitch' ? 1.2 + Math.sin(t * 30) : screen.mode === 'countdown' ? 0.6 + (screen.flash || 0) : screen.mode === 'message' ? 0.9 : 0.15 + night * 0.5),
      screen.mode === 'countdown' ? 0xff3020 : 0x8ec4ff);

    // tomatoes
    const tomGroundY = 0.05;
    R.tomatoes.forEach((tm, i) => {
      const pl = tomPlans[i]; const d = t - 15.42 - pl.delay;
      tm.visible = true;
      if (d < 0) { tm.position.copy(tm.userData.home); return; }
      let w;
      if (i === BONK) {
        const head = new THREE.Vector3(ALI_STAND[0], 1.82, ALI_STAND[2]);
        if (t < 20.1) w = pl.home.clone().lerp(new THREE.Vector3(head.x, 26, head.z), easeOut(invLerp(15.42, 17.4, t)));
        if (t < 20.1 && t >= 17.4) w = new THREE.Vector3(head.x, 26, head.z);
        if (t >= 20.1 && t < 20.6) w = new THREE.Vector3(head.x, lerp(26, head.y, easeIn(invLerp(20.1, 20.6, t))), head.z);
        if (t >= 20.6) { const k = invLerp(20.6, 21.3, t); w = new THREE.Vector3(lerp(head.x, 1.7, k), lerp(head.y, tomGroundY, easeIn(k)) + Math.sin(k * Math.PI) * 0.4, lerp(head.z, 1.35, k)); }
      } else {
        const tt = Math.min(d, 6);
        w = new THREE.Vector3(pl.home.x + pl.v.x * tt, Math.max(tomGroundY, pl.home.y + pl.v.y * tt - 4.9 * tt * tt), pl.home.z + pl.v.z * tt);
        if (w.y <= tomGroundY) { // landed: stop horizontal motion at landing time
          const tl = (pl.v.y + Math.sqrt(pl.v.y * pl.v.y + 4 * 4.9 * (pl.home.y - tomGroundY))) / 9.8;
          w.set(pl.home.x + pl.v.x * tl, tomGroundY, pl.home.z + pl.v.z * tl);
        }
      }
      tm.parent.worldToLocal(w); tm.position.copy(w);
    });

    // bursts + smoke
    fx.bursts.update(t);
    const feet = bolt.root.position.clone(); feet.y = 0.05;
    fx.smoke.update(t, { boltFeet: feet });

    // camera (before view-dependent fx)
    const shot = setCam(t);

    // laser scans
    const eyeW = bolt.head.localToWorld(new THREE.Vector3(0, 0.155, 0.2));
    if (t >= 36.2 && t < 38.0) {
      const k = invLerp(36.3, 37.9, t); const h = lerp(1.85, 0.05, smooth(k));
      fx.laser.set(true, eyeW, ali.root.position, h, 0.4, 1);
    } else if (t >= 60.0 && t < 61.6) {
      const ph = phone.group.getWorldPosition(new THREE.Vector3());
      const k = invLerp(60.1, 61.4, t);
      fx.laser.set(true, eyeW, ph, ph.y + lerp(0.09, -0.09, k), 0.15, 0.25);
    } else fx.laser.set(false);

    // holograms
    const reactorW = bolt.reactor.getWorldPosition(new THREE.Vector3());
    const fwd = new THREE.Vector3(Math.sin(bolt.root.rotation.y), 0, Math.cos(bolt.root.rotation.y));
    const hk = win(t, 44.0, 50.0, 0.35);
    fx.holoEarth.set(hk > 0, reactorW.clone().add(fwd.clone().multiplyScalar(0.55)).add(new THREE.Vector3(0, 0.62, 0)), t, hk, camPos);
    const wk = win(t, 64.8, 70.8, 0.25);
    const phW = phone.group.getWorldPosition(new THREE.Vector3());
    fx.holoWarn.set(wk > 0, phW.clone().add(new THREE.Vector3(0, 0.32, 0)), t, wk, camPos);

    // hero lights (S08)
    const hero = win(t, 50.4, 53.6, 0.3);
    heroSpot.intensity = 40 * hero; heroRim.intensity = 30 * hero;

    // portal + silhouette
    const prad = lerp(0.85, 1.55, portalOpen) * (0.2 + 0.8 * backOut(clamp(invLerp(93.0, 93.8, t))));
    const ppos = new THREE.Vector3(PORTAL[0], 0.08 + prad, PORTAL[2]);
    fx.portal.set(t >= 93.0, ppos, prad, t, portalK, portalOpen, camPos);
    const sil = smooth(invLerp(112.8, 114.2, t));
    silhouette.root.visible = sil > 0.01;
    if (silhouette.root.visible) {
      silhouette.pose({ x: PORTAL[0], z: PORTAL[2] + 0.05 + sil * 0.15, ry: 0, shLz: 14, shRz: 14, elL: 10, elR: 10, y: 0.05, smile: 0 });
      silhouette.root.scale.setScalar(0.98);
      silhouette.setOpacity(sil); // opaque: fades from portal-light colour to pure black
    }
    nightFill.position.set(1.4, 1.6, -0.6); nightFill.intensity = (1.3 * portalK + 0.5 * portalOpen) * (1 - 0.7 * smooth(invLerp(117.6, 118.0, t)));

    // ── post / grade ──
    const u = stage.grade.uniforms;
    const flash = Math.max(win(t, 2.6, 2.8, 0.04) * 0.4, win(t, 15.4, 15.62, 0.03) * 0.6, win(t, 92.0, 92.18, 0.03) * 0.5, win(t, 112.0, 112.4, 0.05) * 0.35);
    u.flash.value = flash; u.flashColor.value.set(t > 90 ? 0x8fc2ff : 0xfff0d8);
    u.seed.value = (t * 30) % 97;
    u.vignette.value = lerp(0.35, 0.65, night) + 0.3 * smooth(invLerp(117.6, 118.0, t));
    u.aberr.value = 0.004 * shakeAt(t) + (t > 112 ? 0.002 * portalOpen : 0);
    u.tint.value.setRGB(lerp(1.02, 0.9, night), 1.0, lerp(0.97, 1.12, night));
    // fade to black at the very end
    u.fade.value = t >= 118.4 ? 1 : 0;
    stage.bloom.strength = lerp(0.65, 0.72, night);
    return { shot, t };
  }
  function bounceAfter(t, t0) { if (t < t0) return 0; const d = t - t0; return Math.abs(Math.sin(d * 9)) * 0.25 * Math.exp(-d * 5); }
  return { update };
}
