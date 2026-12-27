import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// What both houses' scenes start from: a night scene with fog, a tone-mapped
// renderer in host, a perspective camera with damped orbit controls, and a
// composer whose bloom makes the bulbs glow (the same bloom on both houses, so
// a prop looks as bright on one as on the other).
export function createStage(host, { background, fogDensity, exposure, fov, far, shadows = false }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  scene.fog = new THREE.FogExp2(background, fogDensity);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  // Shadows are drawn once and again only when the scene asks (renderer.shadowMap.needsUpdate), since nothing that casts one moves on its own.
  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  host.appendChild(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, far);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  const composer = new EffectComposer(renderer),
    bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.95, 0.5, 0.1);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return { scene, renderer, camera, controls, composer, bloom };
}
