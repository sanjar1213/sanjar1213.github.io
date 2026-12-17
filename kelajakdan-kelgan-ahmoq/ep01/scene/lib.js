// Small deterministic math / animation helpers. No Math.random, no clocks: frame f always renders the same.
import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const invLerp = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (k) => k * k * (3 - 2 * k);
export const smoother = (k) => k * k * k * (k * (k * 6 - 15) + 10);
export const easeOut = (k) => 1 - Math.pow(1 - k, 3);
export const easeIn = (k) => k * k * k;
export const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const backOut = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
export const elasticOut = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * (2 * Math.PI / 3)) + 1);
export const bounce = (k) => {
  const n = 7.5625, d = 2.75;
  if (k < 1 / d) return n * k * k;
  if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
  if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
  return n * (k -= 2.625 / d) * k + 0.984375;
};
/** 0..1 window: rises over [a,a+r], falls over [b-r,b]. */
export const win = (t, a, b, r = 0.2) => smooth(invLerp(a, a + r, t)) * (1 - smooth(invLerp(b - r, b, t)));
export const DEG = Math.PI / 180;

// seeded PRNG
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s += 0x6d2b79f5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// smooth 1D value noise in [-1,1]
const NT = (() => { const r = rng(1234); return Array.from({ length: 512 }, () => r() * 2 - 1); })();
export function noise(x) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(NT[i & 511], NT[(i + 1) & 511], u);
}
export const fbm = (x) => noise(x) * 0.6 + noise(x * 2.13 + 17) * 0.3 + noise(x * 4.7 + 41) * 0.1;

/** Keyframe track over numbers / arrays. keys: [[t, value, ease?], ...] ease applies to segment ending at that key. */
export function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1], [t1, v1, e] = keys[i];
      const k = (e || smooth)(invLerp(t0, t1, t));
      if (Array.isArray(v0)) return v0.map((a, j) => lerp(a, v1[j], k));
      return lerp(v0, v1, k);
    }
  }
  return keys[keys.length - 1][1];
}
export const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/** Blend pose objects (flat dict of numbers). */
export function blendPose(a, b, k) {
  const o = { ...a };
  for (const key in b) o[key] = lerp(a[key] ?? 0, b[key], k);
  return o;
}
/** Pose keyframes: [[t, poseObj, ease?]...] */
export function poseTrack(keys, t) {
  if (t <= keys[0][0]) return { ...keys[0][1] };
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, p0] = keys[i - 1], [t1, p1, e] = keys[i];
      return blendPose(p0, p1, (e || smooth)(invLerp(t0, t1, t)));
    }
  }
  return { ...keys[keys.length - 1][1] };
}

/** Canvas texture helper. */
export function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  t.anisotropy = 8;
  return t;
}
