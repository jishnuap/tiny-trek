# Tiny Trek

A cozy 3D miniature backyard adventure for iPad. See [PLAN.md](PLAN.md), and
[docs/REFERENCE.md](docs/REFERENCE.md) for where everything is.

## Develop

```bash
npm install
npm run dev        # serves on your LAN too — open the printed Network URL on the iPad
```

URL overrides: `?tex=1024|2048` (texture set), `?dpr=1.5` (pixel-ratio cap).

## Asset pipeline

| Script                    | What it does                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm run assets:textures` | Removes the watermark from `art/tex_*.png`, derives normal + roughness maps → `assets-src/textures/` |
| `npm run assets:ktx2`     | Encodes those to KTX2 → `public/textures/{1024,2048}/` (~6 min)                                      |
| `npm run assets:palette`  | Samples concept colours → `assets-src/palette-samples.json`, `art/compare/palette-swatches.png`      |
| `npm run assets:basis`    | Copies the Basis transcoder into `public/basis/` (re-run after upgrading three)                      |

## Deploy

Pushing to `main` builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`).
