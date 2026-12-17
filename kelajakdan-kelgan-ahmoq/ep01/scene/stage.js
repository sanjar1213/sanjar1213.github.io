// Renderer + post-processing (bloom, grade, vignette, fade) + 2D HUD compositing.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const W = 1080, H = 1920;

// Kills NaN/Inf pixels (half-float overflow) before bloom, which would smear them into black blocks.
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0);
      gl_FragColor = vec4(min(c.rgb, vec3(60.0)), c.a); }`,
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, vignette: { value: 0.35 }, fade: { value: 0 }, flash: { value: 0 },
    flashColor: { value: new THREE.Color(1, 1, 1) }, grain: { value: 0.035 }, seed: { value: 0 },
    tint: { value: new THREE.Color(1, 1, 1) }, sat: { value: 1.08 }, aberr: { value: 0.0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float vignette, fade, flash, grain, seed, sat, aberr; uniform vec3 flashColor, tint;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + seed) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      vec3 c;
      if (aberr > 0.0) {
        c.r = texture2D(tDiffuse, vUv + d * aberr).r; c.g = texture2D(tDiffuse, vUv).g; c.b = texture2D(tDiffuse, vUv - d * aberr).b;
      } else c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299,0.587,0.114));
      c = mix(vec3(l), c, sat) * tint;
      float v = 1.0 - vignette * smoothstep(0.25, 0.85, length(d * vec2(0.9, 1.15)) * 1.25);
      c *= v;
      c += (h(vUv * 1000.0) - 0.5) * grain;
      c = mix(c, flashColor, flash);
      c *= (1.0 - fade);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function createStage() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.setSize(W, H);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, W / H, 0.05, 400);

  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(1); composer.setSize(W, H);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass(SanitizeShader));
  const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.65, 0.45, 2.2);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);

  // 2D HUD + output canvas
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const octx = out.getContext('2d');
  const hud = document.createElement('canvas'); hud.width = W; hud.height = H;
  const hctx = hud.getContext('2d');

  function frame(drawHud) {
    composer.render();
    octx.drawImage(renderer.domElement, 0, 0);
    hctx.clearRect(0, 0, W, H);
    if (drawHud) { drawHud(hctx); octx.drawImage(hud, 0, 0); }
    return out;
  }
  return { renderer, scene, camera, composer, bloom, grade, frame, out };
}
