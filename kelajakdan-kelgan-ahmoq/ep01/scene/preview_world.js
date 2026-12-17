import * as THREE from 'three';
import { createStage } from './stage.js';
import { makeAli, makeBolt } from './characters.js';
import { makeWorld } from './world.js';
import { makeLights } from './lights.js';

const st = createStage();
const { scene, camera, renderer } = st;
const world = makeWorld(); scene.add(world.root);
const L = makeLights(scene, renderer, world.refs.sky);
const ali = makeAli(); scene.add(ali.root);
const bolt = makeBolt(); scene.add(bolt.root);
window.ready = true;
const SIT = { hipY: -0.4, lgLx: 88, lgRx: 84, knL: 88, knR: 92, spX: -6, shRx: 40, elR: 80, shLx: 20, elL: 40, nkX: 12, y: 0, z: 0.08 };
window.renderAt = (t) => {
  const v = Math.floor(t);
  world.refs.wind(t, 1);
  ali.pose(SIT);
  bolt.pose({ x: -1.6, z: -1.2, ry: 30 });
  L.setNight(v === 4 ? 1 : 0);
  const views = [
    [[0, 34, 26], [0, 0, -2], 45],
    [[1.6, 1.5, 3.8], [0, 0.9, 0], 40],
    [[-0.6, 1.3, 5.5], [-1.5, 1.0, -4], 45],
    [[5, 2.2, 2.0], [2, 1.2, -4], 45],
    [[1.6, 1.5, 3.8], [0, 0.9, 0], 40],
  ];
  const [p, l, f] = views[v];
  camera.position.set(...p); camera.lookAt(...l); camera.fov = f; camera.updateProjectionMatrix();
  return st.frame();
};
