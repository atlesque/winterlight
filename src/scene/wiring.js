import * as THREE from 'three';
import { HOUSE } from '../house.js';
import { OWN_CHANNELS } from '../props.js';
import { WIRING, WIRE_COLORS } from '../wiring/plan.js';
import { createKit } from '../three/kit.js';

export function buildWiring(scene) {
  // The wiring layer, hidden until switched on: each controller port's data
  // cable in its own colour from the garage, and the power injection points
  // with their feeds (src/wiring/plan.js).
  const wiring = new THREE.Group();
  wiring.visible = false;
  scene.add(wiring);
  const wireMat = color => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(0.38) });
  const kit = createKit(wiring),
    wire = (points, r, mat) => kit.tube(points, r, mat, 5, 4, 0);
  function tag(text, pos, color = '#f6efe2') {
    const canvas = document.createElement('canvas'),
      c = canvas.getContext('2d'),
      font = '600 30px system-ui, sans-serif';
    c.font = font;
    canvas.width = Math.ceil(c.measureText(text).width) + 28;
    canvas.height = 46;
    c.font = font;
    c.fillStyle = 'rgba(8,14,26,.82)';
    c.beginPath();
    c.roundRect(0, 0, canvas.width, canvas.height, 12);
    c.fill();
    c.fillStyle = color;
    c.textBaseline = 'middle';
    c.fillText(text, 14, 24);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#a3a3a3', depthTest: false }));
    sprite.renderOrder = 10;
    sprite.scale.set((canvas.width / canvas.height) * 0.3, 0.3, 1);
    sprite.position.set(...pos);
    wiring.add(sprite);
  }
  const powerMat = wireMat(WIRE_COLORS.power),
    node = new THREE.SphereGeometry(0.045, 10, 8),
    injectMat = new THREE.MeshBasicMaterial({ color: WIRE_COLORS.power });
  for (const z of WIRING.zones) {
    for (const port of z.ports) {
      const mat = wireMat(port.color);
      for (const seg of port.segments) wire(seg, 0.01, mat);
    }
    for (const port of z.ports)
      for (const inj of port.injections) {
        wire(inj.path, 0.008, powerMat);
        const m = new THREE.Mesh(node, injectMat);
        m.position.set(...inj.pos);
        wiring.add(m);
      }
  }
  // The pixel order inside each prop (the pixel order page): a thin line from
  // pixel to pixel in data order, a green dot on pixel 1 where the IN pigtail
  // goes and a red one on the last pixel, the OUT pigtail.
  const byId = Object.fromEntries(OWN_CHANNELS.map(c => [c.id, c])),
    endDot = new THREE.SphereGeometry(0.028, 10, 8);
  const inMat = new THREE.MeshBasicMaterial({ color: '#5fe08a' }),
    outMat = new THREE.MeshBasicMaterial({ color: '#ff6b6b' });
  for (const z of WIRING.zones)
    for (const port of z.ports) {
      const lineMat = new THREE.LineBasicMaterial({ color: new THREE.Color(port.color).multiplyScalar(0.75) });
      for (const p of port.props) {
        const c = byId[p.id],
          pts = c.bulbs.map(b => new THREE.Vector3(...b.pos));
        wiring.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
        for (const [pos, mat] of [
          [c.bulbs[0].pos, inMat],
          [c.bulbs.at(-1).pos, outMat],
        ]) {
          const m = new THREE.Mesh(endDot, mat);
          m.position.set(...pos);
          wiring.add(m);
        }
      }
    }
  // Inside the garage: a wall board low on the right-hand wall, its front edge
  // at the corner beside the garage door's right end, with the facade controller
  // and its power supplies, and the show computer and switch on a shelf above it.
  // Every cable drops to the floor, runs the few centimetres to the door and goes
  // out under its rubber flap, then up the brick pier outside: no hole is drilled.
  // The garden box stands outdoors behind the front-left bush, fed by a mains and
  // a network cable from the garage the same way (src/wiring/plan.js).
  const IN_X = HOUSE.garageWidth - 0.12,
    FLOOR = 0.02,
    INSIDE = -0.06,
    OUTSIDE = 0.07,
    DOOR_R = HOUSE.garage.x + HOUSE.garage.width / 2;
  const ply = new THREE.MeshStandardMaterial({ color: '#8a6b4a', roughness: 0.9 }),
    ctrlMat = new THREE.MeshStandardMaterial({ color: '#24303f', roughness: 0.5 }),
    psuMat = new THREE.MeshStandardMaterial({ color: '#9aa3ad', metalness: 0.5, roughness: 0.4 });
  const part = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    wiring.add(m);
    return m;
  };
  // From a point on the board: out from the wall, down to the floor, forward to the door, under its flap and over to the foot of the pier.
  const outUnder = (from, o, end) => [
    from,
    [from[0] - o, from[1], from[2]],
    [from[0] - o, FLOOR + o * 0.05, from[2]],
    [from[0] - o, FLOOR + o * 0.05, INSIDE],
    [DOOR_R - 0.04 - o * 0.5, FLOOR + o * 0.05, INSIDE],
    [DOOR_R - 0.04 - o * 0.5, FLOOR, OUTSIDE],
    [end[0], FLOOR, OUTSIDE],
    end,
  ];
  part(0.02, 0.4, 0.6, IN_X - 0.01, 0.5, -0.5, ply);
  WIRING.zones
    .filter(z => !z.outdoor)
    .forEach((z, k) => {
      const zc = -0.66 - k * 0.75,
        cx = IN_X - 0.05;
      part(0.07, 0.22, 0.15, cx, 0.5, zc, ctrlMat);
      z.psus.forEach((s, n) => part(0.05, 0.21, 0.11, IN_X - 0.045, 0.56, -0.28 - n * 0.13, psuMat));
      z.ports.forEach((port, i) => {
        const start = port.segments[0][0],
          y = 0.42 + (i - z.ports.length / 2) * 0.02,
          o = 0.04 + (k * 6 + i) * 0.018;
        wire(outUnder([cx - 0.035, y, zc], o, start), 0.009, wireMat(port.color));
      });
      z.ports.forEach(port =>
        port.injections.forEach((inj, n) => {
          const start = inj.path[0];
          wire(outUnder([IN_X - 0.07, 0.45, -0.28], 0.18 + n * 0.012, start), 0.007, powerMat);
        }),
      );
    });
  part(0.4, 0.02, 0.3, IN_X - 0.15, 1.0, -0.5, ply);
  part(0.07, 0.03, 0.1, IN_X - 0.1, 1.025, -0.42, ctrlMat);
  part(0.16, 0.03, 0.08, IN_X - 0.2, 1.025, -0.6, ctrlMat);
  tag('Facade controller, power supplies, show computer', [IN_X - 0.3, 1.35, -0.9]);
  // The rubber flap along the bottom of the garage door, which closes over the cables.
  part(
    HOUSE.garage.width,
    0.02,
    0.03,
    HOUSE.garage.x,
    0.01,
    0.07,
    new THREE.MeshStandardMaterial({ color: '#1b1f24', roughness: 0.8 }),
  );
  const boxMat = new THREE.MeshStandardMaterial({ color: '#c9ced4', roughness: 0.55 }),
    brickMat = new THREE.MeshStandardMaterial({ color: '#7c8288', roughness: 0.9 });
  for (const z of WIRING.zones.filter(z => z.outdoor)) {
    const [bx, , bz] = z.box;
    for (const dz of [-0.08, 0.08]) part(0.22, 0.08, 0.11, bx, 0.04, bz + dz, brickMat);
    part(0.17, 0.3, 0.4, bx, 0.08 + 0.15, bz, boxMat);
    tag('Garden box', [bx, 0.6, bz]);
    // Its feed from the garage: mains and network, out under the garage door, up the pier and over the front door.
    const outMains = wireMat(WIRE_COLORS.mains),
      outNet = wireMat(WIRE_COLORS.network);
    wire(z.feed.mains, 0.009, outMains);
    wire(z.feed.network, 0.008, outNet);
    wire(outUnder([IN_X - 0.02, 0.3, -0.75], 0.3, z.feed.mains[0]), 0.009, outMains);
    wire(outUnder([IN_X - 0.2, 1.0, -0.6], 0.34, z.feed.network[0]), 0.008, outNet);
  }
  return wiring;
}
