import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, resample, meshopt, textureCompress, simplify, weld } from '@gltf-transform/functions';
import sharp from 'sharp';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

// Only the wave is used during the sleigh ride. Keep the original rig and atlas.
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read('christmas_pack_free_glb/Separate_assets_glb/Santa.glb');
for (const anim of doc.getRoot().listAnimations()) {
  if (anim.getName() !== 'Santa_WaveHello') anim.dispose();
}
await doc.transform(
  resample(),
  prune(),
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: 0.32, error: 0.002 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 87, resize: [512, 512] }),
  meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 15 }),
);
await io.write('public/cast/santa.glb', doc);
