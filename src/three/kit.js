import * as THREE from 'three';

// Small builders for static parts, each adding its mesh to parent: a box, a
// round post and a frame tube. Frames are polylines, straight runs between
// their points, so letter and star corners stay sharp.
export function createKit(parent) {
  function box(w, h, d, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function cylinder(r, h, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  }
  function tube(points, r, mat, radial = 6, perRun = 6, minSegments = 12) {
    const curve = new THREE.CurvePath(),
      v = points.map(p => new THREE.Vector3(...p));
    for (let i = 1; i < v.length; i++) curve.add(new THREE.LineCurve3(v[i - 1], v[i]));
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.max(minSegments, (v.length - 1) * perRun), r, radial, false),
      mat,
    );
    parent.add(mesh);
    return mesh;
  }
  return { box, cylinder, tube };
}
