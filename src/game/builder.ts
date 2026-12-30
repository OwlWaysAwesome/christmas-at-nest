import { lots, lotAt, siteError } from '../../server/valley.mjs';
import { christmasDecor, ornaments } from './christmasDecor';
import { placementProblem } from './furniture';
import { winterObstacles } from './winterPastimes';
import { createSightline } from './sightline';
import { distantHome, modularHome } from './modularHome';
import {
  type Plan,
  exteriorOf,
  mount,
  itemHeight,
  editPiece,
  decorSpots,
  sameSpot,
  blankPlan,
  halfSpan,
  roomLimit,
  migratePlan,
  migrateBuild,
  entrance,
  itemRadius,
  floorAt,
  furnitureFits,
  outer,
  pitch,
  planError,
  seams,
  timber,
} from '../../server/plan.mjs';
import * as T from 'three';
import { at, bake, box, haze, lamp, mesh, palette, part, puff } from '../world/timber';
import { firLayer } from '../world/fir';
import { createBonfireFlameMesh } from '../world/flame';
import { isOnFrozenPond, terrainHeightAt } from '../world/env';
import type { WorldBuildContext } from '../world/types';
import { contact } from './yard';
import {
  villageBuildings as cottages,
  cottageDoorPose,
  nearbyPines,
  postSites,
  landmarks,
  trails,
  hilltop,
  streamX,
} from './layout';
import { home, localPoint, halfDepth as D, halfWidth as W, deck } from './homestead';
import { forestry } from './forestry';
import { trail, trailHares } from './trail';
import type { BuildRecord, RoomItem } from './net';

export type ResourceKind = 'timber';
export type Inventory = Record<ResourceKind, number>;
export type BuildCategory = 'houses' | 'decor' | 'lights' | 'furniture' | 'christmas';

export interface BuildCatalogItem {
  kind: string;
  name: string;
  category: BuildCategory;
  isHouse?: boolean;
  cost: Partial<Inventory>;
  footprint: number; // collision / spacing radius
  boxCollider?: [number, number]; // [width, depth] for houses
  roofHeight?: number;
}

export const BUILD_CATALOG: BuildCatalogItem[] = [
  {
    kind: 'house_custom',
    name: 'Draw layout',
    category: 'houses',
    isHouse: true,
    cost: { timber: 1 },
    footprint: 7.43,
  },
  // Keep old models available when reading pre-planner saves.
  {
    kind: 'house_cabin',
    name: 'Timber Cabin',
    category: 'houses',
    isHouse: true,
    cost: { timber: 8 },
    footprint: 3.95,
    boxCollider: [6.4, 5.6],
  },
  {
    kind: 'house_aframe',
    name: 'Alpine A-Frame',
    category: 'houses',
    isHouse: true,
    cost: { timber: 8 },
    footprint: 3.95,
    boxCollider: [6.4, 5.6],
  },
  {
    kind: 'house_cottage',
    name: 'Honey Cottage',
    category: 'houses',
    isHouse: true,
    cost: { timber: 8 },
    footprint: 3.95,
    boxCollider: [6.4, 5.6],
  },
  // Decor & Trees (uses existing GLB props & Nest firLayer pines)
  {
    kind: 'tree_festive',
    name: 'Christmas Tree',
    category: 'decor',
    cost: { timber: 2 },
    footprint: itemRadius.tree_festive,
  },
  {
    kind: 'tree_pine',
    name: 'Snowy Pine',
    category: 'decor',
    cost: { timber: 2 },
    footprint: 1.15,
  },
  {
    kind: 'snowman',
    name: 'Snowman',
    category: 'decor',
    cost: { timber: 1 },
    footprint: 0.72,
  },
  {
    kind: 'presents',
    name: 'Gift Pile',
    category: 'decor',
    cost: { timber: 1 },
    footprint: itemRadius.presents,
  },
  {
    kind: 'arch',
    name: 'Garland Arch',
    category: 'decor',
    cost: { timber: 3 },
    footprint: 1.65,
  },
  // Lights & Warmth
  {
    kind: 'lantern_post',
    name: 'Lantern Post',
    category: 'lights',
    cost: { timber: 2 },
    footprint: 0.42,
  },
  {
    kind: 'campfire',
    name: 'Campfire',
    category: 'lights',
    cost: { timber: 2 },
    footprint: 1.05,
  },
  {
    kind: 'fence',
    name: 'Wooden Fence',
    category: 'lights',
    cost: { timber: 1 },
    footprint: 0.55,
  },
  ...Object.entries({
    fireplace: 'Stone fireplace',
    couch: 'Cozy couch',
    rug: 'Woven wool rug',
    dining: 'Holiday dining table',
    bed: 'Warm bed',
    lamp: 'Floor lamp',
    painting: 'Framed winter painting',
  }).map(([kind, name]) => ({
    kind,
    name,
    category: 'furniture' as const,
    cost: { timber: ['fireplace', 'bed', 'couch', 'dining'].includes(kind) ? 2 : 1 },
    footprint: itemRadius[kind],
  })),
  ...Object.entries(ornaments).map(([kind, name]) => ({
    kind,
    name,
    category: 'christmas' as const,
    cost: { timber: 1 },
    footprint: 0,
  })),
  // Cozy Furniture (uses existing GLB furniture)
  {
    kind: 'bench',
    name: 'Timber Bench',
    category: 'furniture',
    cost: { timber: 1 },
    footprint: itemRadius.bench,
  },
  {
    kind: 'armchair',
    name: 'Fireside Chair',
    category: 'furniture',
    cost: { timber: 2 },
    footprint: itemRadius.armchair,
  },
  {
    kind: 'table',
    name: 'Cocoa Table',
    category: 'furniture',
    cost: { timber: 2 },
    footprint: itemRadius.table,
  },
  {
    kind: 'bookcase',
    name: 'Bookshelf',
    category: 'furniture',
    cost: { timber: 2 },
    footprint: itemRadius.bookcase,
  },
  {
    kind: 'stool',
    name: 'Knit pouf',
    category: 'furniture',
    cost: { timber: 1 },
    footprint: itemRadius.stool,
  },
];

export const HOUSE_ACCENTS = [
  { name: 'Cranberry', hex: '#b8323e' },
  { name: 'Alpine Pine', hex: '#286c57' },
  { name: 'Warm Cedar', hex: '#b96935' },
  { name: 'Midnight Blue', hex: '#2d4f7c' },
  { name: 'Hearth Gold', hex: '#c88b2e' },
];

