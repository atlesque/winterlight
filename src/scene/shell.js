import * as THREE from 'three';
import { HOUSE } from '../house.js';

// Our house's shell: the night lights, the brick house and garage with their
// roofs, the up-and-over garage door, windows and front door, the forecourt,
// the planted bushes and the mailbox. Everything it adds is static except the
// garage door, which the scene swings open with the wiring layer.
export function buildHouse(scene, renderer, { box }) {
  // A dark night: the moon and sky only sketch the house in, so the lights carry the scene.
  const hemi = new THREE.HemisphereLight('#8ea6d6', '#2a2422', 0.12);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight('#a6bff2', 0.22);
  moon.position.set(-8, 15, 7);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.camera.left = -16;
  moon.shadow.camera.right = 16;
  moon.shadow.camera.top = 12;
  moon.shadow.camera.bottom = -12;
  scene.add(moon);
  const mats = {
    snow: new THREE.MeshStandardMaterial({ color: '#8a949e', roughness: 0.85 }),
    dark: new THREE.MeshStandardMaterial({ color: '#22252b', roughness: 0.62 }),
    metal: new THREE.MeshStandardMaterial({ color: '#5b626e', metalness: 0.3, roughness: 0.65 }),
    trim: new THREE.MeshStandardMaterial({ color: '#bac5ca', roughness: 0.7 }),
    path: new THREE.MeshStandardMaterial({ color: '#505b62', roughness: 0.7 }),
    soil: new THREE.MeshStandardMaterial({ color: '#4b514d', roughness: 1 }),
    frame: new THREE.MeshStandardMaterial({ color: '#1b222a', roughness: 0.8 }),
  };
  function brickTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const c = canvas.getContext('2d');
    c.fillStyle = '#765a50';
    c.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 16; row++)
      for (let col = -1; col < 8; col++) {
        let seed = (row * 71 + col * 33 + 123) & 255;
        c.fillStyle = `rgb(${112 + (seed % 24)},${61 + (seed % 17)},${42 + (seed % 15)})`;
        c.fillRect(col * 80 + (row % 2 ? 40 : 0) + 2, row * 32 + 2, 76, 28);
      }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1.4);
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }
  const brick = new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.92 });
  box(60, 0.15, 50, 0, -0.13, 5, mats.snow);
  const roofMat = new THREE.MeshStandardMaterial({ color: '#55535a', roughness: 0.94 });
  function roof(x, width, depth, eaves, ridge) {
    const cross = new THREE.Shape();
    cross.moveTo(0, eaves);
    cross.lineTo(-depth / 2, ridge);
    cross.lineTo(-depth, eaves);
    cross.closePath();
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(cross, { depth: width, bevelEnabled: false }), roofMat);
    // Shape coordinates become world z/y; extrusion runs across the frontage.
    mesh.rotation.y = -Math.PI / 2;
    mesh.position.x = x + width;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const mainWidth = HOUSE.width - HOUSE.garageWidth;
  box(mainWidth, HOUSE.eaves, HOUSE.depth, HOUSE.garageWidth + mainWidth / 2, HOUSE.eaves / 2, -HOUSE.depth / 2, brick);
  roof(HOUSE.garageWidth, mainWidth, HOUSE.depth, HOUSE.eaves, HOUSE.ridge);
  // The garage is a hollow shell behind its door, so the door can open onto the show's boxes inside.
  {
    const W = HOUSE.garageWidth,
      H = HOUSE.garageHeight,
      D = HOUSE.garageDepth,
      T = 0.12,
      g = HOUSE.garage,
      left = g.x - g.width / 2,
      right = g.x + g.width / 2;
    box(T, H, D, T / 2, H / 2, -D / 2, brick);
    box(T, H, D, W - T / 2, H / 2, -D / 2, brick);
    box(W, H, T, W / 2, H / 2, -D + T / 2, brick);
    box(W, T, D, W / 2, H - T / 2, -D / 2, brick);
    box(left, H, T, left / 2, H / 2, -T / 2, brick);
    box(W - right, H, T, (W + right) / 2, H / 2, -T / 2, brick);
    box(g.width, H - g.height, T, g.x, (H + g.height) / 2, -T / 2, brick);
    box(
      W - 2 * T,
      0.02,
      D - 2 * T,
      W / 2,
      0.012,
      -D / 2,
      new THREE.MeshStandardMaterial({ color: '#6d6a64', roughness: 0.95 }),
    );
  }
  roof(0, HOUSE.garageWidth, HOUSE.garageDepth, HOUSE.garageHeight, 4.25);
  for (const [x, w, h, d] of [
    [HOUSE.garageWidth + mainWidth / 2, mainWidth, HOUSE.eaves, HOUSE.depth],
    [HOUSE.garageWidth / 2, HOUSE.garageWidth, HOUSE.garageHeight, HOUSE.garageDepth],
  ]) {
    box(w + 0.12, 0.16, d + 0.14, x, h, -d / 2, mats.trim);
  }
  const garage = HOUSE.garage;
  // An up-and-over door: it swings up about its top edge to lie under the garage ceiling.
  const garageDoor = new THREE.Group();
  garageDoor.position.set(garage.x, garage.height, 0.01);
  scene.add(garageDoor);
  const doorPanel = (w, h, d, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(0, y - garage.height, z);
    m.castShadow = true;
    m.receiveShadow = true;
    garageDoor.add(m);
  };
  doorPanel(garage.width, garage.height, 0.09, garage.height / 2, 0, mats.dark);
  for (let j = 0; j < 12; j++) doorPanel(garage.width - 0.06, 0.018, 0.025, 0.12 + j * 0.18, 0.061, mats.metal);
  const glass = new THREE.MeshStandardMaterial({
    color: '#4c4032',
    emissive: '#e6aa58',
    emissiveIntensity: 0.1,
    roughness: 0.4,
    metalness: 0.15,
  });
  function window(x, y, w, h) {
    box(w + 0.17, h + 0.17, 0.15, x, y, 0.025, mats.dark);
    box(w, h, 0.07, x, y, 0.12, glass);
    if (w > 0.5) box(0.05, h, 0.08, x, y, 0.175, mats.dark);
    box(w + 0.25, 0.08, 0.26, x, y - h / 2 - 0.07, 0.12, mats.trim);
  }
  for (const opening of HOUSE.windows) window(opening.x, opening.y, opening.width, opening.height);
  const door = HOUSE.door;
  box(door.width + 0.16, door.height + 0.12, 0.12, door.x, door.height / 2, 0.04, mats.trim);
  box(door.width, door.height, 0.14, door.x, door.height / 2, 0.14, mats.dark);
  for (const y of [0.55, 1.6]) box(door.width - 0.25, 0.8, 0.025, door.x, y, 0.223, glass);
  box(0.025, 0.18, 0.04, door.x + 0.4, 1.1, 0.23, mats.metal);
  // One level forecourt across the full frontage; access zones only guide prop placement.
  box(HOUSE.width, 0.035, HOUSE.forecourtDepth, HOUSE.width / 2, 0.005, HOUSE.forecourtDepth / 2, mats.path);
  // Planting tiles: dark mulch flush with the paving under a full, cube-clipped variegated shrub.
  const mulch = new THREE.MeshStandardMaterial({ color: '#2e2620', roughness: 1 });
  const leafColors = ['#4f6b3e', '#5d7a4a', '#7f9666', '#d3d6b4'].map(c => new THREE.Color(c));
  const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true });
  const leafGeo = new THREE.IcosahedronGeometry(1, 0),
    leaf = new THREE.Object3D();
  const leaves = [];
  HOUSE.planters.tiles.forEach((tile, t) => {
    const { size, bush } = HOUSE.planters,
      half = bush / 2;
    box(size, 0.024, size, tile.x, 0.025, tile.z, mulch);
    box(
      bush * 0.9,
      bush * 0.92,
      bush * 0.9,
      tile.x,
      0.037 + bush * 0.46,
      tile.z,
      new THREE.MeshStandardMaterial({ color: '#3c5530', roughness: 0.95 }),
    );
    let seed = t * 977 + 31;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // Leaf clusters cover the top and four sides on a jittered grid, so the outline reads as a clipped block.
    const steps = 7;
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= steps; j++) {
        const u = -half + (bush * i) / steps,
          v = (bush * j) / steps;
        const faces = [
          [u, 0.037 + v, half],
          [u, 0.037 + v, -half],
          [half, 0.037 + v, u],
          [-half, 0.037 + v, u],
        ];
        if (j < steps) for (const f of faces) leaves.push([tile.x + f[0], f[1], tile.z + f[2], rand]);
        leaves.push([tile.x + u, 0.037 + bush, tile.z - half + (bush * j) / steps, rand]);
      }
  });
  const mesh = new THREE.InstancedMesh(leafGeo, leafMat, leaves.length);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  leaves.forEach((p, i) => {
    const rand = p[3],
      j = () => (rand() - 0.5) * 0.05;
    leaf.position.set(p[0] + j(), p[1] + j(), p[2] + j());
    leaf.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    leaf.scale.setScalar(0.055 + 0.03 * rand());
    leaf.updateMatrix();
    mesh.setMatrixAt(i, leaf.matrix);
    mesh.setColorAt(i, leafColors[Math.floor(rand() * leafColors.length)]);
  });
  scene.add(mesh);
  const mailbox = HOUSE.mailbox;
  const concrete = new THREE.MeshStandardMaterial({ color: '#97968e', roughness: 1 });
  box(mailbox.width, mailbox.height, mailbox.depth, mailbox.x, mailbox.height / 2 + 0.023, mailbox.z, concrete);
  box(mailbox.width + 0.04, 0.045, mailbox.depth + 0.02, mailbox.x, mailbox.height + 0.025, mailbox.z, concrete);
  // Street-facing letter slot and small metal surround.
  const mailboxFront = mailbox.z + mailbox.depth / 2;
  box(0.39, 0.085, 0.014, mailbox.x, 0.84, mailboxFront + 0.008, mats.metal);
  box(0.34, 0.035, 0.018, mailbox.x, 0.845, mailboxFront + 0.018, mats.dark);
  return { hemi, moon, mats, garageDoor };
}
