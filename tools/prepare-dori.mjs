import { skinDori } from './dori-skin.mjs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
// Three ships the JS Draco decoder as a classic script, not an ES module.
const source = readFileSync('node_modules/three/examples/jsm/libs/draco/draco_decoder.js', 'utf8');
const factory = runInNewContext(source + ';DracoDecoderModule', {
  console,
  TextDecoder,
  setTimeout,
  clearTimeout,
});
const decoder = await factory();
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': decoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(process.argv[2]);
for (const ext of doc.getRoot().listExtensionsUsed())
  if (ext.extensionName === 'KHR_draco_mesh_compression') ext.dispose();
skinDori(doc);
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 89, resize: [1024, 1024] }),
  meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 15 }),
);
await io.write('public/cast/dori.glb', doc);
