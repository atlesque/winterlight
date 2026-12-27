import * as THREE from 'three';
import { OWN_CHANNELS } from '../props.js';
import { HOUSE_STRIPS } from '../original/layout.js';
import { SCREEN_GAMMA } from '../sequences/field.js';

// Our house's bulbs: one instanced mesh; each channel owns a range of bulbs
// with their base colours. setChannels() takes per-channel colour states and
// levels like the original house's scene, setPixels() one colour per bulb.
// Both return whether any colour changed, so the scene knows to redraw.
const OFF = 0.07;
export function createBulbs(scene) {
  const bulbs = [],
    channelBulbs = OWN_CHANNELS.map(() => []);
  OWN_CHANNELS.forEach((c, i) => {
    for (const b of c.bulbs) {
      channelBulbs[i].push(bulbs.length);
      bulbs.push({ ...b, color: new THREE.Color(b.color) });
    }
  });
  const lights = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.029, 8, 6),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      bulbs.length,
    ),
    m4 = new THREE.Matrix4(),
    tmp = new THREE.Color();
  // Bulbs, bloom and drive match the original house's scene (its bulbs seen from
  // its own camera), so every prop is as bright here as there; the house strips
  // get the same 1.3x bulbs as the original's dense strips.
  const STRIP_BULB = 1.3;
  OWN_CHANNELS.forEach((c, i) => {
    if (HOUSE_STRIPS.has(c.id)) for (const k of channelBulbs[i]) bulbs[k].strip = true;
  });
  bulbs.forEach((b, i) => {
    const s = b.size * (b.strip ? STRIP_BULB : 1);
    m4.makeScale(s, s, s).setPosition(...b.pos);
    lights.setMatrixAt(i, m4);
    lights.setColorAt(i, tmp.copy(b.color).multiplyScalar(OFF));
  });
  lights.instanceMatrix.needsUpdate = true;
  scene.add(lights);
  // Warm light the lit props throw on the facade, stronger the more are on.
  const bounce = new THREE.PointLight('#ffd9a0', 0, 9, 2);
  bounce.position.set(6.5, 1.5, 2.6);
  scene.add(bounce);
  const last = new Uint8Array(OWN_CHANNELS.length).fill(255),
    lastLevel = new Uint8Array(OWN_CHANNELS.length);
  let glowSum = 0;
  const channelGlow = new Float32Array(OWN_CHANNELS.length);
  // values: colour per channel (0 off, multicolour 1 yellow / 2 blue / 3 both); levels: brightness 0–100.
  // They are indexed like the original's channels (the cue file), or, with own
  // set, like OWN_CHANNELS, so a sequence can drive the extra mini tree on its own.
  function setChannels(values, levels, brightness = 1, own = false) {
    let dirty = false;
    OWN_CHANNELS.forEach((c, i) => {
      const j = own ? i : c.cueIndex,
        v = values[j],
        l = v ? levels[j] : 0;
      if (v === last[i] && l === lastLevel[i]) return;
      last[i] = v;
      lastLevel[i] = l;
      dirty = true;
      const on = OFF + ((brightness * 2.2 - OFF) * l) / 100;
      let sum = 0;
      for (const k of channelBulbs[i]) {
        const b = bulbs[k],
          lit = !b.hidden && v && (!b.tone || v & b.tone);
        lights.setColorAt(k, tmp.copy(b.color).multiplyScalar(lit ? on : OFF));
        if (lit) sum += (brightness * l) / 100;
      }
      glowSum += sum - channelGlow[i];
      channelGlow[i] = sum;
    });
    if (dirty) {
      lights.instanceColor.needsUpdate = true;
      bounce.intensity = (glowSum / bulbs.length) * 2;
      lastRgb = null;
    }
    return dirty;
  }
  // rgb holds three screen values (0–1) for each bulb, in OWN_CHANNELS order. A
  // full value is as bright as a prop at 100% in setChannels(). A paused sequence
  // hands over the same colours every frame; those change nothing.
  let lastRgb = null,
    lastPixelBrightness = -1;
  function setPixels(rgb, brightness = 1) {
    let dirty = brightness !== lastPixelBrightness || !lastRgb || lastRgb.length !== rgb.length;
    if (!dirty)
      for (let k = 0; k < rgb.length; k++)
        if (rgb[k] !== lastRgb[k]) {
          dirty = true;
          break;
        }
    if (dirty) {
      lastRgb = Float32Array.from(rgb);
      lastPixelBrightness = brightness;
      const drive = brightness * 2.2;
      let sum = 0;
      for (let k = 0; k < bulbs.length; k++) {
        if (bulbs[k].hidden) {
          lights.setColorAt(k, tmp.setRGB(0, 0, 0));
          continue;
        }
        const r = rgb[k * 3] ** SCREEN_GAMMA,
          g = rgb[k * 3 + 1] ** SCREEN_GAMMA,
          b = rgb[k * 3 + 2] ** SCREEN_GAMMA;
        sum += Math.max(r, g, b);
        lights.setColorAt(k, tmp.setRGB(r * drive, g * drive, b * drive));
      }
      lights.instanceColor.needsUpdate = true;
      bounce.intensity = ((sum * brightness) / bulbs.length) * 2;
      last.fill(255);
    }
    return dirty;
  }
  return {
    count: bulbs.length,
    setChannels,
    setPixels,
    reset() {
      last.fill(255);
    },
  };
}
