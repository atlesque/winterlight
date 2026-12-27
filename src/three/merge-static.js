import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Static parts of a scene (walls, trims, frames) are built as many small
// meshes, one draw call each. This bakes each mesh's transform into a copy of
// its geometry and merges meshes that share a material and shadow flags into
// one, so the house draws in a handful of calls. Returns the merged meshes, in
// the parent each group came from.
export function mergeStatic(meshes) {
  const groups = new Map();
  for (const mesh of meshes) {
    if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.parent) continue;
    const g = mesh.geometry,
      attrs = Object.keys(g.attributes).sort().join(),
      key = [
        mesh.parent.uuid,
        mesh.material.uuid,
        mesh.castShadow,
        mesh.receiveShadow,
        mesh.renderOrder,
        mesh.visible,
        attrs,
      ].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mesh);
  }
  const merged = [];
  for (const list of groups.values()) {
    if (list.length < 2) {
      merged.push(list[0]);
      continue;
    }
    const parent = list[0].parent;
    parent.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(parent.matrixWorld).invert();
    // Indexed and non-indexed geometry can't be merged together, so all go non-indexed when they're mixed.
    const mixed = new Set(list.map(m => !!m.geometry.index)).size > 1;
    const geometries = list.map(m => {
      let g = m.geometry.clone();
      if (mixed && g.index) g = g.toNonIndexed();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, m.matrixWorld));
      for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
      return g;
    });
    const geometry = mergeGeometries(geometries, false);
    for (const g of geometries) g.dispose();
    if (!geometry) {
      merged.push(...list);
      continue;
    }
    const mesh = new THREE.Mesh(geometry, list[0].material);
    mesh.castShadow = list[0].castShadow;
    mesh.receiveShadow = list[0].receiveShadow;
    mesh.renderOrder = list[0].renderOrder;
    for (const m of list) {
      parent.remove(m);
      m.geometry.dispose();
    }
    parent.add(mesh);
    merged.push(mesh);
  }
  return merged;
}
