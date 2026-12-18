/**
 * Home-screen icons from Yamika's front portrait (art/ref/yamika_front.png): her face and
 * acorn hat on a warm glow. Writes public/icons/*.png.
 *
 *   npm run assets:icons
 */
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = join(root, 'art/ref/yamika_front.png');
const out = join(root, 'public/icons');
mkdirSync(out, { recursive: true });

const SIZE = 1024;
/** Square around her hat, face and shoulders, in the portrait's pixels. */
const CROP = { left: 150, top: 8, width: 580, height: 580 };

/** Warm cream-to-honey glow behind her (opaque: iOS icons can't be transparent). */
const background = (size) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs><radialGradient id="g" cx="50%" cy="42%" r="70%">
      <stop offset="0" stop-color="#fff6df"/><stop offset="0.55" stop-color="#f7dfa6"/>
      <stop offset="1" stop-color="#e9ab55"/></radialGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/></svg>`);

/** `inset`: share of the icon left as margin around her (maskable icons need a safe zone). */
async function icon(name, size, inset) {
  const inner = Math.round(SIZE * (1 - inset * 2));
  const portrait = await sharp(src)
    .extract(CROP)
    .resize(inner, inner, { kernel: 'lanczos3' })
    .png()
    .toBuffer();
  // The portrait's own cream background, faded out towards the edges, so it melts into the glow.
  const fade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${inner}" height="${inner}">
    <defs><radialGradient id="m" cx="50%" cy="46%" r="54%">
      <stop offset="0.74" stop-color="#fff"/><stop offset="0.93" stop-color="#fff" stop-opacity="0"/>
    </radialGradient></defs><rect width="100%" height="100%" fill="url(#m)"/></svg>`);
  const soft = await sharp(portrait)
    .composite([{ input: fade, blend: 'dest-in' }])
    .png()
    .toBuffer();
  const offset = Math.round((SIZE - inner) / 2);
  // Composite at full size first (sharp would otherwise resize before compositing).
  const full = await sharp(background(SIZE))
    .composite([{ input: soft, left: offset, top: Math.round(offset * 1.15) }])
    .png()
    .toBuffer();
  await sharp(full)
    .resize(size, size, { kernel: 'lanczos3' })
    .flatten({ background: '#f7dfa6' })
    .png({ compressionLevel: 9 })
    .toFile(join(out, name));
  console.log(name);
}

await icon('apple-touch-icon.png', 180, 0);
await icon('icon-192.png', 192, 0);
await icon('icon-512.png', 512, 0);
await icon('icon-maskable-512.png', 512, 0.1);
await icon('favicon-32.png', 32, 0);
