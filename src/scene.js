import * as THREE from 'three';
import { createStage } from './three/stage.js';
import { createKit } from './three/kit.js';
import { mergeStatic } from './three/merge-static.js';
import { disposeScene } from './three/dispose.js';
import { buildHouse } from './scene/shell.js';
import { buildFrames } from './scene/frames.js';
import { buildWiring } from './scene/wiring.js';
import { buildHooks } from './scene/hooks.js';
import { createBulbs } from './scene/bulbs.js';
import { createMeasures } from './scene/measures.js';

// Our house with the original house's props. The parts are built in
// src/scene/: the house shell, the prop frames, the wiring and hook layers,
// the bulbs and the measuring layer. draw() takes the same per-channel colour
// states and levels as the original house's scene; drawPixels() one colour per bulb.
export function createScene(host) {
  const { scene, renderer, camera, controls, composer } = createStage(host, {
    background: '#070b12',
    fogDensity: 0.018,
    exposure: 0.8,
    fov: 43,
    far: 100,
    shadows: true,
  });
  camera.position.set(14, 9, 20);
  controls.target.set(4.25, 2.8, -1.5);
  controls.minDistance = 5;
  controls.maxDistance = 35;
  controls.maxPolarAngle = Math.PI / 2 - 0.035;
  controls.update();
  const kit = createKit(scene);
  const { hemi, moon, mats, garageDoor } = buildHouse(scene, renderer, kit);
  // Everything so far is the house; overlay mode hides it so only the lights sit over the video.
  // Its many small static meshes are merged per material, which cuts the draw calls from about 150 to a few dozen.
  const houseParts = [
      ...scene.children.filter(o => !o.isMesh || o.isInstancedMesh),
      ...mergeStatic([...scene.children]),
    ],
    background = scene.background,
    fog = scene.fog,
    BLACK = new THREE.Color('#000');
  buildFrames(scene, mats, kit);
  const wiring = buildWiring(scene),
    hooks = buildHooks(scene);
  // A work light in the garage, on with the wiring so the boards read through the open door.
  const garageLight = new THREE.PointLight('#ffd9a8', 0, 9, 1.2);
  garageLight.position.set(2, 1.7, -1);
  scene.add(garageLight);
  const bulbs = createBulbs(scene);
  // The prop frames, posts, laths and the wiring and hook layers are static too.
  mergeStatic(scene.children.filter(o => !houseParts.includes(o)));
  mergeStatic([...wiring.children]);
  mergeStatic([...hooks.children]);
  let aspectFit = 1;
  // The scene is drawn only when something changed: a light, the camera, the
  // door, a layer or the size. A paused show then costs next to nothing.
  let needsRender = true;
  const invalidate = () => {
    needsRender = true;
  };
  const resize = () => {
    needsRender = true;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    const fit = Math.max(1, 1.4 / camera.aspect);
    camera.position
      .sub(controls.target)
      .multiplyScalar(fit / aspectFit)
      .add(controls.target);
    aspectFit = fit;
    controls.maxDistance = Math.max(35, 35 * fit);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  const views = {
    video: [
      [4.25, 4.5, 14],
      [4.25, 3, 0],
    ],
    orbit: [
      [12, 7, 13],
      [4.25, 2.8, -1.5],
    ],
    yard: [
      [9.5, 1.6, 7.5],
      [6.3, 1.3, 1.5],
    ],
    overlay: [
      [4.25, 4.5, 14],
      [4.25, 3, 0],
    ],
    garage: [
      [1.1, 1.1, 2.6],
      [2.8, 0.45, -0.45],
    ],
  };
  let doorOpen = 0;
  // values: colour per channel (0 off, multicolour 1 yellow / 2 blue / 3 both); levels: brightness 0–100,
  // indexed like the cue file's channels, or with own like OWN_CHANNELS.
  const draw = (values, levels, brightness = 1, own = false) =>
    render(bulbs.setChannels(values, levels, brightness, own));
  const drawPixels = (rgb, brightness = 1) => render(bulbs.setPixels(rgb, brightness));
  // Renders only when something changed: the lights (dirty), the garage door,
  // the camera (update() reports moves, damping included) or a layer or size.
  function render(dirty) {
    const open = wiring.visible ? 1 : 0;
    if (open !== doorOpen) {
      doorOpen += (open - doorOpen) * 0.12;
      if (Math.abs(open - doorOpen) < 0.002) doorOpen = open;
      garageDoor.rotation.x = ((doorOpen * Math.PI) / 2) * 0.98;
      garageLight.intensity = doorOpen * 5;
      renderer.shadowMap.needsUpdate = true;
      dirty = true;
    }
    if (controls.update()) dirty = true;
    if (!dirty && !needsRender) return false;
    needsRender = false;
    composer.render();
    return true;
  }
  const setMeasures = createMeasures(scene, invalidate);
  // Where a point of the model lands on the canvas, in CSS pixels, and whether it is in front of the camera.
  const projected = new THREE.Vector3();
  function project(p) {
    projected.set(...p).project(camera);
    const r = renderer.domElement;
    return {
      x: ((projected.x + 1) / 2) * r.clientWidth,
      y: ((1 - projected.y) / 2) * r.clientHeight,
      visible: projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05,
    };
  }
  // Light the house as at dusk, so the walls and openings read while measuring.
  function setDusk(on) {
    needsRender = true;
    hemi.intensity = on ? 0.85 : 0.12;
    moon.intensity = on ? 1.1 : 0.22;
    fog.density = on ? 0.006 : 0.018;
    background.set(on ? '#141d2b' : '#070b12');
    fog.color.copy(background);
  }
  function look(pos, target) {
    needsRender = true;
    camera.position.set(...pos);
    controls.target.set(...target);
    camera.position.sub(controls.target).multiplyScalar(aspectFit).add(controls.target);
    controls.update();
  }
  return {
    draw,
    drawPixels,
    bulbCount: bulbs.count,
    setMeasures,
    project,
    setDusk,
    look,
    setBrightness() {
      bulbs.reset();
    },
    setWiring(on) {
      wiring.visible = on;
      needsRender = true;
    },
    setHooks(on) {
      hooks.visible = on;
      needsRender = true;
    },
    invalidate,
    dispose() {
      disposeScene({ scene, renderer, composer, controls, observer });
    },
    view(name) {
      needsRender = true;
      const overlay = name === 'overlay';
      for (const o of houseParts) o.visible = !overlay;
      scene.background = overlay ? BLACK : background;
      scene.fog = overlay ? null : fog;
      camera.position.set(...views[name][0]);
      controls.target.set(...views[name][1]);
      camera.position.sub(controls.target).multiplyScalar(aspectFit).add(controls.target);
      controls.update();
    },
    snapshot() {
      composer.render();
      return renderer.domElement.toDataURL('image/png');
    },
  };
}
