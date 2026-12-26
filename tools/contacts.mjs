// Run inside the Vite preview via tools/village.cjs --contacts. Sample the
// real skins and pivot with a deterministic clock, independent of render speed.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Actor } from '../src/game/cast';
import { Encounter } from '../src/game/encounter';
import { makeSwing } from '../src/game/swing';
import { palette } from '../src/world/timber';

// The head joint is at the base of the skull. Compare hands with the
// animated surface, including hair, instead of using the neck as a proxy.
function skinDistance(actor, worldPoint) {
  const vertex = new T.Vector3();
  let distance = Infinity;
  actor.root.updateMatrixWorld(true);
  actor.model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const count = mesh.geometry.getAttribute('position').count;
    for (let i = 0; i < count; i++) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      distance = Math.min(distance, vertex.distanceToSquared(worldPoint));
    }
  });
  return Math.sqrt(distance);
}
export async function checkContacts() {
  const loader = new GLTFLoader().setPath('/').setMeshoptDecoder(MeshoptDecoder);
  const shadow = new T.Texture();
  const ctx = {
    scene: new T.Scene(),
    camera: new T.PerspectiveCamera(),
    gltfLoader: loader,
    pbr: {
      oak: { map: shadow, normalMap: shadow },
      snow: { normalMap: shadow },
      warmHaloMap: shadow,
    },
  };
  const make = async (id, size) =>
    new Actor({ gltf: await loader.loadAsync('cast/' + id + '.glb') }, id, size, shadow);
  const [girl, boy, cat] = await Promise.all([
    make('girl_pigtails', 1.64),
    make('boy_striped', 1.56),
    make('kitten', 1.15),
  ]);
  const checks = [];
  for (const player of [girl, boy]) {
    const other = player === girl ? boy : girl;
    for (const dt of [1 / 60, 1 / 20]) {
      const swing = await makeSwing(ctx, palette(ctx), shadow);
      const peaks = [],
        errors = [];
      player.step(0, 5.9, -2.64, 0, 0, true);
      const push = new Encounter('Dori', 'push', player, undefined, swing, () => {
        peaks.push(swing.status.amplitude);
        for (const side of [-1, 1])
          errors.push(player.pose.palm(side).distanceTo(swing.handle(side)));
      });
      for (let i = 0; i < 3; i++) push.enqueue();
      for (let t = 0; t < 18 && !push.done; t += dt) {
        push.move(dt);
        swing.update(dt, t, player.root.position, false, false, false);
        push.pose(false);
      }
      const result = { id: player.id, dt, peaks, pushGap: Math.max(...errors) };
      const reduced = await makeSwing(ctx, palette(ctx), shadow);
      for (let i = 0; i < 6; i++) reduced.push(true);
      if (reduced.status.amplitude > 0.115001) throw Error('Reduced motion swing cap');
      let seatedContacts = 0;
      const hug = new Encounter('Dori', 'hug', player, undefined, swing, () => seatedContacts++);
      for (let t = 0; t < 10 && !hug.done; t += dt) {
        hug.move(dt);
        swing.update(dt, t, player.root.position, false, false, true, hug.squeeze);
        hug.pose(false);
        if (Math.abs(hug.progress - 1.1) < dt) {
          const palm = swing.root.getObjectByName('GripL').getWorldPosition(new T.Vector3());
          result.seatedGap = skinDistance(player, palm);
          if (swing.status.amplitude > 0.015) throw Error('Seat moving during embrace');
        }
      }
      if (!hug.done || seatedContacts !== 1 || !(result.seatedGap < 0.059))
        throw Error('Seated arm reach ' + result.seatedGap);
      for (const kind of ['five', 'hug', 'dance', 'twirl', 'pet']) {
        const friend = kind === 'pet' ? cat : other;
        player.step(0, 0, 1.9, Math.PI, 0, true);
        friend.step(0, 0, 0, 0, 0, true);
        let contacts = 0;
        const action = new Encounter(
          kind === 'pet' ? 'Debs' : 'Scar',
          kind,
          player,
          friend,
          swing,
          () => {
            contacts++;
            if (kind === 'five') {
              const hand = player.pose.palm(-1);
              result.fiveGap = hand.distanceTo(friend.pose.palm(1));
              const packet = player.pose.snapshot();
              if (
                packet.length !== 63 ||
                !packet.every((n) => Number.isInteger(n) && Math.abs(n) <= 1000)
              )
                throw Error('Invalid multiplayer pose packet');
              player.pose.clear();
              player.pose.applySnapshot(packet);
              if (player.pose.palm(-1).distanceTo(hand) > 0.005)
                throw Error('Pose changed in transit');
            }
            if (kind === 'pet') {
              const crown = cat.pose.bones.Head.localToWorld(new T.Vector3(0.034, 0.263, 0.111));
              result.petGap = player.pose.palm(-1).distanceTo(crown);
              result.furGap = skinDistance(cat, player.pose.palm(-1));
            }
          },
        );
        for (let t = 0; t < 6 && !action.done; t += dt) {
          action.move(dt);
          friend.play('Idle');
          friend.step(dt, 0, 0, 0);
          action.pose(false);
          if (kind === 'hug' && action.squeeze > 0.6) {
            // Measure the fronts of the faces along the partner's shoulder line.
            // Their necks can be apart even when both noses turn inward.
            const face = (actor) =>
              friend.root.worldToLocal(
                actor.pose.bones.Head.localToWorld(new T.Vector3(0, 0.14, 0.15)),
              );
            const separation = face(player).x - face(friend).x;
            result.faceSeparation = Math.min(result.faceSeparation ?? Infinity, separation);
          }
          if (kind === 'hug' && Math.abs(action.progress - 1) < dt) {
            const hand = friend.root.worldToLocal(player.pose.palm(-1));
            result.hugDepth = hand.z;
            result.hugGap = Math.max(
              ...[-1, 1].map((s) => skinDistance(friend, player.pose.palm(s))),
            );
            result.returnGap = Math.max(
              ...[-1, 1].map((s) => skinDistance(player, friend.pose.palm(s))),
            );
          }
          for (const actor of [player, friend]) {
            if (!Number.isFinite(actor.pose.palm(1).length()))
              throw Error('Invalid ' + kind + ' pose');
          }
        }
        if (!action.done || contacts !== 1) throw Error('Incomplete ' + kind);
      }
      checks.push(result);
    }
  }
  return checks;
}
