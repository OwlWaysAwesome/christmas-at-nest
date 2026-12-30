// Import finished, single-scene artwork, keeping the original framing.
// node tools/resident-photos.cjs Billu.png Barry.png Debs.png
const sharp = require('sharp');
const residents = ['boy_striped', 'grandpa', 'kitten'];
async function importPrints(files) {
  if (files.length !== residents.length)
    throw Error('Supply one full scene each for Billu, Barry and Debs.');
  const photos = await Promise.all(
    files.map(async (file) => {
      const source = sharp(file);
      const { width, height } = await source.metadata();
      if (width < 1024 || Math.abs(width / height - 4 / 3) > 0.015)
        throw Error(file + ' should be a landscape 4:3 scene at least 1024 pixels wide');
      return source;
    }),
  );
  for (const [i, photo] of photos.entries())
    await photo
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 92 })
      .toFile('public/assets/memory-' + residents[i] + '.webp');
}
importPrints(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
