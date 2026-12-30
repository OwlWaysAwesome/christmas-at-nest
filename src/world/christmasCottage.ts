import * as THREE from 'three';
import { createMiniatureOwl, type MiniatureOwlHandle } from '../owl';
import type { FriendAnchor, WorldBuildContext } from './types';
import { createBeveledBoxGeometry } from '../stageblock/geo';
import { createMaterialRecipe } from '../stageblock/materials';

export type CottageViewMode = 'exterior' | 'floor1' | 'loft';

export interface CottagePhotoFrame {
  foundAt?: string;
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  mesh: THREE.Object3D;
}

export interface ChristmasCottageModule {
  root: THREE.Group;
  doorInteractive: THREE.Object3D;
  owlInteractive?: THREE.Object3D;
  outdoorOwlInteractive?: THREE.Object3D;
  photoFrames: CottagePhotoFrame[];
  fireplaceLight: THREE.PointLight;
  porchLight: THREE.PointLight;
  friendAnchors: FriendAnchor[];
  setViewMode(mode: CottageViewMode, instant?: boolean): void;
  getViewMode(): CottageViewMode;
  triggerOwlReaction(): void;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

// Raw GLB placement offset so:
// - Snow ground top (raw y=3.28) aligns cleanly with y=0.0
// - Cottage center (raw x=-1.86, z=-1.77) aligns with x=0.0, z=-2.50
// - Front wall (raw z=+0.73) aligns with z=0.0
const GLB_OFFSET = new THREE.Vector3(1.86, -3.28, -0.73);

/**
 * 10 pre-mapped cozy spots across Floor 1 (living room, hearth, kitchen, tree)
 * and Floor 2 (upstairs loft bedroom) ready for all 10 Discord friend characters.
 */
export const COTTAGE_FRIEND_ANCHORS: FriendAnchor[] = [
  { id: 'owl', label: 'Baby Owl (Coffee Table by Hearth)', position: [-2.03, 0.78, -1.6], rotationY: 0.85, pose: 'perched' },
  { id: 'grandpa', label: 'Grandpa (Upstairs Armchair)', position: [-1.09, 3.62, -1.37], rotationY: 0.45, pose: 'seated' },
  { id: 'cat', label: 'Tabby Cat (Hearth Rug)', position: [-1.35, 0.4, -2.35], rotationY: 0.3, pose: 'lounging' },
  { id: 'phoenix', label: 'Phoenix (Near Indoor Christmas Tree)', position: [-1.25, 0.4, -3.65], rotationY: 0.55, pose: 'standing' },
  { id: 'fish', label: 'Coral Fish (Tabletop Bowl)', position: [0.11, 1.16, -1.55], rotationY: 0.0, pose: 'swimming' },
  { id: 'girl-overalls', label: 'Friend on Sofa Left', position: [0.35, 0.4, -3.12], rotationY: 0.1, pose: 'seated' },
  { id: 'boy-stripes', label: 'Friend on Sofa Right', position: [1.12, 0.4, -3.12], rotationY: -0.15, pose: 'seated' },
  { id: 'fairy-autumn', label: 'Autumn Fairy (Hovering by Tree)', position: [-1.65, 1.85, -3.5], rotationY: 0.6, pose: 'perched' },
  { id: 'fairy-spring', label: 'Spring Fairy (Upstairs Loft)', position: [0.85, 4.45, -1.65], rotationY: -0.5, pose: 'perched' },
  { id: 'girl-jeans', label: 'Friend by Kitchen Counter', position: [1.75, 0.4, -2.15], rotationY: -0.8, pose: 'standing' },
];

export async function createChristmasCottage(
  ctx: WorldBuildContext,
  heightAt: (x: number, z: number) => number,
): Promise<ChristmasCottageModule> {
  const { scene, gltfLoader, renderer } = ctx;
  const root = new THREE.Group();
  root.name = 'ChristmasCottagePack';

  const gltf = await gltfLoader.loadAsync('./assets/christmas_cottage.glb');
  const model = gltf.scene;
  model.name = 'christmas_cottage_glb';
  model.position.copy(GLB_OFFSET);

  // Categorized node lists for crisp, instant Exterior / Floor 1 / Floor 2 (Loft) cutaways
  const roofNodes: THREE.Object3D[] = [];
  const floor1InteriorNodes: THREE.Object3D[] = [];
  const floor2Nodes: THREE.Object3D[] = [];
  const frontWallNodes: THREE.Object3D[] = [];
  const frontUpperNodes: THREE.Object3D[] = [];
  const frontLowerNodes: THREE.Object3D[] = [];
  const yardGroundingNodes: THREE.Object3D[] = [];
  const glassMaterials: THREE.MeshStandardMaterial[] = [];
  const emissionMaterials: THREE.MeshStandardMaterial[] = [];
  let doorInteractive: THREE.Object3D = model;
  let fireMesh: THREE.Object3D | null = null;
  let stoolNode: THREE.Object3D | null = null;
  let diningTableNode: THREE.Object3D | null = null;
  let indoorTreeNode: THREE.Object3D | null = null;

  // Inspect & organize top-level scene nodes from the GLB using prefix + raw position
  // (immune to Three.js GLTFLoader stripping dots from names like `Wall_001.001` -> `Wall_001001`!)
  let frontCookieIdx = 0;
  let pine = 0;

  for (const child of [...model.children]) {
    const n = child.name;
    const rawX = child.position.x;
    const rawY = child.position.y;
    const rawZ = child.position.z;

    // The pack uses one shared material atlas. Keep its five gift meshes available for the hunt.
    if (/^(Plantform_|Fence_|Snow_|Present_00[123])/.test(n)) {
      child.visible = false;
      continue;
    }
    if (n.startsWith('Christmass_tree_outdoor_')) {
      const [x, z, scale] = [
        [4.4, -.6, 1.35], [-7.05, .9, 1.22], [-4.9, 1.25, 1.53],
        [7.5, -1.45, 1.12], [-2.1, -7.4, 1.22], [-6.8, -3.4, 1.7], [-4.3, -2.3, 1.25],
      ][pine++];
      child.position.set(x - GLB_OFFSET.x, rawY, z - GLB_OFFSET.z);
      child.scale.multiplyScalar(scale);
      if (pine === 3) child.userData.festivalTree = true;
    } else if (n.startsWith('Snowman_')) {
      child.position.set(5.83 - GLB_OFFSET.x, rawY, 2.32 - GLB_OFFSET.z);
      child.rotation.y = -0.53;
      child.scale.multiplyScalar(.75);
    }

    // Track key interactive & furniture references
    if (n.startsWith('Doorway_001') && rawZ > 0.2) {
      doorInteractive = child;
    } else if (n.startsWith('Fireplace_fire_')) {
      fireMesh = child;
    } else if (n.startsWith('Kitchen_stool_003') && rawX < -1.8) {
      stoolNode = child;
    } else if (n.startsWith('Kitchen_Table_002')) {
      diningTableNode = child;
    } else if (n.startsWith('Christmass_tree_indoor_')) {
      indoorTreeNode = child;
    }

    // Classify cutaway layers cleanly by prefix + raw GLB position
    const isRoof =
      n.startsWith('Roof_') ||
      n.startsWith('Garland_002') ||
      (n.startsWith('Light_003') && rawY > 9.0);

    const isFrontWallShell =
      rawZ > 0.45 &&
      (n.startsWith('Wall_001') ||
        n.startsWith('Window_001') ||
        n.startsWith('Window_002') ||
        n.startsWith('Doorway_001') ||
        n.startsWith('Advent_Wreath_') ||
        n.startsWith('Garland_001') ||
        n.startsWith('Shugar_cane_'));

    const isBackOrSideShell =
      n.startsWith('Wall_') ||
      n.startsWith('Window_') ||
      n.startsWith('Doorway_') ||
      n.startsWith('Shugar_cane_') ||
      (n.startsWith('Advent_Wreath_') && (rawZ < -4.2 || rawX < -4.85 || rawX > 1.15)) ||
      (n.startsWith('Floor_001') && rawY < 4.5);

    const isYardProp =
      n.startsWith('Christmass_tree_outdoor_') ||
      n.startsWith('Snowman_') ||
      (n.startsWith('Cookie_') && rawZ > 1.8) ||
      n.startsWith('Present_001');

    if (isRoof) {
      roofNodes.push(child);
    } else if (isFrontWallShell) {
      frontWallNodes.push(child);
      if (rawY > 6.5) {
        frontUpperNodes.push(child);
      } else {
        frontLowerNodes.push(child);
      }
    } else if (isYardProp) {
      // Align only the 6 flat front stepping-stone biscuits cleanly from front door into the open lawn
      if (n.startsWith('Cookie_') && rawZ > 1.8) {
        frontCookieIdx++;
        child.scale.multiplyScalar(.84);
        child.position.set(
          -1.86 + Math.sin(frontCookieIdx * 0.52) * 0.28,
          rawY,
          1.26 + frontCookieIdx * 0.84,
        );
      }
      yardGroundingNodes.push(child);
    } else if (isBackOrSideShell || (n.startsWith('Cookie_') && rawZ <= 1.8)) {
      // Always visible structural back/side shell, ground floor slab, and front/back door thresholds
    } else if (rawY >= 6.55) {
      floor2Nodes.push(child);
    } else {
      floor1InteriorNodes.push(child);
    }
  }

  // Upgrade GLB materials for cozy miniature twilight realism (matte warmth, crisp bloom emitters, dual-mode glass)
  const seenMats = new Set<THREE.Material>();
  model.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m || seenMats.has(m)) continue;
      seenMats.add(m);
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;

