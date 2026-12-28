import * as THREE from 'three';
import { HOOKS, CIRCLE_WIRES } from '../hooks.js';

export function buildHooks(scene) {
  // What holds the facade props up (src/hooks.js): a cyan ring for each screw eye
  // drilled into the wall, a magenta one for each S-hook over the gutter, a green one for each adhesive hook. They sit
  // just in front of the lights they hold, so they read over them. Off by default.
  const hooks = new THREE.Group();
  hooks.visible = false;
  scene.add(hooks);
  {
    const ring = new THREE.TorusGeometry(0.05, 0.01, 8, 28),
      mats = {
        eye: new THREE.MeshBasicMaterial({ color: new THREE.Color('#38e0ff').multiplyScalar(0.9), toneMapped: false }),
        's-hook': new THREE.MeshBasicMaterial({
          color: new THREE.Color('#ff4fd8').multiplyScalar(0.9),
          toneMapped: false,
        }),
        adhesive: new THREE.MeshBasicMaterial({
          color: new THREE.Color('#7dff6a').multiplyScalar(0.9),
          toneMapped: false,
        }),
      };
    const circleZ = Object.fromEntries(CIRCLE_WIRES.map(w => [w.prop, Math.max(...w.path.map(p => p[2])) + 0.02]));
    for (const {
      prop,
      kind,
      pos: [x, y, z],
    } of HOOKS) {
      const m = new THREE.Mesh(ring, mats[kind]);
      m.position.set(x, y, circleZ[prop] ?? Math.max(z, 0.06) + 0.035);
      hooks.add(m);
    }
    // The circles' stainless wires, from the eyes over the upper bridges and under the lower ones.
    // Drawn in the circle's own plane, just in front, so the sill and frame never hide a stretch.
    const wireMat = new THREE.LineBasicMaterial({ color: '#d8dde3', toneMapped: false });
    for (const w of CIRCLE_WIRES) {
      const z = Math.max(...w.path.map(p => p[2])) + 0.02;
      hooks.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(w.path.map(([x, y]) => new THREE.Vector3(x, y, z))),
          wireMat,
        ),
      );
    }
  }
  return hooks;
}
