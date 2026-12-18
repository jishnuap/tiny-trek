// Texture prep for Tiny Trek.
// - Removes the image generator's sparkle watermark (bottom-right) by blending in a
//   patch copied from elsewhere in the same texture, through a feathered circular mask.
// - Derives a tangent-space normal map (from luminance as height) and a roughness map.
// - Writes 2048 and 1024 PNGs to assets-src/textures/ (originals in art/ stay untouched).
//
// Usage: node assets-src/scripts/clean-textures.mjs

import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SRC = path.join(ROOT, 'art');
const OUT = path.join(ROOT, 'assets-src/textures');

/** name → per-texture settings */
const TEXTURES = {
  terracotta: { normalStrength: 1.5, roughness: [0.75, 0.95] },
  bark: { normalStrength: 4.0, roughness: [0.7, 0.95] },
  wood_planks: { normalStrength: 2.5, roughness: [0.6, 0.9] },
  moss: { normalStrength: 3.0, roughness: [0.85, 1.0] },
  stone_path: { normalStrength: 3.5, roughness: [0.65, 0.95] },
};

// Watermark position on a 2048² texture (measured from the source images).
const WM = { cx: 1936, cy: 1936, radius: 64, feather: 24 };
/**
 * Find the patch offset whose surroundings best match the watermark's surroundings:
 * compare the feather ring (which is clean) at every candidate position and keep the
 * one with the smallest colour difference. Keeps plank gaps and stone joints aligned.
 */
function findPatchOffset(data, w, h, ch) {
  const r0 = WM.radius;
  const r1 = WM.radius + WM.feather;
  const ring = [];
  for (let y = -r1; y <= r1; y += 2) {
    for (let x = -r1; x <= r1; x += 2) {
      const d = Math.hypot(x, y);
      if (d >= r0 && d < r1) ring.push([x, y]);
    }
  }
  const STEP = 8;
  let best = { dx: 0, dy: 0, score: Infinity };
  for (let sy = r1; sy < h - r1; sy += STEP) {
    for (let sx = r1; sx < w - r1; sx += STEP) {
      // Source patch must not overlap the watermark itself.
      if (Math.hypot(sx - WM.cx, sy - WM.cy) < 2 * r1) continue;
      let score = 0;
      for (const [x, y] of ring) {
        const di = ((WM.cy + y) * w + (WM.cx + x)) * ch;
        const si = ((sy + y) * w + (sx + x)) * ch;
        for (let c = 0; c < 3; c++) {
          const diff = data[di + c] - data[si + c];
          score += diff * diff;
        }
        if (score >= best.score) break;
      }
      if (score < best.score) best = { dx: sx - WM.cx, dy: sy - WM.cy, score };
    }
  }
  return best;
}

function removeWatermark(data, w, h, ch) {
  const PATCH_OFFSET = findPatchOffset(data, w, h, ch);
  const out = Buffer.from(data);
  const r0 = WM.radius;
  const r1 = WM.radius + WM.feather;
  for (let y = WM.cy - r1; y <= WM.cy + r1; y++) {
    for (let x = WM.cx - r1; x <= WM.cx + r1; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const d = Math.hypot(x - WM.cx, y - WM.cy);
      if (d >= r1) continue;
      // 1 inside the core, smooth falloff across the feather ring.
      const t = d <= r0 ? 1 : 1 - (d - r0) / (r1 - r0);
      const a = t * t * (3 - 2 * t);
      const sx = x + PATCH_OFFSET.dx;
      const sy = y + PATCH_OFFSET.dy;
      const di = (y * w + x) * ch;
      const si = (sy * w + sx) * ch;
      for (let c = 0; c < 3; c++) {
        out[di + c] = Math.round(data[di + c] * (1 - a) + data[si + c] * a);
      }
    }
  }
  return out;
}

const lum = (d, i) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;

/** Height-from-luminance normal map. Wraps at edges so it stays tileable. */
function normalMap(data, w, h, ch, strength) {
  const out = Buffer.alloc(w * h * 3);
  const H = (x, y) => lum(data, (((y + h) % h) * w + ((x + w) % w)) * ch);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sobel
      const tl = H(x - 1, y - 1),
        t = H(x, y - 1),
        tr = H(x + 1, y - 1);
      const l = H(x - 1, y),
        r = H(x + 1, y);
      const bl = H(x - 1, y + 1),
        b = H(x, y + 1),
        br = H(x + 1, y + 1);
      const dx = tr + 2 * r + br - (tl + 2 * l + bl);
      const dy = bl + 2 * b + br - (tl + 2 * t + tr);
      let nx = -dx * strength,
        ny = dy * strength,
        nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const o = (y * w + x) * 3;
      out[o] = Math.round((nx * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
    }
  }
  return out;
}

/** Darker crevices = rougher; lighter raised areas = slightly smoother. */
function roughnessMap(data, w, h, ch, [lo, hi]) {
  const out = Buffer.alloc(w * h);
  for (let i = 0, p = 0; p < w * h; p++, i += ch) {
    const v = hi - (hi - lo) * lum(data, i);
    out[p] = Math.round(Math.min(1, Math.max(0, v)) * 255);
  }
  return out;
}

async function writeSizes(buf, w, h, channels, base) {
  const img = () => sharp(buf, { raw: { width: w, height: h, channels } });
  await img().png({ compressionLevel: 9 }).toFile(`${base}_2048.png`);
  await img()
    .resize(1024, 1024, { kernel: 'lanczos3' })
    .png({ compressionLevel: 9 })
    .toFile(`${base}_1024.png`);
}

await mkdir(OUT, { recursive: true });
for (const [name, cfg] of Object.entries(TEXTURES)) {
  const { data, info } = await sharp(path.join(SRC, `tex_${name}.png`))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: ch } = info;
  if (w !== 2048 || h !== 2048) throw new Error(`${name}: expected 2048², got ${w}×${h}`);

  const albedo = removeWatermark(data, w, h, ch);
  await writeSizes(albedo, w, h, ch, path.join(OUT, `${name}_albedo`));
  await writeSizes(
    normalMap(albedo, w, h, ch, cfg.normalStrength),
    w,
    h,
    3,
    path.join(OUT, `${name}_normal`),
  );
  await writeSizes(
    roughnessMap(albedo, w, h, ch, cfg.roughness),
    w,
    h,
    1,
    path.join(OUT, `${name}_rough`),
  );
  console.log(`✓ ${name}`);
}
