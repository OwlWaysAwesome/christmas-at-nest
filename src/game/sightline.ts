import * as T from 'three';

// Local to the valley. Never change the shared timber palette or the plan preview.
// Project the foreground fragment onto the plane of the avatar, in metres.
// Unlike group visibility, this leaves distant branches, silhouettes and shadows intact.
export function createSightline() {
  const center = { value: new T.Vector3(0, 0, 1) };
  const normal = new WeakMap<T.Material, T.Material>(),
    trunk = new WeakMap<T.Material, T.Material>();
  function variant(source: T.Material, stem: boolean) {
    if (
      source.transparent ||
      !(source instanceof T.MeshStandardMaterial || source instanceof T.MeshBasicMaterial)
    )
      return source;
    const cache = stem ? trunk : normal;
    const existing = cache.get(source);
    if (existing) return existing;
    const mat = source.clone();
    mat.transparent = true;
    mat.depthWrite = true;
    mat.customProgramCacheKey = () => source.customProgramCacheKey() + '|nestSight';
    mat.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile(shader, renderer);
      shader.uniforms.nestFocus = center;
      shader.uniforms.nestStrength = { value: stem ? 0.55 : 0.88 };
      shader.vertexShader =
        'varying vec3 nestView;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n nestView = mvPosition.xyz;',
        );
      shader.fragmentShader =
        'uniform vec3 nestFocus; uniform float nestStrength;\nvarying vec3 nestView;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
      if (nestFocus.z < 0.0 && nestView.z > nestFocus.z) {
        vec2 delta = nestView.xy * (nestFocus.z / min(nestView.z,-0.01)) - nestFocus.xy;
        float mask = 1.0 - smoothstep(0.37, 0.92, length(delta * vec2(1., 0.58)));
        float front = smoothstep(0.06,0.48,nestView.z - nestFocus.z);
        gl_FragColor.a *= 1.0 - nestStrength * front * mask;
      }`,
        );
    };
    cache.set(source, mat);
    source.addEventListener('dispose', () => {
      cache.delete(source);
      mat.dispose();
    });
    return mat;
  }
  function protect(group: T.Object3D, tree = false) {
    group.traverse((o) => {
      if (o instanceof T.Mesh && !Array.isArray(o.material) && o.name !== 'Painted nameplate')
        o.material = variant(o.material, tree && o.parent === group);
    });
  }
  function update(camera: T.PerspectiveCamera, focus: T.Vector3, disabled: boolean) {
    if (disabled) {
      center.value.z = 1;
      return;
    }
    center.value.copy(focus);
    center.value.y += 0.91;
    center.value.applyMatrix4(camera.matrixWorldInverse);
  }
  return { protect, update };
}
