import * as THREE from 'three';
import { PROP_LAYOUT } from '../house.js';
import { OWN_CHANNELS } from '../props.js';
import { LETTER_LATHS, LATH } from '../hooks.js';

// What the bulbs hang on: wire frames behind each channel's bulbs, posts under
// the ground strip, the coro letter boards, a pole and base under the tree and
// the letters' two spruce laths.
export function buildFrames(scene, mats, { box, cylinder, tube }) {
  // Wire frames behind each channel's bulbs, posts under the ground strip and a base under the tree.
  const frameMats = {
    frame: mats.frame,
    leaf: new THREE.MeshStandardMaterial({ color: '#1f3a26', roughness: 0.8 }),
    cane: new THREE.MeshStandardMaterial({ color: '#d9d4cc', roughness: 0.6 }),
    coro: new THREE.MeshStandardMaterial({ color: '#cfd3d6', roughness: 0.7, side: THREE.DoubleSide }),
  };
  for (const c of OWN_CHANNELS) {
    const mat = c.kind === 'wreath' ? frameMats.leaf : c.cane ? frameMats.cane : mats.frame,
      r = c.cane ? 0.014 : c.kind === 'strip' ? 0.01 : 0.007;
    for (const points of c.frames) tube(points, r, mat);
    for (const [x, y, z] of c.posts || []) cylinder(0.012, y, x, y / 2, z, mats.frame);
    // A coro letter: the flat white board with its counters cut out.
    if (c.board) {
      const shape = new THREE.Shape(c.board.outline.map(([x, y]) => new THREE.Vector2(x, y)));
      for (const k of c.board.counters) shape.holes.push(new THREE.Path(k.map(([x, y]) => new THREE.Vector2(x, y))));
      const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), frameMats.coro);
      m.position.z = c.board.outline[0][2];
      m.receiveShadow = true;
      scene.add(m);
    }
  }
  const tree = PROP_LAYOUT.tree;
  cylinder(0.02, tree.pole, tree.x, tree.pole / 2, tree.z, mats.frame);
  cylinder(0.12, 0.06, tree.x, 0.03, tree.z, mats.frame);
  // The letters' two spruce laths, one per word, behind the coro.
  const lathMat = new THREE.MeshStandardMaterial({ color: '#8a6b4a', roughness: 0.9 });
  for (const l of LETTER_LATHS)
    box(l.length, LATH.height, LATH.thickness, (l.from[0] + l.to[0]) / 2, l.from[1], l.from[2], lathMat);
}
