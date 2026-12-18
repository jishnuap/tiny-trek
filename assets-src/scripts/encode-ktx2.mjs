// Encodes the cleaned textures in assets-src/textures/ to KTX2 (Basis Universal),
// which stays compressed on the GPU — essential for the iPad's memory budget.
//   albedo / roughness → ETC1S (small files)
//   normal             → UASTC + RDO + Zstd (keeps normal detail, avoids blocky lighting)
// Output: public/textures/{1024,2048}/<name>_<kind>.ktx2
//
// Usage: node assets-src/scripts/encode-ktx2.mjs

import { encodeToKTX2 } from 'ktx2-encoder';
import sharp from 'sharp';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SRC = path.join(ROOT, 'assets-src/textures');
const OUT = path.join(ROOT, 'public/textures');

const imageDecoder = async (buffer) => {
  const { data, info } = await sharp(buffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};

const OPTIONS = {
  albedo: { isUASTC: false, qualityLevel: 200, compressionLevel: 3, isPerceptual: true },
  rough: { isUASTC: false, qualityLevel: 160, compressionLevel: 3, isPerceptual: false },
  normal: {
    isUASTC: true,
    isNormalMap: true,
    isPerceptual: false,
    enableRDO: true,
    rdoQualityLevel: 1,
    needSupercompression: true,
  },
};

const files = (await readdir(SRC)).filter((f) =>
  /_(albedo|normal|rough)_(1024|2048)\.png$/.test(f),
);
let total = 0;
for (const file of files.sort()) {
  const [, name, kind, size] = file.match(/^(.+)_(albedo|normal|rough)_(\d+)\.png$/);
  const outDir = path.join(OUT, size);
  await mkdir(outDir, { recursive: true });
  const ktx = await encodeToKTX2(new Uint8Array(await readFile(path.join(SRC, file))), {
    ...OPTIONS[kind],
    generateMipmap: true,
    isYFlip: true,
    imageDecoder,
  });
  await writeFile(path.join(outDir, `${name}_${kind}.ktx2`), ktx);
  total += ktx.byteLength;
  console.log(`✓ ${size}/${name}_${kind}.ktx2  ${(ktx.byteLength / 1024).toFixed(0)} KB`);
}
console.log(`Total ${(total / 1024 / 1024).toFixed(1)} MB`);
