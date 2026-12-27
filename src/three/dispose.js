// Frees everything a scene put on the GPU: geometries, materials and their
// textures, the composer's render targets and the WebGL context itself, so
// leaving a page with a 3D view and coming back doesn't pile up contexts
// (browsers keep only about 16 and then drop the oldest).
export function disposeScene({ scene, renderer, composer, controls, observer }) {
  observer?.disconnect();
  controls?.dispose();
  renderer.setAnimationLoop(null);
  const seen = new Set(),
    free = o => {
      if (o && !seen.has(o)) {
        seen.add(o);
        o.dispose?.();
      }
    };
  scene.traverse(o => {
    free(o.geometry);
    for (const m of [o.material].flat())
      if (m) {
        for (const v of Object.values(m)) if (v?.isTexture) free(v);
        free(m);
      }
  });
  if (composer) {
    for (const pass of composer.passes) pass.dispose?.();
    composer.dispose();
  }
  renderer.dispose();
  renderer.forceContextLoss();
  renderer.domElement.remove();
}
