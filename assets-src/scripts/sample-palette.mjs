// Extracts dominant colours from each concept render (k-means in RGB on a downscaled copy)
// and writes them to assets-src/palette-samples.json plus a swatch sheet PNG for review.
// Named palette tokens in src/render/palette.ts are picked from these samples.
//
// Usage: node assets-src/scripts/sample-palette.mjs

import sharp from 'sharp';
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const ART = path.join(ROOT, 'art');
const K = 10;

function kmeans(px, k, iters = 20) {
  // Deterministic init: evenly spaced pixels sorted by luminance.
  const sorted = [...px].sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  let cents = Array.from({ length: k }, (_, i) => [
    ...sorted[Math.floor(((i + 0.5) / k) * sorted.length)],
  ]);
  let counts = new Array(k).fill(0);
  for (let it = 0; it < iters; it++) {
    const sums = cents.map(() => [0, 0, 0]);
    counts = new Array(k).fill(0);
    for (const p of px) {
      let bi = 0,
        bd = Infinity;
      for (let c = 0; c < k; c++) {
        const d = (p[0] - cents[c][0]) ** 2 + (p[1] - cents[c][1]) ** 2 + (p[2] - cents[c][2]) ** 2;
        if (d < bd) {
          bd = d;
          bi = c;
        }
      }
      sums[bi][0] += p[0];
      sums[bi][1] += p[1];
      sums[bi][2] += p[2];
      counts[bi]++;
    }
    cents = cents.map((c, i) => (counts[i] ? sums[i].map((s) => s / counts[i]) : c));
  }
  const total = px.length;
  return cents
    .map((c, i) => ({ rgb: c.map(Math.round), share: counts[i] / total }))
    .sort((a, b) => b.share - a.share);
}

const hex = ([r, g, b]) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');

const concepts = (await readdir(ART)).filter((f) => /^concept_0[1-5].*\.png$/.test(f)).sort();
const result = {};
const rows = [];
for (const file of concepts) {
  const { data, info } = await sharp(path.join(ART, file))
    .resize(192, 108)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const px = [];
  for (let i = 0; i < info.width * info.height * 3; i += 3)
    px.push([data[i], data[i + 1], data[i + 2]]);
  const swatches = kmeans(px, K);
  const name = file.replace(/^concept_\d+_|\.png$/g, '');
  result[name] = swatches.map((s) => ({ hex: hex(s.rgb), share: +s.share.toFixed(3) }));
  rows.push(swatches.map((s) => s.rgb));
  console.log(name.padEnd(14), result[name].map((s) => s.hex).join(' '));
}
await writeFile(
  path.join(ROOT, 'assets-src/palette-samples.json'),
  JSON.stringify(result, null, 2) + '\n',
);

// Swatch sheet: one row per concept, K swatches of 64px.
const S = 64;
const sheet = Buffer.alloc(K * S * rows.length * S * 3);
rows.forEach((row, r) =>
  row.forEach((rgb, c) => {
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const o = ((r * S + y) * K * S + c * S + x) * 3;
        sheet[o] = rgb[0];
        sheet[o + 1] = rgb[1];
        sheet[o + 2] = rgb[2];
      }
  }),
);
await sharp(sheet, { raw: { width: K * S, height: rows.length * S, channels: 3 } })
  .png()
  .toFile(path.join(ROOT, 'art/compare/palette-swatches.png'));
