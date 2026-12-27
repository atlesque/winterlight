import * as THREE from 'three';

export function createMeasures(scene, invalidate) {
  // The measuring layer (the measure page): a dimension line per tape
  // measurement with end ticks, amber while still to measure and green once
  // measured; the selected one is thicker and drawn over everything. The page
  // puts its own labels on the lines with project().
  const measureGroup = new THREE.Group();
  scene.add(measureGroup);
  function setMeasures(list) {
    invalidate();
    for (const o of [...measureGroup.children]) {
      measureGroup.remove(o);
      o.geometry?.dispose();
      o.material?.dispose();
    }
    for (const m of list) {
      const color = new THREE.Color(m.done ? '#5fe39a' : '#ffb347').multiplyScalar(m.active ? 0.9 : 0.45),
        mat = new THREE.MeshBasicMaterial({ color, toneMapped: false, depthTest: !m.active });
      const a = new THREE.Vector3(...m.from),
        b = new THREE.Vector3(...m.to),
        dir = b.clone().sub(a),
        len = dir.length(),
        r = m.active ? 0.013 : 0.008;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
      bar.position.copy(a).add(b).multiplyScalar(0.5);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      bar.renderOrder = m.active ? 15 : 5;
      measureGroup.add(bar);
      // End ticks across the line, in the facade's plane or flat on the ground.
      const side =
        Math.abs(dir.y) > 0.5 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(dir).normalize();
      for (const end of [a, b]) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.16, 6), mat);
        t.position.copy(end);
        t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), side);
        t.renderOrder = bar.renderOrder;
        measureGroup.add(t);
      }
    }
  }
  return setMeasures;
}
