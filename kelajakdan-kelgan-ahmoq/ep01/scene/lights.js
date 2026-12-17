// Late-afternoon summer sun, sky fill, image-based env; setNight(k) drives the blackout.
import * as THREE from 'three';
import { lerp } from './lib.js';

export function makeLights(scene, renderer, sky) {
  // environment from the sky + warm ground
  const envScene = new THREE.Scene();
  envScene.add(sky.clone());
  const ground = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8a6a48, side: THREE.BackSide }));
  envScene.add(ground);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.55;

  const hemi = new THREE.HemisphereLight(0xbfdcff, 0x9a7650, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd6a0, 3.6);
  sun.position.set(9, 11, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera; sc.left = -12; sc.right = 12; sc.top = 12; sc.bottom = -12; sc.near = 1; sc.far = 50;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  scene.add(sun); scene.add(sun.target);
  // cool rim from the back-left to separate characters from background
  const rim = new THREE.DirectionalLight(0xbfe0ff, 1.1); rim.position.set(-6, 5, -8); scene.add(rim);
  scene.fog = new THREE.Fog(0xe9d2b0, 60, 260);

  const dayFog = new THREE.Color(0xe9d2b0), nightFog = new THREE.Color(0x07101f);
  function setNight(k, portalGlow = 0) {
    sun.intensity = lerp(3.6, 0.0, k);
    hemi.intensity = lerp(0.9, 0.22, k);
    hemi.color.setRGB(lerp(0.75, 0.25, k), lerp(0.86, 0.35, k), lerp(1.0, 0.8, k));
    rim.intensity = lerp(1.1, 0.5, k);
    rim.color.setRGB(lerp(0.75, 0.35, k), lerp(0.88, 0.6, k), 1);
    scene.environmentIntensity = lerp(0.55, 0.12, k);
    scene.fog.color.copy(dayFog).lerp(nightFog, k);
    scene.fog.near = lerp(60, 15, k); scene.fog.far = lerp(260, 90, k);
    sky.material.uniforms.night.value = k;
    sky.material.uniforms.glow.value = portalGlow;
  }
  setNight(0);
  return { sun, hemi, rim, setNight };
}
