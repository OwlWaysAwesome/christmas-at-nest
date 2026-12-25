// world-taste hook: lets world-check take the same shots every run.
// Adapted from .agents/skills/world-taste/skills/world-taste/scripts/world-taste-hook.js

export function installWorldTaste({
  camera,
  controls,
  cameras,
  setView,
  setTimeScale,
  beforeShot,
  ready,
} = {}) {
  if (!cameras || (!camera && !setView)) {
    throw new Error(
      'installWorldTaste needs { cameras } and either { camera } (three.js) or { setView } (any engine)',
    );
  }
  if (!setView && !camera.isObject3D) {
    throw new Error(
      'installWorldTaste: { camera } must be a three.js camera. For PlayCanvas or another engine, pass { setView } (see references/check.md).',
    );
  }

  const place =
    setView ??
    ((c) => {
      camera.position.set(...c.position);
      if (controls && controls.target) {
        controls.target.set(...c.target);
        controls.update();
      } else {
        camera.lookAt(...c.target);
      }
      if (c.fov) {
        camera.fov = c.fov;
        camera.updateProjectionMatrix();
      }
    });

  const names = Object.keys(cameras);
  window.__worldTaste = {
    ready: ready ?? new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    cameras: names,
    setCamera(name) {
      const c = cameras[name];
      if (!c) return;
      if (beforeShot) beforeShot(name);
      return place(c, name);
    },
    setTimeScale: setTimeScale || undefined,
  };

  // ?cam=hero starts the page on a named camera (handy for recordings and screenshots)
  const start = new URLSearchParams(location.search).get('cam');
  if (start && cameras[start]) {
    window.__worldTaste.setCamera(start);
  }
}