const INV_STORAGE_KEY = 'nest_woodlot_v2';
function loadInventory(): Inventory {
  try {
    const old = JSON.parse(localStorage.getItem('nest_craft_inventory_v1') || 'null');
    const count = Number(localStorage.getItem(INV_STORAGE_KEY) ?? old?.timber ?? 0);
    if (Number.isFinite(count)) return { timber: Math.max(0, Math.floor(count)) };
  } catch {}
  return { timber: 0 };
}
export function formatCost(cost: Partial<Inventory>) {
  return (cost.timber ?? 0) + ' timber';
}
type PlacedEntry = {
  record: BuildRecord;
  spec: BuildCatalogItem;
  root: T.Group;
  distant?: ReturnType<typeof distantHome>;
  house?: ReturnType<typeof home> | ReturnType<typeof modularHome>;
  flameMat?: T.ShaderMaterial;
  flameLight?: T.PointLight;
  fires: T.ShaderMaterial[];
  age: number;
};
export type BuilderHandle = Awaited<ReturnType<typeof createWorldBuilder>>;
export type Pick = { record: BuildRecord; index?: number };
export function getSpec(kind: string) {
  return BUILD_CATALOG.find((c) => c.kind === kind)!;
}
export function indoors(kind: string) {
  return (
    !!mount(kind) ||
    getSpec(kind)?.category === 'furniture' ||
    kind === 'presents' ||
    kind === 'tree_festive'
  );
}
export function costOf(r: BuildRecord) {
  return {
    timber:
      (r.layout ? timber(r.layout) : (getSpec(r.kind).cost.timber ?? 0)) +
      (r.room ?? []).reduce((n, item) => n + (getSpec(item.kind)?.cost.timber ?? 0), 0),
  };
}
export async function createWorldBuilder(ctx: WorldBuildContext, shadowTex: T.Texture) {
  const group = new T.Group();
  group.name = 'PlayerVillageCreations';
  ctx.scene.add(group);

  const placedGroup = part(group);
  const nodesGroup = part(group);
  const ghostGroup = part(group);
  ghostGroup.visible = false;

  const m = palette(ctx);
  const halo = ctx.pbr.warmHaloMap;
  const festive = christmasDecor(m, halo);
  const pack = await ctx.gltfLoader.loadAsync('./assets/christmas_cottage.glb');

  // Shared pine tiers for Snowy Pine props
  const pineMat = new T.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    normalMap: ctx.pbr.snow.normalMap,
    normalScale: new T.Vector2(0.18, 0.18),
    roughness: 0.88,
    emissive: '#132638',
    emissiveIntensity: 0.32,
  });
  const pineTiers = [0, 1, 2, 3].map((j) =>
    firLayer([1.52, 1.28, 1.0, 0.72][j], 1.72 - 0.05 * j, 1.74 * j),
  );

  function cloneGlbProp(prefix: string, targetHeight: number): T.Group {
    const src = pack.scene.children.find((o) => o.name.startsWith(prefix));
    const wrap = new T.Group();
    if (!src) return wrap;
    const node = src.clone(true);
    node.position.set(0, 0, 0);
    node.rotation.set(0, 0, 0);
    const bounds = new T.Box3().setFromObject(node);
    const h = Math.max(0.05, bounds.max.y - bounds.min.y);
    node.scale.multiplyScalar(targetHeight / h);
    bounds.setFromObject(node);
    const center = bounds.getCenter(new T.Vector3());
    node.position.set(-center.x, -bounds.min.y, -center.z);
    node.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    wrap.add(node);
    return wrap;
  }

  function buildPropModel(
    kind: string,
    accentHex = '#b8323e',
    isGhost = false,
  ): { root: T.Group; flameMat?: T.ShaderMaterial; flameLight?: T.PointLight } {
    if (mount(kind)) return { root: festive(kind) };
    if (kind.startsWith('house_')) return home(m, kind, accentHex, isGhost);

    const g = new T.Group();
    let flameMat: T.ShaderMaterial | undefined;
    let flameLight: T.PointLight | undefined;

    if (kind === 'fireplace') {
      box(g, m.trim, 0, 0.65, -0.23, 1.55, 1.27, 0.2);
      box(g, m.stone, 0, 0.09, 0, 1.63, 0.18, 0.74);
      for (const s of [-1, 1])
        for (let j = 0; j < 4; j++)
          box(g, m.stone, s * 0.615, 0.29 + j * 0.26, 0, 0.34, 0.27, 0.63, 0.045);
      box(g, m.oak, 0, 1.25, 0, 1.7, 0.19, 0.75);
      box(g, m.gold, 0, 0.36, 0.325, 1.1, 0.046, 0.04);
      for (const x of [-0.32, 0, 0.32]) box(g, m.oak, x, 0.231, 0, 0.19, 0.15, 0.5);
      bake(g);
      if (!isGhost) {
        const fire = createBonfireFlameMesh();
        fire.mesh.scale.setScalar(0.35);
        at(g, fire.mesh, 0, 0.22, 0.04);
        flameMat = fire.material;
      }
    } else if (kind === 'rug') {
      box(g, m.red, 0, 0, 0, 2.38, 0.025, 1.56, 0);
      for (const s of [-1, 1]) {
        box(g, m.honey, 0, 0.014, s * 0.65, 2.16, 0.006, 0.042, 0);
        box(g, m.honey, s * 1.06, 0.014, 0, 0.04, 0.006, 1.34, 0);
        for (let j = -9; j <= 9; j++) box(g, m.snow, s * 1.22, 0, j * 0.077, 0.11, 0.012, 0.034, 0);
        for (let j = -3; j <= 3; j++)
          box(g, m.honey, j * 0.276, 0.014, s * 0.4, 0.109, 0.01, 0.109, 0).rotation.y =
            Math.PI / 4;
      }
      bake(g);
    } else if (kind === 'couch' || kind === 'bed' || kind === 'dining') {
      const bed = kind === 'bed',
        table = kind === 'dining',
        width = bed ? 1.36 : 1.81,
        depth = bed ? 1.97 : 0.88,
        h = table ? 0.79 : 0.36;
      for (const s of [-1, 1])
        for (const t of [-1, 1])
          box(g, m.trim, s * (width / 2 - 0.12), h / 2, t * (depth / 2 - 0.1), 0.102, h, 0.102);
      box(g, m.oak, 0, h, 0, width, 0.15, depth);
      if (table) {
        box(g, m.red, 0, h + 0.081, 0, 0.58, 0.015, 0.9, 0);
        for (const x of [-0.55, 0.55])
          for (const z of [-0.23, 0.23]) puff(g, m.snow, x, 0.887, z, 0.153, 0.019, 0.153);
        for (const x of [-0.15, 0, 0.15]) {
          box(g, m.honey, x, 0.982, 0, 0.072, 0.2, 0.072);
          puff(g, m.light, x, 1.124, 0, 0.022, 0.06, 0.022);
        }
      } else {
        box(g, m.pine, 0, 0.7, -depth / 2, width, 0.79, 0.21, 0.08);
        box(g, bed ? m.red : m.pine, 0, 0.519, 0, width, 0.21, depth, 0.09);
        for (const s of [-1, 1]) {
          if (!bed) box(g, m.pine, s * 0.86, 0.635, 0, 0.21, 0.46, 0.86, 0.082);
          box(
            g,
            bed ? m.snow : m.red,
            s * width * 0.25,
            0.713,
            bed ? -0.64 : -0.22,
            0.485,
            bed ? 0.17 : 0.47,
            bed ? 0.4 : 0.165,
            0.074,
          ).rotation.z = s * 0.085;
        }
        if (bed)
          for (const z of [0.354, 0.463, 0.804])
            box(g, m.honey, 0, 0.631, z, width, 0.018, 0.063, 0);
      }
      bake(g);
    } else if (kind === 'lamp') {
      puff(g, m.trim, 0, 0.055, 0, 0.244, 0.066, 0.244);
      box(g, m.gold, 0, 0.825, 0, 0.052, 1.62, 0.052);
      mesh(g, new T.CylinderGeometry(0.151, 0.31, 0.412, 12), m.glass, 0, 1.55, 0);
      puff(g, m.gold, 0, 1.8, 0, 0.061);
      bake(g);
      if (!isGhost) haze(g, halo, 0, 1.47, 0, 1.35);
    } else if (kind === 'painting') {
      box(g, m.oak, 0, 1.48, 0, 1.15, 0.856, 0.081);
      box(g, m.gold, 0, 1.48, 0.043, 1.055, 0.76, 0.023);
      box(g, m.trim, 0, 1.48, 0.062, 0.997, 0.707, 0.02);
      puff(g, m.glass, 0.243, 1.656, 0.078, 0.091, 0.091, 0.015);
      puff(g, m.snow, 0, 1.226, 0.085, 0.486, 0.086, 0.03);
      for (let j = 0; j < 4; j++)
        mesh(
          g,
          new T.ConeGeometry(0.09, 0.265 + 0.102 * (j % 3), 6),
          m.pine,
          -0.35 + j * 0.185,
          1.391,
          0.09,
        ).scale.z = 0.29;
      bake(g);
    } else if (kind === 'bookcase') {
      box(g, m.trim, 0, 0.86, -0.21, 1.15, 1.7, 0.086);
      for (const s of [-1, 1]) box(g, m.oak, s * 0.57, 0.86, 0, 0.089, 1.75, 0.48);
      for (let i = 0; i < 5; i++) {
        box(g, m.cedar, 0, 0.065 + i * 0.41, 0, 1.16, 0.064, 0.48);
        if (i < 4)
          for (let j = 0; j < 7; j++) {
            const h = 0.19 + 0.045 * ((j + i) % 4);
            box(
              g,
              [m.pine, m.red, m.honey, m.oak][(i * 3 + j) % 4],
              -0.427 + j * 0.128,
              0.105 + i * 0.41 + h / 2,
              0,
              0.103,
              h,
              0.34,
            );
            box(g, m.gold, -0.427 + j * 0.128, 0.166 + i * 0.41, 0.173, 0.104, 0.023, 0.018);
          }
      }
      bake(g);
    } else if (kind === 'stool') {
      puff(g, m.red, 0, 0.237, 0, 0.423, 0.263, 0.423);
      mesh(g, new T.TorusGeometry(0.407, 0.021, 7, 25), m.honey, 0, 0.273, 0).rotation.x =
        Math.PI / 2;
    } else if (kind === 'tree_festive') {
      g.add(cloneGlbProp('Christmass_tree_indoor', 2.85));
      if (!isGhost) {
        haze(g, halo, 0, 2.85, 0, 2.2, 2.2, 0.68);
        at(g, contact(shadowTex, 2.3, 2.3, 0.52), 0, 0.03, 0);
      }
    } else if (kind === 'tree_pine') {
      mesh(g, new T.CylinderGeometry(0.12, 0.22, 2.2, 7), m.oak, 0, 1.0, 0);
      pineTiers.forEach((geo, j) => {
        mesh(g, geo, pineMat, 0, 1.2 + j * 0.88, 0).rotation.y = j * 0.55;
      });
      if (!isGhost) at(g, contact(shadowTex, 2.9, 2.9, 0.5), 0, 0.03, 0);
    } else if (kind === 'snowman') {
      g.add(cloneGlbProp('Snowman_', 1.65));
      if (!isGhost) at(g, contact(shadowTex, 1.5, 1.5, 0.5), 0, 0.03, 0);
    } else if (kind === 'presents') {
      const p1 = cloneGlbProp('Present_001', 0.62);
      p1.position.set(-0.26, 0, 0.14);
      p1.rotation.y = 0.28;
      const p2 = cloneGlbProp('Present_002', 0.48);
      p2.position.set(0.3, 0, 0.05);
      p2.rotation.y = -0.45;
      const p3 = cloneGlbProp('Present_003', 0.42);
      p3.position.set(0.02, 0, -0.28);
      p3.rotation.y = 0.8;
      g.add(p1, p2, p3);
      if (!isGhost) at(g, contact(shadowTex, 1.5, 1.5, 0.45), 0, 0.03, 0);
    } else if (kind === 'arch') {
      for (const s of [-1, 1]) {
        box(g, m.trim, s * 1.45, 1.45, 0, 0.22, 2.9, 0.22);
        box(g, m.stone, s * 1.45, 0.2, 0, 0.36, 0.44, 0.36);
      }
      box(g, m.oak, 0, 2.86, 0, 3.45, 0.22, 0.26);
      box(g, m.snow, 0, 3.04, 0, 3.55, 0.16, 0.32, 0.05);
      const pts: T.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const pt = new T.Vector3((u - 0.5) * 2.75, 2.74 - 0.34 * Math.sin(u * Math.PI), 0);
        pts.push(pt);
        if (i % 2 === 0) puff(g, i % 4 === 0 ? m.red : m.light, pt.x, pt.y - 0.07, 0.08, 0.065);
      }
      mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 14, 0.09, 7), m.pine, 0, 0, 0);
      lamp(g, m, 0, 2.2, 0, 0.72);
      if (!isGhost) haze(g, halo, 0, 2.2, 0, 2.2, 2.2, 0.62);
      bake(g);
    } else if (kind === 'lantern_post') {
      box(g, m.trim, 0, 1.32, 0, 0.16, 2.7, 0.16);
      box(g, m.stone, 0, 0.2, 0, 0.32, 0.48, 0.32);
      box(g, m.oak, 0.3, 2.5, 0, 0.86, 0.11, 0.14);
      box(g, m.snow, 0.32, 2.6, 0, 0.88, 0.1, 0.16, 0.04);
      lamp(g, m, 0.56, 2.02, 0, 0.92);
      if (!isGhost) {
        haze(g, halo, 0.56, 2.02, 0, 2.6, 2.6, 0.72);
        at(g, contact(shadowTex, 1.1, 1.1, 0.46), 0, 0.03, 0);
      }
      bake(g);
    } else if (kind === 'campfire') {
      const rockGeo = new T.SphereGeometry(0.24, 9, 7);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const r = mesh(g, rockGeo, m.stone, Math.sin(a) * 0.72, 0.12, Math.cos(a) * 0.72);
        r.scale.set(1.05, 0.62, 0.9);
        r.rotation.y = a;
      }
      const logGeo = new T.CylinderGeometry(0.08, 0.095, 1.05, 8);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const lg = mesh(g, logGeo, m.oak, Math.sin(a) * 0.18, 0.22, Math.cos(a) * 0.18);
        lg.rotation.set(1.04, a, 0, 'YXZ');
      }
      bake(g);
      if (!isGhost) {
        const fl = createBonfireFlameMesh();
        fl.mesh.position.y = 0.08;
        fl.mesh.scale.setScalar(0.54);
        g.add(fl.mesh);
        flameMat = fl.material;
        flameLight = at(g, new T.PointLight('#ff9238', 11, 11, 1.5), 0, 1.15, 0);
        at(g, contact(shadowTex, 2.4, 2.4, 0.54), 0, 0.03, 0);
      }
    } else if (kind === 'fence') {
      g.add(cloneGlbProp('Fence_001', 1.02));
    } else if (kind === 'bench') {
      box(g, m.cedar, 0, 0.46, 0, 1.85, 0.12, 0.56, 0.03);
      box(g, m.cedar, 0, 0.82, -0.26, 1.85, 0.42, 0.1, 0.025).rotation.x = -0.14;
      box(g, m.snow, 0, 1.04, -0.28, 1.86, 0.08, 0.14, 0.03);
      for (const sx of [-0.72, 0.72]) box(g, m.trim, sx, 0.23, 0, 0.14, 0.46, 0.5);
      if (!isGhost) at(g, contact(shadowTex, 2.3, 1.1, 0.48), 0, 0.03, 0);
      bake(g);
    } else if (kind === 'armchair') {
      g.add(cloneGlbProp('Armchair_001', 1.15));
      if (!isGhost) at(g, contact(shadowTex, 1.4, 1.4, 0.45), 0, 0.03, 0);
    } else if (kind === 'table') {
      g.add(cloneGlbProp('Coffee_Table_001', 0.65));
      const mugMat = new T.MeshStandardMaterial({ color: '#c8343e', roughness: 0.35 });
      for (const [mx, mz] of [
        [-0.18, 0.08],
        [0.18, -0.06],
      ]) {
        mesh(g, new T.CylinderGeometry(0.065, 0.058, 0.13, 10), mugMat, mx, 0.72, mz);
      }
      if (!isGhost) at(g, contact(shadowTex, 1.5, 1.3, 0.45), 0, 0.03, 0);
    }

    return { root: g, flameMat, flameLight };
  }

  // -------------------------------------------------------------------------
  const grove = forestry(nodesGroup, m, shadowTex, pineTiers, pineMat);
  const sightline = createSightline();
  for (const tree of grove.trees) sightline.protect(tree.pivot, true);
  const hares = trailHares(nodesGroup, m, shadowTex);
  const barriers = [
    ...trail(nodesGroup, m, halo),
    ...postSites,
    ...nearbyPines,
    ...winterObstacles,
  ];
  const inventory = loadInventory();
  const placed = new Map<string, PlacedEntry>();
  let homeRevision=0;
  let active = false,
    selecting = false,
    kind = 'house_custom',
    owner = '',
    editing: Pick | undefined;
  let current: PlacedEntry | undefined;
  let draft: Plan | undefined;
  try {
    const data = JSON.parse(localStorage.getItem('nest_floorplan_v1') || 'null');
    if (!planError(migratePlan(data))) draft = migratePlan(data);
  } catch {}
  function setDraft(plan?: Plan) {
    draft = plan;
    try {
      if (plan) localStorage.setItem('nest_floorplan_v1', JSON.stringify(plan));
      else localStorage.removeItem('nest_floorplan_v1');
    } catch {}
  }
  const price = (k: string) =>
    k === 'house_custom' && draft ? timber(draft) : (getSpec(k).cost.timber ?? 0);
  const porches = new WeakMap<BuildRecord, { x: number; z: number }>();
  function porch(record: BuildRecord) {
    const last = porches.get(record);
    if (last) return last;
    const entry = record.layout ? entrance(record.layout) : { x: 0, z: D, yaw: 0 };
    const x = entry.x + Math.sin(entry.yaw) * 1.48,
      z = entry.z + Math.cos(entry.yaw) * 1.48;
    const goal = {
      x: record.x + x * Math.cos(record.yaw) + z * Math.sin(record.yaw),
      z: record.z - x * Math.sin(record.yaw) + z * Math.cos(record.yaw),
    };
    porches.set(record, goal);
    return goal;
  }

  let decorating = '',
    outside = false;
  const decorated = () => placed.get(decorating);
  const ghost = { x: 0, z: 0, yaw: 0, valid: false, reason: '', roomId: '', u: 0, v: 0 };
  const good = new T.MeshBasicMaterial({
    color: '#55ffb9',
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const bad = good.clone();
  bad.opacity = 0.135;
  bad.color.set('#ff6778');
  const haloRing = mesh(
    ghostGroup,
    new T.RingGeometry(0.946, 1, 64).rotateX(-Math.PI / 2),
    good,
    0,
    0.058,
    0,
  );
  const previews = new Map<string, T.Group>();
  let preview: T.Group;
  let customPreview: ReturnType<typeof modularHome> | undefined;
  const dust = Array.from(
    { length: 8 },
    () =>
      new T.Sprite(
        new T.SpriteMaterial({ map: halo, color: '#d5e6ff', transparent: true, depthWrite: false }),
      ),
  );
  for (const sprite of dust) group.add(sprite);
  const light = new T.PointLight('#ffad5c', 0, 6, 1.55);
  group.add(light);
  const base = (x: number, z: number) => terrainHeightAt(x, z);
  function changeWood(delta: number) {
    inventory.timber = Math.max(0, inventory.timber + delta);
    try {
      localStorage.setItem(INV_STORAGE_KEY, String(inventory.timber));
    } catch {}
  }
  function owned() {
    return Array.from(placed.values()).find((e) => e.record.ownerId === owner && e.house)?.record;
  }
  function roomAt(x: number, z: number, margin = 0) {
    for (const e of placed.values())
      if (e.house && Math.abs(x - e.record.x) < 9 && Math.abs(z - e.record.z) < 9) {
        const p = localPoint(e.record, x, z);
        if (e.record.layout) {
          if (
            margin
              ? Math.max(Math.abs(p.x), Math.abs(p.z)) <= halfSpan + margin
              : floorAt(e.record.layout, p.x, p.z)
          )
            return e;
          continue;
        }
        if (Math.abs(p.x) < W + margin && Math.abs(p.z) < D + margin) return e;
      }
  }
  function floor(x: number, z: number) {
    const e = roomAt(x, z, 1.08);
    if (!e) return null;
    const p = localPoint(e.record, x, z);
    if (e.record.layout) {
      if (floorAt(e.record.layout, p.x, p.z)) return e.root.position.y + deck;
      for (const edge of seams) {
        if (e.record.layout.edges[edge.i] !== 'd' || !outer(e.record.layout, edge)) continue;
        const a = Math.abs(p.x - edge.x),
          b = Math.abs(p.z - edge.z);
        if ((edge.vertical ? b : a) < 0.61 && (edge.vertical ? a : b) < 0.72)
          return T.MathUtils.lerp(
            e.root.position.y + deck,
            base(x, z),
            (edge.vertical ? a : b) / 0.72,
          );
      }
      return null;
    }
    if (Math.abs(p.x) <= W && Math.abs(p.z) <= D) return e.root.position.y + deck;
    if (Math.abs(p.x) < 1.3 && p.z > D)
      return T.MathUtils.lerp(
        e.root.position.y + deck,
        base(x, z),
        T.MathUtils.smoothstep(p.z, D, D + 1.08),
      );
    return null;
  }
  function addRecord(record: BuildRecord, animate = false) {
    record = migrateBuild(record);
    const spec = getSpec(record.kind);
    if (!spec) return;
    const old = placed.get(record.id);
    if (old) {
      // A guestbook entry does not require rebuilding all of the house geometry.
      const { notes, ...house } = record;
      const { notes: oldNotes, ...prior } = old.record;
      if (JSON.stringify(house) === JSON.stringify(prior)) {
        old.record.notes = notes;
        return;
      }
    }
    if ((record.layout || record.kind === 'house_custom') && planError(record.layout!, record.room))
      return;
    if (old) removeRecord(record.id);
    const house = record.layout
      ? modularHome(m, record.layout, record.accent || HOUSE_ACCENTS[0].hex, exteriorOf(record))
      : spec.isHouse
        ? home(m, record.kind, record.accent || HOUSE_ACCENTS[0].hex, false, exteriorOf(record))
        : undefined;
    const built = house ? undefined : buildPropModel(record.kind, record.accent);
    const root = house?.root ?? built!.root;
    root.position.set(record.x, base(record.x, record.z), record.z);
    root.rotation.y = record.yaw;
    root.userData.buildId = record.id;
    const fires: T.ShaderMaterial[] = [];
    if (house) {
      house.name(record);
      const door = record.layout ? entrance(record.layout) : { x: 0, z: D, yaw: 0 };
      const porchTrim = part(root, door.x, deck, door.z, door.yaw);
      box(porchTrim, m.trim, 0.65, 1.14, 0.161, 0.21, 0.32, 0.11);
      puff(porchTrim, m.gold, 0.65, 1.14, 0.23, 0.091);
      box(porchTrim, m.oak, -0.87, 0.445, 0.54, 0.109, 0.97, 0.12);
      const lectern = part(porchTrim, -0.87, 0.946, 0.54);
      lectern.rotation.x = 0.37;
      box(lectern, m.trim, 0, 0, 0, 0.615, 0.08, 0.44);
      for (const s of [-1, 1]) {
        box(lectern, m.snow, s * 0.128, 0.055, 0, 0.245, 0.044, 0.343).rotation.z = 0.09 * s;
        for (let j = -2; j <= 2; j++)
          box(lectern, m.oak, s * 0.134, 0.081, j * 0.052, 0.145, 0.007, 0.009, 0);
      }
      bake(porchTrim);
      if (record.layout) {
        const under = contact(shadowTex, 2 * halfSpan + 2.1, 2 * halfSpan + 1.95, 0.42);
        under.name = 'Foundation shadow';
        at(root, under, 0, 0.046, 0);
      } else at(root, contact(shadowTex, 10.7, 9.66, 0.62), 0, 0.055, 0);
      record.room?.forEach((item, i) => {
        if (!indoors(item.kind)) return;
        const { root: prop, flameMat } = buildPropModel(item.kind);
        if (flameMat) fires.push(flameMat);
        prop.userData.roomIndex = i;
        const layer = mount(item.kind);
        if (layer === 'wall' || layer === 'trim') prop.userData.wallYaw = item.yaw;
        if (layer === 'surface') {
          const parent = decorSpots(record.layout, record.room!, item.kind, i).find((s) =>
            sameSpot(s, item),
          )?.parent;
          const support = parent === undefined ? undefined : record.room![parent];
          if (support?.kind === 'wall_shelf') prop.userData.wallYaw = support.yaw;
        }
        prop.userData.savedWallYaw = prop.userData.wallYaw;
        at(house.room, prop, item.x, itemHeight(record.layout, record.room!, item), item.z);
        prop.rotation.y = item.yaw;
      });
    }
    sightline.protect(root);
    placedGroup.add(root);
    const distant = house && distantHome(m, record, house.paint);
    if (distant) {
      distant.group.position.copy(root.position);
      distant.group.rotation.copy(root.rotation);
      distant.group.visible = false;
      placedGroup.add(distant.group);
    }
    const entry = {
      record,
      spec,
      root,
      house,
      distant,
      fires,
      flameMat: built?.flameMat,
      flameLight: built?.flameLight,
      age: animate ? 0 : 2,
    };
    placed.set(record.id, entry);
    if(house)homeRevision++;
    if (animate && house) {
      reveal = 2.75;
      plotYaw = record.yaw;
      plot.copy(root.position);
    }
    if (current?.record.id === record.id) current = entry;
  }
  function removeRecord(id: string) {
    const e = placed.get(id);
    if (!e) return;
    e.distant?.dispose();
    e.root.removeFromParent();
    e.root.traverse((o) => {
      if (o instanceof T.Mesh && o.name === 'Foundation shadow') {
        o.geometry.dispose();
        o.material.dispose();
      }
      if (o instanceof T.Mesh && o.name === 'Painted nameplate') {
        o.material.map.dispose();
        o.material.dispose();
        o.geometry.dispose();
      }
      if (o instanceof T.Mesh && (o.name.includes(' • ') || o.name === 'Gable'))
        o.geometry.dispose();
      if (o instanceof T.Sprite && o.name !== 'Christmas ornament') o.material.dispose();
    });
    e.house?.paint.dispose();
    e.fires.forEach((mat) => mat.dispose());
    e.flameMat?.dispose();
    e.house?.hearth?.mesh.material.dispose();
    placed.delete(id);
    if(e.house)homeRevision++;
    return e.record;
  }
  function syncAll(records: BuildRecord[]) {
    const ids = new Set(records.map((r) => r.id));
    for (const id of placed.keys()) if (!ids.has(id)) removeRecord(id);
    records.forEach((r) => addRecord(r));
  }
  const reserved = [
    ...barriers,
    ...grove.trees.map((t) => [t.x, t.z, 0.46]),
    ...cottages.map((c) => [c.x, c.z, Math.hypot(c.w, c.d) / 2]),
    ...cottages.map((c) => {
      const d = cottageDoorPose(c);
      return [d.porchX, d.porchZ, 1.66];
    }),
    [-24, 24, 7.2],
    [26, 25, 5.2],
    [25.5, 32, 5.5],
    [16, 17, 4.5],
    [16.5, 2.5, 3.6],
    [landmarks.swing.x, landmarks.swing.z, 2.8],
    [landmarks.cafe.x, landmarks.cafe.z, 6.95],
    [landmarks.toss.x, landmarks.toss.z - 2, 3.9],
    [0, 34, 5.6],
  ];
  const pathEdges = trails.flatMap((path) =>
    path
      .slice(1)
      .map(
        ([x, z], i) =>
          new T.Line3(new T.Vector3(path[i][0], 0, path[i][1]), new T.Vector3(x, 0, z)),
      ),
  );
  const pt = new T.Vector3(),
    hit = new T.Vector3();
  function validate() {
    const { x, z } = ghost,
      spec = getSpec(kind),
      pad = spec.footprint;
    ghost.roomId = '';
    if (decorating) {
      const home = decorated()?.record;
      if (!home || home.ownerId !== owner || !indoors(kind)) return 'Reopen your home';
      ghost.roomId = home.id;
      const position = localPoint(home, x, z);
      ghost.u = Math.round(position.x * 1000) / 1000;
      ghost.v = Math.round(position.z * 1000) / 1000;
      return placementProblem(
        home,
        { kind, x: ghost.u, z: ghost.v, yaw: ghost.yaw - home.yaw },
        editing?.index,
      );
    }
    const room = roomAt(x, z);
    if (room && (editing?.record.id !== room.record.id || editing?.index !== undefined)) {
      if (room.record.ownerId !== owner) return 'Choose your own home';
      if (!indoors(kind)) return 'Outdoor items need open ground';
      if (editing && editing.index === undefined) return 'Keep this item outdoors';
      const pos = localPoint(room.record, x, z);
      ghost.roomId = room.record.id;
      ghost.u = pos.x;
      ghost.v = pos.z;
      if (room.record.layout) {
        if (!furnitureFits(room.record.layout, pos.x, pos.z, pad))
          return 'Keep this item on the floor and clear of doors';
      } else {
        if (Math.abs(pos.x) > W - 0.18 - pad || Math.abs(pos.z) > D - 0.18 - pad)
          return 'Leave space by the wall';
        if (Math.abs(pos.x) < 1.08 + pad * 0.75 && Math.abs(pos.z) > 1.62 - pad * 0.6)
          return 'Keep the door and fire clear';
      }
      const items = room.record.room ?? [];
      if (items.length >= roomLimit && editing?.index === undefined)
        return 'Room full · Move or recycle an item';
      if (
        items.some(
          (o, i) =>
            i !== editing?.index &&
            pad > 0 &&
            o.kind !== 'rug' &&
            !mount(o.kind) &&
            Math.hypot(o.x - pos.x, o.z - pos.z) < (pad + getSpec(o.kind).footprint) * 0.87,
        )
      )
        return 'Too close to furniture';
      return '';
    }
    if (editing?.index !== undefined) return 'Choose a spot inside your home';
    if (spec.isHouse && owned() && !editing) return 'You have a home · Select My home to edit it';
    const site = siteError(kind, x, z, editing?.record);
    if (site) return site;
    if (hilltop(x, z) || isOnFrozenPond(x, z) || (Math.abs(x - streamX(z)) < 2 + pad && z > 4))
      return 'Find level snow away from water and venues';
    if (Math.abs(x) < 9 + pad && z < -8 + pad && z > -26 - pad)
      return 'Leave space around the lodge';
    if (
      !spec.isHouse &&
      reserved.some(([bx, bz, r]) => Math.hypot(x - bx, z - bz) < (r ?? 0.42) + pad)
    )
      return 'Leave room around trees and landmarks';
    pt.set(x, 0, z);
    if (
      !spec.isHouse &&
      pathEdges.some((edge) => edge.closestPointToPoint(pt, true, hit).distanceTo(pt) < pad + 0.78)
    )
      return 'Keep the path open';
    const y = base(x, z);
    for (let i = 0; i < 8; i++) {
      const u = x + pad * Math.cos((i * Math.PI) / 4),
        v = z + pad * Math.sin((i * Math.PI) / 4);
      if (isOnFrozenPond(u, v) || Math.abs(base(u, v) - y) > (spec.isHouse ? 0.226 : 0.24))
        return 'Find flatter ground';
    }
    for (const e of placed.values()) {
      if (e.record.id === editing?.record.id) continue;
      if (
        Math.hypot(e.record.x - x, e.record.z - z) <
        (e.spec.footprint + pad) * (e.house || spec.isHouse ? 1 : 0.85)
      )
        return 'Too close to another creation';
    }
    if (!editing && placed.size >= 160) return 'Village full';
    return '';
  }
  const player = new T.Vector3();
  let reveal = 0,
    plotYaw = 0,
    choppingAngle = 0;
  const plot = new T.Vector3();
  const paintPreview = new Map<T.Material, T.Material>();
  function tint(original: T.Material) {
    if (!paintPreview.has(original)) {
      const copy = original.clone();
      copy.transparent = true;
      copy.opacity = 0.78;
      copy.depthWrite = true;
      paintPreview.set(original, copy);
    }
    return paintPreview.get(original)!;
  }
  function refresh() {
    if (!active || selecting || !preview) return;
    ghost.reason = validate();
    const spec = getSpec(kind),
      room = placed.get(ghost.roomId);
    if (
      !decorating &&
      !ghost.reason &&
      Math.hypot(ghost.x - player.x, ghost.z - player.z) <
        (spec.isHouse ? spec.footprint + 0.3 : spec.footprint * 0.9)
    )
      ghost.reason = 'Step clear of the preview';
    if (!decorating && !ghost.reason && Math.hypot(ghost.x - player.x, ghost.z - player.z) > 15)
      ghost.reason = 'Walk closer to this spot';
    ghost.valid = !ghost.reason;
    const candidate: RoomItem = {
      kind,
      x: ghost.u,
      z: ghost.v,
      yaw: ghost.yaw - (room?.record.yaw ?? 0),
    };
    const height = room ? itemHeight(room.record.layout, room.record.room ?? [], candidate) : 0;
    ghostGroup.position.set(
      ghost.x,
      room ? room.root.position.y + deck + height + 0.003 : base(ghost.x, ghost.z),
      ghost.z,
    );
    ghostGroup.rotation.y = ghost.yaw;
    ghostGroup.visible =
      active &&
      !selecting &&
      (!!editing || (inventory.timber >= price(kind) && (kind !== 'house_custom' || !!draft))) &&
      (!editing ||
        editing.index !== undefined ||
        Math.hypot(ghost.x - editing.record.x, ghost.z - editing.record.z) > 0.04 ||
        ghost.yaw !== editing.record.yaw);
    if (editing) {
      const e = placed.get(editing.record.id);
      if (e && editing.index === undefined) e.root.visible = !ghostGroup.visible;
      else if (e?.house && editing.index !== undefined) {
        const contents = e.record.room ?? [];
        const moved = editPiece(contents, editing.index, candidate);
        for (const child of e.house.room.children) {
          const i = child.userData.roomIndex;
          if (i === editing.index) child.visible = !ghostGroup.visible;
          else if (moved[i] && moved[i] !== contents[i]) {
            child.position.x = moved[i].x;
            child.position.z = moved[i].z;
            child.rotation.y = moved[i].yaw;
            if (kind === 'wall_shelf') child.userData.wallYaw = candidate.yaw;
          }
        }
      }
    }
    const mat = ghost.valid ? good : bad;
    if (haloRing.material !== mat || preview.userData.color !== mat) {
      preview.traverse((o) => {
        if (o instanceof T.Mesh) {
          if (!o.userData.originalMat) o.userData.originalMat = o.material;
          o.material = ghost.valid ? tint(o.userData.originalMat) : bad;
        }
      });
      haloRing.material = mat;
      preview.userData.color = mat;
    }
  }
  function resetEdit() {
    if (editing) {
      const e = placed.get(editing.record.id);
      if (e) e.root.visible = true;
      if (e?.house)
        for (const child of e.house.room.children) {
          const item = e.record.room?.[child.userData.roomIndex];
          if (!item) continue;
          child.visible = true;
          child.position.x = item.x;
          child.position.z = item.z;
          child.rotation.y = item.yaw;
          child.userData.wallYaw = child.userData.savedWallYaw;
        }
      editing = undefined;
    }
  }
  function selectKind(next: string, pick?: Pick) {
    resetEdit();
    editing = pick;
    kind = next;
    selecting = false;
    if (preview) preview.removeFromParent();
    const accent = getSpec(next).isHouse ? pick?.record.accent : undefined;
    if (customPreview) {
      customPreview.root.traverse((o) => {
        if (o instanceof T.Mesh && (o.name.includes(' • ') || o.name === 'Gable'))
          o.geometry.dispose();
      });
      const mat = customPreview.paint;
      paintPreview.get(mat)?.dispose();
      paintPreview.delete(mat);
      mat.dispose();
      customPreview = undefined;
    }
    const drawing = getSpec(next).isHouse ? (pick ? pick.record.layout : draft) : undefined;
    if (drawing || next === 'house_custom') {
      customPreview = modularHome(
        m,
        drawing ?? blankPlan(),
        accent ?? HOUSE_ACCENTS[0].hex,
        pick ? exteriorOf(pick.record) : undefined,
      );
      preview = customPreview.root;
    } else {
      const key = next + (accent ?? '');
      preview = previews.get(key) ?? buildPropModel(next, accent, true).root;
      previews.set(key, preview);
    }
    preview.traverse((o) => {
      if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = false;
    });
    ghostGroup.add(preview);
    ghostGroup.visible = active;
    haloRing.visible = !decorating;
    haloRing.scale.setScalar(getSpec(next).footprint);
    if (pick) {
      const item = pick.index === undefined ? null : pick.record.room![pick.index];
      const p = item
        ? new T.Vector3(item.x, 0, item.z).applyAxisAngle(new T.Vector3(0, 1, 0), pick.record.yaw)
        : new T.Vector3();
      ghost.x = pick.record.x + p.x;
      ghost.z = pick.record.z + p.z;
      ghost.yaw = pick.record.yaw + (item?.yaw ?? 0);
    } else ghost.yaw = 0;
    refresh();
  }
  function position(x: number, z: number) {
    const lot = getSpec(kind).isHouse && lotAt(x, z);
    ghost.x = lot ? lot.x : Math.round(x * 10) / 10;
    ghost.z = lot ? lot.z : Math.round(z * 10) / 10;
    refresh();
  }
  function pickPlaced(ray: T.Raycaster): Pick | undefined {
    const hits = ray.intersectObject(decorated()?.house?.room ?? placedGroup, true);
    for (const h of hits) {
      let o: T.Object3D | null = h.object,
        index: number | undefined;
      for (; o; o = o.parent) {
        if (!o.visible || o instanceof T.Sprite) break;
        if (o.userData.roomIndex !== undefined) index = o.userData.roomIndex;
        const e = placed.get(o.userData.buildId);
        if (e && (!decorating || index !== undefined)) return { record: e.record, index };
      }
    }
  }
  function resolveCollisions(x: number, z: number): [number, number] {
    function push(bx: number, bz: number, r: number) {
      const d = Math.hypot(x - bx, z - bz);
      if (d < r) {
        const a = Math.atan2(x - bx, z - bz);
        x = bx + r * Math.sin(a);
        z = bz + r * Math.cos(a);
      }
    }
    for (const t of grove.trees) push(t.x, t.z, 0.49);
    for (const [bx, bz, r] of barriers) push(bx, bz, r ?? 0.34);
    for (const { record: r, spec, house } of placed.values()) {
      if (Math.abs(r.x - x) > 9 || Math.abs(r.z - z) > 9) continue;
      if (!house) {
        if (spec.kind !== 'arch') push(r.x, r.z, spec.footprint * 0.85);
        continue;
      }
      const c = Math.cos(r.yaw),
        s = Math.sin(r.yaw);
      let { x: u, z: v } = localPoint(r, x, z);
      const wall = (cx: number, cz: number, w: number, d: number) => {
        const dx = w * 0.5 + 0.275 - Math.abs(u - cx),
          dz = d * 0.5 + 0.275 - Math.abs(v - cz);
        if (dx > 0 && dz > 0) {
          if (dx < dz) u += Math.sign(u - cx || 1) * dx;
          else v += Math.sign(v - cz || 1) * dz;
        }
      };
      if (r.layout) {
        if (Math.max(Math.abs(u), Math.abs(v)) > halfSpan + 1) continue;
        // Guide a slightly off-centre approach through the jambs. Only steer
        // when moving into an opening, so walking along a wall stays free.
        const prev = localPoint(r, player.x, player.z);
        for (const h of house.hinges) {
          const across = h.vertical ? u - h.x : v - h.z;
          const before = h.vertical ? prev.x - h.x : prev.z - h.z;
          const along = h.vertical ? v - h.z : u - h.x;
          if (
            Math.abs(before) > 1.06 ||
            Math.abs(across) >= Math.abs(before) ||
            Math.abs(along) > 0.52
          )
            continue;
          const adjust =
            Math.sign(along) * Math.min(Math.abs(along), Math.abs(before - across) * 0.84);
          if (h.vertical) v -= adjust;
          else u -= adjust;
        }
        for (const e of seams) {
          const type = r.layout.edges[e.i];
          if (type === '.') continue;
          if (type === 'd') {
            for (const side of [-0.56, 0.56])
              wall(e.x + (e.vertical ? 0 : side), e.z + (e.vertical ? side : 0), 0.13, 0.13);
          } else wall(e.x, e.z, e.vertical ? 0.156 : pitch, e.vertical ? pitch : 0.156);
        }
      } else {
        for (const a of [-1, 1]) {
          wall(a * W, 0, 0.2, 2 * D);
          wall(a * 1.96, D, 2.46, 0.2);
        }
        wall(0, -D, W * 2, 0.2);
        wall(0, -2.32, 1.96, 0.78);
      }
      x = r.x + u * c + v * s;
      z = r.z - u * s + v * c;
      for (const o of r.room ?? [])
        push(r.x + o.x * c + o.z * s, r.z - o.x * s + o.z * c, getSpec(o.kind).footprint * 0.81);
    }
    return [x, z];
  }
  let roomAngle: number | undefined;
  let overhead = 0,
    closeUp = 0,
    roomZoom = 0;
  function frame(camera: T.PerspectiveCamera, angle: number, dt: number) {
    if (reveal > 0) {
      if (active || current) reveal = 0;
      else reveal = Math.max(0, reveal - dt);
    }
    const ease = (n: number, target: boolean) => T.MathUtils.damp(n, Number(target), 7, dt);
    overhead = decorating || (current && !active) ? 0 : ease(overhead, active);
    closeUp = ease(closeUp, grove.busy);
    roomZoom = ease(roomZoom, !!current);
    const focus = player.clone();
    if (overhead > 0.001 || closeUp > 0.001) {
      const narrow = camera.aspect < 0.9;
      const range = T.MathUtils.lerp(narrow ? 26 : 19, narrow ? 23 : 16.5, roomZoom);
      if (
        active &&
        !selecting &&
        getSpec(kind).isHouse &&
        Math.hypot(ghost.x - player.x, ghost.z - player.z) < 15 &&
        ((draft && inventory.timber >= price(kind)) || editing)
      ) {
        focus.set(ghost.x, base(ghost.x, ghost.z) + 0.52, ghost.z);
      }
      if (active && !selecting && current && indoors(kind)) focus.copy(current.root.position);
      if (active)
        focus.add(
          new T.Vector3(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(narrow ? 2.73 : 1.7),
        );
      const eye = focus
        .clone()
        .add(
          new T.Vector3(
            Math.sin(angle) * range * 0.61,
            range * 0.85,
            Math.cos(angle) * range * 0.61,
          ),
        );
      focus.y += active ? 0.14 : 0.86;
      camera.position.lerp(eye, overhead);
      if (closeUp > 0.001) {
        const r = narrow ? 6.25 : 4.6;
        if (grove.yaw !== undefined)
          choppingAngle = grove.yaw + (Math.sin(angle - grove.yaw) > 0 ? 1 : -1) * 1.77;
        camera.position.lerp(
          player
            .clone()
            .add(new T.Vector3(Math.sin(choppingAngle) * r, 1.57, Math.cos(choppingAngle) * r)),
          closeUp,
        );
      }
      const q = camera.quaternion.clone();
      camera.lookAt(focus);
      camera.quaternion.slerp(q, 1 - Math.max(overhead, closeUp));
    }
    if (reveal > 0) {
      const w =
        T.MathUtils.smoothstep(reveal, 0, 0.77) * T.MathUtils.smoothstep(2.75 - reveal, 0, 0.5);
      const portrait = camera.aspect < 0.84;
      const offset = new T.Vector3(2, portrait ? 14 : 4.88, portrait ? 22 : 13).applyAxisAngle(
        new T.Vector3(0, 1, 0),
        plotYaw,
      );
      camera.position.lerp(plot.clone().add(offset), w);
      const q = camera.quaternion.clone();
      camera.lookAt(plot.clone().add(new T.Vector3(0, 2.48, 0)));
      camera.quaternion.slerp(q, 1 - w);
    }
    camera.updateMatrixWorld();
    sightline.update(camera, player, reveal > 0.01 || active || !!current);
    // Only the home being decorated should lose its roof.
    for (const e of placed.values()) {
      if (!e.house || !e.root.visible) continue;
      const open = active && !outside && (decorating ? e === decorated() : e === current);
      const face = open && decorating ? roomAngle : undefined;
      e.house.cutaway(open, e.root.worldToLocal(camera.position.clone()), face);
      for (const prop of e.house.room.children) {
        const { wallYaw, roomIndex } = prop.userData;
        if (wallYaw === undefined) continue;
        const selected = editing?.record.id === e.record.id && editing.index === roomIndex;
        prop.visible = !selected && (face === undefined || Math.cos(face - wallYaw) > 0.99);
      }
    }
  }
  function update(dt: number, elapsed: number, p: T.Vector3, inside: boolean) {
    group.visible = !inside;
    player.copy(p);
    current = inside ? undefined : roomAt(p.x, p.z);
    if (inside) return;
    grove.tick(dt, p);
    hares(dt, elapsed, p);
    let smoke: PlacedEntry | undefined,
      range = 40;
    for (const e of placed.values()) {
      const { root, house, record } = e;
      const d = Math.hypot(record.x - p.x, record.z - p.z);
      if (e.age < 1) {
        e.age += dt * 1.66;
        root.scale.y = 0.01 + 0.99 * T.MathUtils.smoothstep(e.age, 0, 1);
      }
      const editingBuilding = editing?.record === record && editing.index === undefined;
      if (e.distant)
        e.distant.group.visible = !editingBuilding && e !== decorated() && d >= 27 && d < 92;
      if (!editingBuilding) root.visible = e === decorated() || d < (house ? 27 : 48);
      if (!root.visible) continue;
      for (const mat of e.fires) mat.uniforms.uTime.value = elapsed;
      if (e.flameMat) e.flameMat.uniforms.uTime.value = elapsed;
      if (e.flameLight) e.flameLight.intensity = d > 18 ? 0 : 8 + Math.sin(elapsed * 6);
      if (house) {
        if (!record.layout && d < range) {
          range = d;
          smoke = e;
        }
        const u = localPoint(record, p.x, p.z);
        for (const h of house.hinges) {
          const open = !(outside && e === decorated()) && Math.hypot(u.x - h.x, u.z - h.z) < 1.5;
          h.leaf.rotation.y = T.MathUtils.damp(h.leaf.rotation.y, open ? 1.59 : 0, 13, dt);
        }
        if (house.hearth) house.hearth.material.uniforms.uTime.value = elapsed;
      }
    }
    light.intensity = current ? 6.8 + 0.76 * Math.sin(elapsed * 5) : 0;
    if (decorated()) {
      light.position.copy(decorated()!.root.position);
      light.position.y += 3.9;
      light.intensity = outside ? 0 : 33;
      light.distance = 12;
    } else {
      light.distance = 6;
      if (current) light.position.copy(p).add(new T.Vector3(0, 1.86, -0.48));
    }
    dust.forEach((s, i) => {
      s.visible = !!smoke;
      if (!s.visible || !smoke) return;
      const t = (elapsed * 0.27 + i / 8) % 1;
      s.position.copy(
        smoke.root.localToWorld(
          new T.Vector3(
            0.89 + t * t * 1.6,
            smoke.house!.top + 0.47 + t * 3,
            -1.72 + Math.sin(elapsed * 1.72 + i) * t * 0.28,
          ),
        ),
      );
      s.scale.setScalar(0.98 + t * 1.76);
      s.material.opacity = 0.46 * (1 - t);
    });
  }
  /** Furniture is stored in house coordinates so seats travel with the floor. */
  function nearbyUse(p: T.Vector3) {
    let nearest = 1.6;
    let use:
      | {
          record: BuildRecord;
          x: number;
          y: number;
          z: number;
          yaw: number;
          fire: boolean;
          kind: string;
          node?: T.Object3D;
        }
      | undefined;
    function check(
      e: PlacedEntry,
      kind: string,
      x: number,
      y: number,
      z: number,
      yaw: number,
      index?: number,
    ) {
      const fire = kind === 'campfire' || kind === 'fireplace';
      if (
        !fire &&
        kind !== 'bed' &&
        kind !== 'bench' &&
        kind !== 'couch' &&
        kind !== 'armchair' &&
        kind !== 'stool'
      )
        return;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d >= nearest) return;
      nearest = d;
      const angle = fire
        ? Math.atan2(x - p.x, z - p.z)
        : kind === 'stool'
          ? Math.atan2(p.x - x, p.z - z)
          : yaw;
      const node =
        kind === 'armchair'
          ? e.house?.room.children.find((o) => o.userData.roomIndex === index)
          : undefined;
      use = {
        record: e.record,
        kind,
        node,
        x,
        y: y + (kind === 'bed' ? 0.625 : kind === 'bench' ? 0.49 : 0.44),
        z,
        yaw: angle,
        fire,
      };
    }
    const room = roomAt(p.x, p.z);
    if (room) {
      const r = room.record,
        c = Math.cos(r.yaw),
        s = Math.sin(r.yaw),
        y = room.root.position.y + deck + 0.028;
      if (!r.layout) check(room, 'campfire', r.x - 2.18 * s, y, r.z - 2.18 * c, 0);
      for (const [index, o] of (r.room ?? []).entries())
        check(
          room,
          o.kind,
          r.x + o.x * c + o.z * s,
          y,
          r.z - o.x * s + o.z * c,
          r.yaw + o.yaw,
          index,
        );
    } else
      for (const e of placed.values()) {
        const r = e.record;
        if (!e.house) check(e, r.kind, r.x, e.root.position.y, r.z, r.yaw);
      }
    return use;
  }
  function findClearing(after?: { x: number; z: number }) {
    const before = { ...ghost },
      original = kind;
    kind = 'house_custom';
    const plots = lots
      .filter(({ x, z }) => {
        ghost.x = x;
        ghost.z = z;
        return (
          (after || Math.hypot(x - player.x, z - player.z) > getSpec(kind).footprint + 0.3) &&
          (!editing || Math.hypot(x - editing.record.x, z - editing.record.z) > 0.5) &&
          !validate()
        );
      })
      .map(({ x, z }) => ({ x, z, d: Math.hypot(player.x - x, player.z - z) }));
    Object.assign(ghost, before);
    kind = original;
    if (after) {
      const index = plots.findIndex((p) => p.x === after.x && p.z === after.z);
      return plots[index + 1] ?? plots[0];
    }
    return plots.sort((a, b) => a.d - b.d)[0];
  }
  return {
    group,
    grove,
    protectSightline: sightline.protect,
    inventory,

    frame,
    update,
    floor,
    findClearing,
    porch,
    portraitSpot() {
      const record = owned();
      if (!record) return;
      return {
        ...porch(record),
        yaw: record.yaw + (record.layout ? entrance(record.layout).yaw : 0),
      };
    },
    setDraft,
    price,
    get draft() {
      return draft;
    },
    nearbyUse,
    porchUse(p: T.Vector3) {
      if (current) return;
      for (const { record, house } of placed.values()) {
        if (!house) continue;
        const goal = porch(record);
        if (Math.hypot(p.x - goal.x, p.z - goal.z) > 2.05) continue;
        const a = record.yaw + (record.layout ? entrance(record.layout).yaw : 0);
        return {
          record,
          book:
            owner === record.ownerId ||
            (p.x - goal.x) * Math.cos(a) - (p.z - goal.z) * Math.sin(a) < -0.26,
        };
      }
    },
    get active() {
      return active;
    },
    get removeMode() {
      return selecting;
    },
    get selectedKind() {
      return kind;
    },
    walkingBlocks() {
      return [
        ...barriers,
        ...grove.trees.map(({ x, z }) => [x, z, 0.5]),
        ...[...placed.values()].map(({ record, spec }) => [record.x, record.z, spec.footprint]),
      ];
    },
    get placedCount() {
      return placed.size;
    },
    get meadowCount() {
      const objects = [...placed.values()];
      const pad = getSpec('house_custom').footprint;
      return lots.filter(({ x, z }) =>
        objects.some((e) => Math.hypot(x - e.record.x, z - e.record.z) < pad + e.spec.footprint),
      ).length;
    },
    get homeRevision() {
      return homeRevision;
    },
    homes() {
      return [...placed.values()].flatMap((e) => (e.house ? [e.record] : []));
    },
    get houseCount() {
      return [...placed.values()].filter((e) => e.house).length;
    },
    get editing() {
      return editing;
    },
    get room() {
      return current?.record;
    },
    owned,
    setOwner(id: string) {
      owner = id;
    },
    mine(record: BuildRecord) {
      return record.ownerId === owner;
    },
    suggest() {
      const x = player.x,
        z = player.z;
      const lot = getSpec(kind).isHouse && findClearing();
      if (lot && Math.hypot(x - lot.x, z - lot.z) < 14.99) {
        position(lot.x, lot.z);
        return true;
      }
      if (getSpec(kind).isHouse) {
        position(x, z - 5.5);
        return false;
      }
      for (let r = 4.7; r <= 14.75; r += 0.5)
        for (let i = 0; i < 42; i++) {
          const a = Math.PI + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 0.15;
          ghost.x = Math.round((x + Math.sin(a) * r) * 10) / 10;
          ghost.z = Math.round((z + Math.cos(a) * r) * 10) / 10;
          if (!validate()) {
            refresh();
            return true;
          }
        }
      position(x, z - 5.5);
      return false;
    },
    getRecord(id: string) {
      return placed.get(id)?.record;
    },
    setDecorating(id: string) {
      resetEdit();
      decorating = id;
      outside = false;
      bad.opacity = id ? 0.48 : 0.135;
      selecting = !!id;
      ghostGroup.visible = false;
    },
    get decorating() {
      return !!decorating;
    },
    setExteriorView(on: boolean) {
      outside = on;
    },
    get houseTop() {
      return decorated()?.house?.top ?? 4;
    },
    setRoomAngle(angle: number | undefined) {
      roomAngle = angle;
    },
    get roomBase() {
      return (decorated()?.root.position.y ?? 0) + deck;
    },
    previewFurniture(u: number, v: number, yaw: number) {
      const home = decorated()?.record;
      if (!home) return;
      const c = Math.cos(home.yaw),
        s = Math.sin(home.yaw);
      ghost.x = home.x + u * c + v * s;
      ghost.z = home.z - u * s + v * c;
      ghost.yaw = home.yaw + yaw;
      refresh();
    },
    catalogModel(kind: string) {
      const model = previews.get(kind) ?? buildPropModel(kind, undefined, true).root;
      previews.set(kind, model);
      return model.clone();
    },
    setActive(v: boolean) {
      decorating = '';
      outside = false;
      active = v;
      selecting = false;
      resetEdit();
      ghostGroup.visible = false;
    },
    setRemoveMode(v: boolean) {
      selecting = v;
      resetEdit();
      ghostGroup.visible = active && !v;
    },
    selectKind,
    rotate(a: number) {
      ghost.yaw += a;
      refresh();
    },
    getGhostState() {
      refresh();
      return { ...ghost };
    },
    previewAt: position,
    updateGhostFromRay(ray: T.Raycaster) {
      if (!active || selecting) return;
      const r = ray.ray;
      if (r.direction.y > -0.02) return;
      for (let t = 0.24; t < 82; t += 0.15) {
        r.at(t, hit);
        if (hit.y <= (floor(hit.x, hit.z) ?? base(hit.x, hit.z))) {
          position(hit.x, hit.z);
          return;
        }
      }
    },
    updateGhostFromPlayer(px: number, pz: number, yaw: number) {
      if (selecting) return;
      const d = current ? 1.33 : getSpec(kind).isHouse ? 5.7 : 2.58;
      position(px + Math.sin(yaw) * d, pz + Math.cos(yaw) * d);
    },
    canAfford(k: string) {
      return inventory.timber >= price(k);
    },
    spendAndRefund(cost: Partial<Inventory>, refund = false) {
      changeWood((refund ? 1 : -1) * (cost.timber ?? 0));
    },
    syncAll,
    addRecord,
    removeRecord,
    pickPlaced,
    hitPreview(ray: T.Raycaster) {
      return ghostGroup.visible && !!preview && ray.intersectObject(preview, true).length > 0;
    },
    resolveCollisions,
  };
}