      const mName = m.name || '';
      if (mName === 'Emission' || mName === 'Garland') {
        m.emissive.set('#ffc974');
        m.emissiveIntensity = 2.6;
        m.roughness = 0.25;
        m.toneMapped = true;
        emissionMaterials.push(m);
      } else if (mName === 'Glass') {
        m.transparent = true;
        m.opacity = 0.88;
        m.color.set('#ffe6bd');
        m.emissive.set('#ffba66');
        m.emissiveIntensity = 1.65;
        m.roughness = 0.16;
        m.metalness = 0.05;
        m.depthWrite = false;
        glassMaterials.push(m);
      } else if (mName === 'Cookie' || mName === 'Biscuit' || mName === 'Waffle' || mName === 'Sponge_cake') {
        m.roughness = Math.max(m.roughness, 0.82);
        m.metalness = 0.0;
        m.envMapIntensity = 0.42;
      } else {
        m.roughness = Math.max(m.roughness, 0.72);
        m.envMapIntensity = 0.48;
      }
      m.needsUpdate = true;
    }
  });

  root.add(model);
  root.updateMatrixWorld(true);

  // Ground every exterior yard prop cleanly onto the sculpted snowy terrain surface (zero floating!)
  const tmpBox = new THREE.Box3();
  for (const prop of yardGroundingNodes) {
    tmpBox.setFromObject(prop);
    if (tmpBox.isEmpty()) continue;
    const cx = (tmpBox.min.x + tmpBox.max.x) * 0.5;
    const cz = (tmpBox.min.z + tmpBox.max.z) * 0.5;
    const groundY = heightAt(cx, cz);
    // Keep cookie stepping stones proud of the snow drift so the walkway reads clearly!
    const sink = prop.name.startsWith('Cookie_') ? .044 : 0.07;
    const deltaY = groundY - tmpBox.min.y - sink;
    prop.position.y += deltaY;
  }

  // ============================================================================
  // Practical Warm Cottage Lighting (Twilight Exterior Glow + Firelit Floor 1 & Loft)
  // ============================================================================
  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'CottagePracticalLights';
  root.add(lightsGroup);

  // 1) Crackling Fireplace Light (castShadow=false avoids 6-face cubemap draw-call explosion!)
  const fireplaceLight = new THREE.PointLight('#ff923a', 6.5, 10.5, 1.7);
  fireplaceLight.name = 'CottageFireplaceLight';
  fireplaceLight.position.set(-2.25, 1.05, -2.54);
  fireplaceLight.castShadow = false;
  lightsGroup.add(fireplaceLight);

  // 2) Downstairs Chandelier Warm Room Fill (Floor 1 ceiling center)
  const floor1Fill = new THREE.PointLight('#ffdca8', 4.6, 11.0, 1.55);
  floor1Fill.name = 'Floor1ChandelierLight';
  floor1Fill.position.set(0.25, 2.85, -2.35);
  lightsGroup.add(floor1Fill);

  // 3) Upstairs Loft Bedroom Warm Lamp Glow (Floor 2)
  const loftFill = new THREE.PointLight('#ffd69a', 4.2, 9.5, 1.55);
  loftFill.name = 'Floor2LoftLight';
  loftFill.position.set(0.0, 5.55, -2.35);
  lightsGroup.add(loftFill);

  // 4) Warm Exterior Porch & Eave Fairy-Light Wash spilling onto front door & snowy steps!
  const porchLight = new THREE.PointLight('#ffbe6e', 5.2, 11.5, 1.55);
  porchLight.name = 'CottagePorchGlow';
  porchLight.position.set(0.0, 2.55, 1.15);
  lightsGroup.add(porchLight);

  // 5) Right-Side Victorian Mini Lantern beside the snowy front lawn & cookie path
  const lampGroup = new THREE.Group();
  lampGroup.name = 'LawnMiniStreetlamp';
  const lampX = 3.43;
  const lampZ = 2.08;
  const lampGroundY = heightAt(lampX, lampZ);
  lampGroup.position.set(lampX, lampGroundY - 0.03, lampZ);

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#202630',
    roughness: 0.42,
    metalness: 0.72,
  });
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: '#fff2cf',
    emissive: '#ffcb74',
    emissiveIntensity: 3.4,
    roughness: 0.2,
  });

  const basePedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.34, 12), ironMat);
  basePedestal.position.y = 0.17;
  basePedestal.castShadow = true;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.068, 2.25, 10), ironMat);
  pole.position.y = 1.32;
  pole.castShadow = true;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.07, 0.09, 8), ironMat);
  collar.position.y = 2.42;
  const lanternHead = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.34, 6), lanternGlassMat);
  lanternHead.position.y = 2.62;
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.22, 6), ironMat);
  lanternCap.position.y = 2.89;
  const snowCap = new THREE.Mesh(
    new THREE.ConeGeometry(0.19, 0.13, 6),
    new THREE.MeshStandardMaterial({ color: '#e8f0fa', roughness: 0.85 }),
  );
  snowCap.position.y = 2.95;
  lampGroup.add(basePedestal, pole, collar, lanternHead, lanternCap, snowCap);

  const streetlampLight = new THREE.PointLight('#ffc26e', 7.2, 13.5, 1.5);
  streetlampLight.position.set(0, 2.62, 0);
  lampGroup.add(streetlampLight);
  root.add(lampGroup);

  // Soft warm glowing halos on streetlamp & indoor tree star using shared warmHaloMap
  const lampHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: ctx.pbr.warmHaloMap,
      color: '#ffd085',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  lampHalo.position.set(0, 2.62, 0);
  lampHalo.scale.set(2.7, 2.7, 1);
  lampHalo.userData.stageblock = { role: 'atmosphere', allowFloat: true, allowOverlap: true };
  lampGroup.add(lampHalo);

  // ============================================================================
  // Resident #1 Already Moved In: Our Textured Baby Owl Perched Inside Floor 1!
  // ============================================================================
  let owlHandle: MiniatureOwlHandle | null = null;
  let owlReactionTimer = 0;

  try {
    owlHandle = await createMiniatureOwl({
      gltfLoader,
      renderer,
      scale: 0.34,
      initialAnimation: 'idle',
    });

    // Place Baby Owl cleanly centered on the empty wooden hearth stool (zero prop overlap!)
    let owlX = -0.44;
    let owlY = 0.88;
    let owlZ = -1.03;
    if (stoolNode) {
      root.updateMatrixWorld(true);
      const stBox = new THREE.Box3().setFromObject(stoolNode);
      if (!stBox.isEmpty()) {
        owlX = (stBox.min.x + stBox.max.x) * 0.5;
        owlY = stBox.max.y - 0.005;
        owlZ = (stBox.min.z + stBox.max.z) * 0.5;
      }
    }
    owlHandle.root.position.set(owlX, owlY, owlZ);
    owlHandle.root.rotation.y = 0.25; // Facing warmly toward the viewer!
    root.add(owlHandle.root);

    COTTAGE_FRIEND_ANCHORS[0].position = [owlX, owlY, owlZ];
  } catch (err) {
    console.warn('[christmasCottage] Owl skipped:', err);
  }

  // ============================================================================
  // Outdoor Baby Owl Perched on a Cozy Snow-Dusted Stump by the Cottage Porch!
  // ============================================================================
  let outdoorOwlHandle: MiniatureOwlHandle | null = null;
  let outdoorOwlReactionTimer = 0;
  const outdoorOwlGroup = new THREE.Group();
  outdoorOwlGroup.name = 'OutdoorOwlPerch';
  outdoorOwlGroup.userData.stageblock = { role: 'actor', allowFloat: true, allowOverlap: true };
  try {
    const perchX = -1.42;
    const perchZ = 1.38;
    const perchY = heightAt(perchX, perchZ);
    const stumpH = 0.46;

    const stumpMat = new THREE.MeshStandardMaterial({
      color: '#6e452b',
      map: ctx.pbr.oak.map,
      normalMap: ctx.pbr.oak.normalMap,
      roughness: 0.88,
    });
    const stumpTopMat = new THREE.MeshStandardMaterial({
      color: '#cfa06e',
      roughness: 0.82,
    });
    const stump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.27, stumpH, 14),
      [stumpMat, stumpTopMat, stumpMat],
    );
    stump.position.set(perchX, perchY + stumpH * 0.5 - 0.03, perchZ);
    stump.castShadow = true;
    stump.receiveShadow = true;
    outdoorOwlGroup.add(stump);

    // Little snow collar around the stump base
    const snowCollar = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 10).scale(1.0, 0.24, 1.0),
      new THREE.MeshStandardMaterial({ color: '#e5edff', roughness: 0.9 }),
    );
    snowCollar.position.set(perchX, perchY + 0.02, perchZ);
    snowCollar.receiveShadow = true;
    outdoorOwlGroup.add(snowCollar);

    outdoorOwlHandle = await createMiniatureOwl({
      gltfLoader,
      renderer,
      scale: 0.44,
      initialAnimation: 'lookAround',
    });
    outdoorOwlHandle.root.position.set(perchX, perchY + stumpH - 0.035, perchZ);
    outdoorOwlHandle.root.rotation.y = 0.36;
    outdoorOwlHandle.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.frustumCulled = false;
      }
    });
    outdoorOwlGroup.add(outdoorOwlHandle.root);
    root.add(outdoorOwlGroup);
  } catch (err) {
    console.warn('[christmasCottage] Outdoor owl skipped:', err);
  }

  // Subtle glowing tabletop glass fishbowl centered cleanly on the dining table (ready for Coral Fish!)
  const bowlGroup = new THREE.Group();
  bowlGroup.name = 'CoralFishBowlPlaceholder';
  let bowlX = 0.11;
  let bowlY = 1.14;
  let bowlZ = -1.55;
  if (diningTableNode) {
    root.updateMatrixWorld(true);
    const dtBox = new THREE.Box3().setFromObject(diningTableNode);
    if (!dtBox.isEmpty()) {
      bowlX = (dtBox.min.x + dtBox.max.x) * 0.5;
      bowlY = dtBox.max.y - 0.01;
      bowlZ = (dtBox.min.z + dtBox.max.z) * 0.5;
    }
  }
  bowlGroup.position.set(bowlX, bowlY, bowlZ);
  const bowlGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 20, 16),
    new THREE.MeshPhysicalMaterial({
      color: '#c8f2ff',
      roughness: 0.06,
      transmission: 0.75,
      thickness: 0.12,
      transparent: true,
      opacity: 0.58,
    }),
  );
  bowlGlass.position.y = 0.13;
  const bowlWater = new THREE.Mesh(
    new THREE.SphereGeometry(0.118, 18, 12, 0, Math.PI * 2, Math.PI * 0.25, Math.PI * 0.75),
    new THREE.MeshStandardMaterial({
      color: '#46c4e8',
      emissive: '#1e7fa3',
      emissiveIntensity: 0.55,
      roughness: 0.15,
      transparent: true,
      opacity: 0.78,
    }),
  );
  bowlWater.position.y = 0.125;
  bowlGroup.add(bowlGlass, bowlWater);
  root.add(bowlGroup);

  // ============================================================================
  // Chunky Storybook Framed Nest Photos Inside Floor 1 & Loft (Stageblock Craft!)
  // ============================================================================
  const photoFrames: CottagePhotoFrame[] = [];
  const texLoader = new THREE.TextureLoader();

  const frameWoodMat = new THREE.MeshStandardMaterial({
    color: '#b46230',
    map: ctx.pbr.oak.map,
    normalMap: ctx.pbr.oak.normalMap,
    roughness: 0.78,
    metalness: 0.02,
  });
  const frameIcingMat = createMaterialRecipe('frosting', {
    color: '#fff6e8',
    roughness: 0.55,
    subsurface: { color: '#ffe5c4', strength: 0.35 },
  });
  const hollyGreenMat = new THREE.MeshStandardMaterial({ color: '#247348', roughness: 0.72 });
  const hollyBerryMat = new THREE.MeshStandardMaterial({ color: '#d4353e', roughness: 0.32 });

  function mountFramedPhoto(spec: {
    id: string;
    title: string;
    caption: string;
    imageUrl: string;
    pos: [number, number, number];
    rotY: number;
    width: number;
    height: number;
    floor: 1 | 2;
  }) {
    const holder = new THREE.Group();
    holder.name = 'FramedPhoto_' + spec.id;
    holder.position.set(...spec.pos);
    holder.rotation.y = spec.rotY;

    // Chunky beveled gingerbread-timber outer frame matching cottage style!
    const outerGeo = createBeveledBoxGeometry(spec.width + 0.24, spec.height + 0.24, 0.09, 0.028, 2);
    const outerFrame = new THREE.Mesh(outerGeo, frameWoodMat);
    outerFrame.castShadow = true;
    outerFrame.receiveShadow = true;
    holder.add(outerFrame);

    // Frosted sugar-icing inner trim mat
    const trimGeo = createBeveledBoxGeometry(spec.width + 0.1, spec.height + 0.1, 0.098, 0.016, 2);
    const icingTrim = new THREE.Mesh(trimGeo, frameIcingMat);
    icingTrim.position.z = 0.008;
    holder.add(icingTrim);

    // Warm satin Nano Banana photograph canvas
    const tex = texLoader.load(spec.imageUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const photoMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.48,
      metalness: 0.02,
      emissive: new THREE.Color('#fff2dc'),
      emissiveMap: tex,
      emissiveIntensity: 0.14,
    });
    const photoPlane = new THREE.Mesh(new THREE.PlaneGeometry(spec.width, spec.height), photoMat);
    photoPlane.position.z = 0.062;
    holder.add(photoPlane);

    // Festive tiny holly berries & pine sprig tucked at top-left frame corner
    for (const dx of [-0.04, 0.04]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), hollyGreenMat);
      leaf.scale.set(1.4, 0.7, 0.5);
      leaf.position.set(-spec.width * 0.44 + dx, spec.height * 0.46, 0.06);
      leaf.rotation.z = dx > 0 ? -0.4 : 0.5;
      holder.add(leaf);
    }
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), hollyBerryMat);
    berry.position.set(-spec.width * 0.44, spec.height * 0.45, 0.085);
    holder.add(berry);

    root.add(holder);
    if (spec.floor === 1) floor1InteriorNodes.push(holder);
    else floor2Nodes.push(holder);

    photoFrames.push({
      id: spec.id,
      title: spec.title,
      caption: spec.caption,
      imageUrl: spec.imageUrl,
      mesh: holder,
    });
  }

  mountFramedPhoto({
    id: 'hearth',
    title: 'Warmth by the Hearth',
    caption: 'Quiet evenings, cocoa mugs, and everyone gathered close at Nest.',
    imageUrl: './assets/photo_hearth.webp',
    pos: [0.68, 1.92, -4.38],
    rotY: 0,
    width: 1.12,
    height: 0.84,
    floor: 1,
  });

  mountFramedPhoto({
    id: 'aurora',
    title: 'Lanterns Under the Aurora',
    caption: 'Watching golden sky lanterns rise into the northern lights together.',
    imageUrl: './assets/photo_aurora.webp',
    pos: [2.66, 1.96, -2.15],
    rotY: -Math.PI / 2,
    width: 1.04,
    height: 0.78,
    floor: 1,
  });

  mountFramedPhoto({
    id: 'tree',
    title: 'Stars on the Wishing Tree',
    caption: 'Every anonymous wish shining softly for the year ahead.',
    imageUrl: './assets/photo_tree.webp',
    pos: [0.05, 5.1, -4.22],
    rotY: 0,
    width: 1.12,
    height: 0.84,
    floor: 2,
  });

  // ============================================================================
  // View Mode Switching: Exterior | Floor 1 Cutaway | Floor 2 Loft Cutaway
  // ============================================================================
  let currentMode: CottageViewMode = 'exterior';

  const setViewMode = (mode: CottageViewMode, _instant = false): void => {
    currentMode = mode;

    const showRoof = mode === 'exterior';
    for (const prop of yardGroundingNodes) prop.visible = showRoof;
    lampGroup.visible = showRoof;
    const showFloor1Interior = mode !== 'exterior';
    const showFloor2 = mode === 'loft';
    const showFrontLower = mode === 'exterior';
    const showFrontUpper = mode === 'exterior';

    for (const node of roofNodes) node.visible = showRoof;
    for (const node of floor1InteriorNodes) node.visible = showFloor1Interior;
    for (const node of floor2Nodes) node.visible = showFloor2;
    for (const node of frontWallNodes) node.visible = showFrontLower && showFrontUpper;
    if (owlHandle) {
      owlHandle.root.visible = mode !== 'exterior';
    }
    // Keep only the single playable Owl in the exterior cast (no duplicate static outdoor owl!)
    outdoorOwlGroup.visible = false;
    bowlGroup.visible = mode !== 'exterior';

    // Dual-mode window glass: warm glowing frosted amber outside -> crystal clear cool twilight inside!
    const inside = mode !== 'exterior';
    for (const gm of glassMaterials) {
      if (inside) {
        gm.color.set('#a8c8f0');
        gm.emissive.set('#28446b');
        gm.emissiveIntensity = 0.1;
        gm.opacity = 0.18;
      } else {
        gm.color.set('#ffe6bd');
        gm.emissive.set('#ffba66');
        gm.emissiveIntensity = 2.55;
        gm.opacity = 0.88;
      }
    }

    // Balance interior vs exterior practical lights cleanly
    fireplaceLight.intensity = mode === 'floor1' ? 8.2 : 4.2;
    floor1Fill.intensity = mode === 'floor1' ? 5.6 : 2.2;
    loftFill.intensity = mode === 'loft' ? 5.8 : 2.0;
    porchLight.intensity = mode === 'exterior' ? 5.8 : 1.5;
  };

  setViewMode('exterior', true);
  scene.add(root);

  const triggerOwlReaction = (): void => {
    if (currentMode === 'exterior') {
      if (!outdoorOwlHandle) return;
      outdoorOwlHandle.play('happyFlap', 0.2);
      outdoorOwlReactionTimer = 1.6;
    } else {
      if (!owlHandle) return;
      owlHandle.play('happyFlap', 0.2);
      owlReactionTimer = 1.5;
    }
  };

  const baseFireScale = fireMesh ? fireMesh.scale.clone() : new THREE.Vector3(1, 1, 1);

  const update = (dt: number, elapsed: number): void => {
    // Organic fireplace flicker & cozy flame dance
    const flicker =
      Math.sin(elapsed * 7.3) * 0.45 +
      Math.sin(elapsed * 13.7 + 1.4) * 0.28 +
      Math.sin(elapsed * 21.1) * 0.14;
    const baseFire = currentMode === 'floor1' ? 8.2 : 4.2;
    fireplaceLight.intensity = Math.max(2.0, baseFire + flicker * 0.9);

    if (fireMesh) {
      const fScaleY = 1.0 + Math.sin(elapsed * 9.2) * 0.08 + Math.sin(elapsed * 16.4) * 0.04;
      const fScaleXZ = 1.0 + Math.cos(elapsed * 8.1) * 0.04;
      fireMesh.scale.set(
        baseFireScale.x * fScaleXZ,
        baseFireScale.y * fScaleY,
        baseFireScale.z * fScaleXZ,
      );
    }

    // Gentle festive shimmer on fairy lights & lamp halo
    const twinkle = 4.15 + Math.sin(elapsed * 2.4) * 0.25;
    for (const em of emissionMaterials) {
      em.emissiveIntensity = twinkle;
    }
    lampHalo.material.opacity = 0.78 + Math.sin(elapsed * 3.1) * 0.05;

    // Subtle breath on indoor tree star/boughs if present
    if (indoorTreeNode) {
      indoorTreeNode.rotation.y = Math.sin(elapsed * 0.5) * 0.01;
    }

    if (owlHandle?.root.visible) {
      owlHandle.update(dt, elapsed);
      if (owlReactionTimer > 0) {
        owlReactionTimer -= dt;
        if (owlReactionTimer <= 0) {
          owlHandle.play('idle', 0.35);
        }
      }
    }

    if (outdoorOwlHandle && outdoorOwlGroup.visible) {
      outdoorOwlHandle.update(dt, elapsed);
      if (outdoorOwlReactionTimer > 0) {
        outdoorOwlReactionTimer -= dt;
        if (outdoorOwlReactionTimer <= 0) {
          outdoorOwlHandle.play('lookAround', 0.35);
        }
      }
    }
  };

  const dispose = (): void => {
    scene.remove(root);
    owlHandle?.dispose();
    outdoorOwlHandle?.dispose();
    ironMat.dispose();
    lanternGlassMat.dispose();
    lampHalo.material.dispose();
    bowlGlass.geometry.dispose();
    (bowlGlass.material as THREE.Material).dispose();
    bowlWater.geometry.dispose();
    (bowlWater.material as THREE.Material).dispose();
  };

  return {
    root,
    doorInteractive,
    owlInteractive: owlHandle?.skinnedMesh,
    outdoorOwlInteractive: outdoorOwlHandle?.skinnedMesh,
    photoFrames,
    fireplaceLight,
    porchLight,
    friendAnchors: COTTAGE_FRIEND_ANCHORS,
    setViewMode,
    getViewMode: () => currentMode,
    triggerOwlReaction,
    update,
    dispose,
  };
}
