import * as T from 'three';

// Each layer rolls under at the tips, exposing a narrow scalloped edge of fir
// below the snow. The skirt profile is shared by the guardian and valley trees.
export function firLayer(radius: number, height: number, phase: number, hero = false) {
  const n = hero ? 84 : 42,
    flutes = hero ? 13 : 8;
  const profile = [
    [0.015, -0.18, 0],
    [0.76, -0.42, 0],
    [0.94, -0.49, 0.02],
    [1, -0.43, 0.03],
    [0.94, -0.35, 0.15],
    [0.98, -0.32, 0.95],
    [0.98, -0.25, 1],
    [0.88, -0.14, 1],
    [0.64, 0.01, 1],
    [0.38, 0.24, 1],
    [0.16, 0.46, 1],
    [0.001, 0.61, 1],
  ];
  const points = [],
    uv = [],
    tints = [],
    ids = [];
  const dark = new T.Color(hero ? '#104539' : '#163f40'),
    light = new T.Color(hero ? '#7fb09b' : '#eff8ff');
  for (let j = 0; j < profile.length; j++) {
    const [r, h, t] = profile[j];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 2 * Math.PI,
        b = Math.sin(a * flutes + phase + h * 0.5),
        c = Math.sin(a * 5 + phase * 2);
      const lobe = b * 0.055 + c * 0.055 + 0.037 * Math.sin(a * 3 + phase);
      const d = r * radius * (1 + lobe);
      const y = height * (h - r * r * (b * 0.052 + c * 0.034 + 0.018 * Math.sin(a * 17)));
      points.push(Math.sin(a) * d, y, Math.cos(a) * d);
      uv.push(i / n, j / 11);
      const snow = hero ? t * (0.57 + 0.19 * b) : t;
      const col = dark
        .clone()
        .lerp(light, snow)
        .multiplyScalar(0.78 + 0.22 * r + 0.07 * c);
      tints.push(col.r, col.g, col.b);
      if (i && j) {
        const v = j * (n + 1) + i;
        ids.push(v - n - 2, v - n - 1, v, v - n - 2, v, v - 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  geo.setIndex(ids);
  geo.computeVertexNormals();
  return geo;
}
