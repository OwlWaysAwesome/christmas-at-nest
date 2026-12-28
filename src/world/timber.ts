import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createBeveledBoxGeometry } from '../stageblock/geo';
import { createMaterialRecipe } from '../stageblock/materials';
import { applySurfaceWeathering } from '../stageblock/weathering';
import type { WorldBuildContext } from './types';
import { cloneRepeatTexture } from './pbrAssets';

export function at<O extends T.Object3D>(parent: T.Object3D, o: O, x: number, y: number, z: number) {
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
export const part = (parent: T.Object3D, x = 0, y = 0, z = 0, a = 0) => {
  const obj = at(parent, new T.Group(), x, y, z);
  obj.rotation.y = a;
  return obj;
};
export function mesh(
  parent: T.Object3D,
  g: T.BufferGeometry,
  m: T.Material,
  x: number,
  y: number,
  z: number,
) {
  const o = at(parent, new T.Mesh(g, m), x, y, z);
  o.castShadow = o.receiveShadow = !(m instanceof T.MeshBasicMaterial);
  return o;
}
const shapes = new Map<string, T.BufferGeometry>();
export function box(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  b = 0.035,
) {
  const k = [w, h, d, b].join('/');
  if (!shapes.has(k)) shapes.set(k, createBeveledBoxGeometry(w, h, d, b, b > 0.09 ? 2 : 1));
  return mesh(parent, shapes.get(k)!, mat, x, y, z);
}
const round = new T.SphereGeometry(1, 10, 7);
export function puff(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  d = w,
) {
  const o = mesh(parent, round, mat, x, y, z);
  o.scale.set(w, h, d);
  return o;
}
export function palette({ pbr }: WorldBuildContext) {
  const wood = cloneRepeatTexture(pbr.oak.map, 0.34, 0.34);
  const grain = cloneRepeatTexture(pbr.oak.normalMap, 0.34, 0.34);
  const frost = cloneRepeatTexture(pbr.snow.normalMap, 0.56, 0.56);
  function timber(color: string) {
    const m = createMaterialRecipe('aged-timber', {
      map: wood,
      normalMap: grain,
      normalScale: 0.22,
      color,
      roughness: 0.76,
    });
    applySurfaceWeathering(m, {
      macroVariation: { strength: 0.1, scale: 1.3 },
      groundContactAo: { groundY: 0.25, height: 0.55 },
      distanceDetail: {
        nearDist: 4,
        farDist: 18,
        scale: 3.5,
        albedoStrength: 0.16,
        normalStrength: 0.35,
      },
    });
    return m;
  }
  const snow = createMaterialRecipe('frosting', {
    color: '#ebf4ff',
    normalMap: frost,
    normalScale: 0.18,
    roughness: 0.89,
    subsurface: { strength: 0.13 },
  });
  const stone = createMaterialRecipe('weathered-concrete', {
    color: '#897979',
    normalMap: frost,
    normalScale: 0.56,
  });
  applySurfaceWeathering(stone, {
    macroVariation: { strength: 0.24, scale: 1.12 },
    groundContactAo: { groundY: 0, height: 0.6 },
    edgeWear: { strength: 0.14 },
  });
  const glass = new T.MeshBasicMaterial({ color: new T.Color(3.7, 1.72, 0.39) });
  const light = new T.MeshBasicMaterial({ color: new T.Color(5.1, 2.25, 0.51) });
  const gold = createMaterialRecipe('metallic-foil', {
    color: '#ffb642',
    metalness: 0.52,
    roughness: 0.34,
  });
  return {
    snow,
    stone,
    glass,
    light,
    gold,
    cedar: timber('#ffb775'),
    oak: timber('#a36140'),
    trim: timber('#733d2c'),
    honey: timber('#ffe2a3'),
    red: timber('#ed5453'),
    pine: timber('#378369'),
  };
}
export type Palette = ReturnType<typeof palette>;

// Bake by material within each visibility group. Animated parts, sprites and
// raycast targets are kept outside these groups.
export function bake(group: T.Group) {
  group.updateWorldMatrix(true, true);
  const inv = group.matrixWorld.clone().invert();
  const bins = new Map<T.Material, T.Mesh[]>();
  group.traverse((o) => {
    if (
      !(o instanceof T.Mesh) ||
      o instanceof T.InstancedMesh ||
      o.geometry.attributes.position.normalized ||
      Array.isArray(o.material)
    )
      return;
    if (!bins.has(o.material)) bins.set(o.material, []);
    bins.get(o.material)!.push(o);
  });
  for (const [m, items] of bins) {
    if (items.length <= 1) continue;
    const pieces = items.map((o) => {
      const geo = o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld));
      if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
      for (const name of Object.keys(geo.attributes))
        if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
      o.removeFromParent();
      return geo;
    });
    const g = mergeGeometries(pieces);
    const batch = mesh(group, g, m, 0, 0, 0);
    batch.name = group.name + ' • ' + (m.name || m.type);
    for (const geo of pieces) geo.dispose();
  }
}
export function lamp(p: T.Object3D, m: Palette, x: number, y: number, z: number, scale = 1) {
  const h = part(p, x, y, z);
  h.scale.setScalar(scale);
  box(h, m.glass, 0, 0, 0, 0.29, 0.42, 0.29);
  for (const s of [-1, 1]) {
    box(h, m.trim, 0, 0.225 * s, 0, 0.39, 0.065, 0.39);
    for (const t of [-1, 1]) box(h, m.oak, 0.142 * s, 0, 0.142 * t, 0.036, 0.43, 0.036);
  }
  mesh(h, new T.CylinderGeometry(0.055, 0.29, 0.17, 4), m.trim, 0, 0.34, 0).rotation.y = Math.PI / 4;
  puff(h, m.gold, 0, 0.45, 0, 0.067);
}
export function haze(
  parent: T.Object3D,
  tex: T.Texture,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  opacity = 0.55,
) {
  const halo = at(
    parent,
    new T.Sprite(
      new T.SpriteMaterial({
        map: tex,
        opacity,
        depthWrite: false,
        blending: T.AdditiveBlending,
        color: '#ffb15f',
      }),
    ),
    x,
    y,
    z,
  );
  halo.scale.set(w, h, 1);
  return halo;
}

export function festoon(g: T.Group, m: Palette, a: T.Vector3, b: T.Vector3, count: number) {
  const mid = a.clone().lerp(b, 0.5);
  mid.y -= 0.62;
  const line = new T.CatmullRomCurve3([a, mid, b]);
  mesh(g, new T.TubeGeometry(line, 16, 0.023, 4), m.trim, 0, 0, 0);
  for (let j = 0; j < count; j++) {
    const p = line.getPointAt((j + 0.5) / count);
    puff(g, m.light, p.x, p.y - 0.07, p.z, 0.079, 0.109, 0.079);
  }
}

export function starShape(tips: number, outer: number, inner: number) {
  const s = new T.Shape();
  for (let i = 0; i < tips * 2; i++) {
    const a = (i * Math.PI) / tips;
    const r = i % 2 ? inner : outer;
    if (i === 0) s.moveTo(Math.sin(a) * r, Math.cos(a) * r);
    else s.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  s.closePath();
  return s;
}
