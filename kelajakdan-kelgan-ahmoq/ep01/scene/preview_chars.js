// Character turnaround preview: t selects the view.
import * as THREE from 'three';
import { createStage } from './stage.js';
import { makeAli, makeBolt } from './characters.js';

const st = createStage();
const { scene, camera, renderer } = st;
scene.background = new THREE.Color(0x9fc6e8);
const pm = new THREE.PMREMGenerator(renderer);
import('three/addons/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => {
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
  window.ready = true;
});
scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x8a6a4a, 1.2));
const sun = new THREE.DirectionalLight(0xffe2b8, 3); sun.position.set(3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);
const g = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ color: 0xc9a27a, roughness: 0.9 }));
g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
const ali = makeAli(); scene.add(ali.root);
const bolt = makeBolt(); scene.add(bolt.root);

window.renderAt = (t) => {
  const v = Math.floor(t);
  ali.pose({ x: -0.45, smile: 0.5, eyeX: 10, nkY: 10 });
  bolt.pose({ x: 0.55, ry: -15 });
  if (v === 0) { camera.position.set(0, 1.1, 4.2); camera.lookAt(0, 0.85, 0); camera.fov = 42; }
  if (v === 1) { camera.position.set(-0.45, 1.62, 1.0); camera.lookAt(-0.45, 1.58, 0); camera.fov = 35; ali.pose({ x: -0.45, mouth: 0.7, browUp: 1, eyeWide: 1 }); }
  if (v === 2) { camera.position.set(0.55, 0.95, 1.1); camera.lookAt(0.55, 0.85, 0); camera.fov = 40; }
  if (v === 3) { // action poses
    camera.position.set(0, 1.1, 4.2); camera.lookAt(0, 0.85, 0); camera.fov = 42;
    ali.pose({ x: -0.5, ry: 25, shRx: 150, shLx: 40, shLz: 50, elL: 60, lgLx: 40, knL: 60, mouth: 0.9, browUp: 1, eyeWide: 1 });
    bolt.pose({ x: 0.6, ry: -30, shLx: 160, shRx: 60, elR: 80, red: 1, nkY: 20, spin: 0, talk: 1 });
  }
  if (v === 4) { camera.position.set(-2.5, 1.3, -2.5); camera.lookAt(0, 0.8, 0); }
  camera.updateProjectionMatrix();
  return st.frame();
};
