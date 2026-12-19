import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import type { TextureSize } from '../core/quality';

export type SurfaceName = 'terracotta' | 'bark' | 'wood_planks' | 'moss' | 'stone_path';

export interface SurfaceMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

/** Loads the KTX2 texture sets produced by assets-src/scripts/encode-ktx2.mjs. */
export class TextureLibrary {
  private readonly loader: KTX2Loader;
  private readonly cache = new Map<SurfaceName, Promise<SurfaceMaps>>();

  constructor(
    renderer: THREE.WebGLRenderer,
    private readonly size: TextureSize,
  ) {
    const base = import.meta.env.BASE_URL;
    this.loader = new KTX2Loader().setTranscoderPath(`${base}basis/`).detectSupport(renderer);
  }

  surface(name: SurfaceName): Promise<SurfaceMaps> {
    let entry = this.cache.get(name);
    if (!entry) {
      entry = this.loadSurface(name);
      this.cache.set(name, entry);
    }
    return entry;
  }

  private async loadSurface(name: SurfaceName): Promise<SurfaceMaps> {
    if (this.size === 1024) return this.loadSize(name, 1024);
    // Offline, only the small set is stored on the device (src/pwa/sw.js).
    return this.loadSize(name, this.size).catch(() => this.loadSize(name, 1024));
  }

  private async loadSize(name: SurfaceName, size: TextureSize): Promise<SurfaceMaps> {
    const dir = `${import.meta.env.BASE_URL}textures/${size}/${name}`;
    const [map, normalMap, roughnessMap] = await Promise.all([
      this.loader.loadAsync(`${dir}_albedo.ktx2`),
      this.loader.loadAsync(`${dir}_normal.ktx2`),
      this.loader.loadAsync(`${dir}_rough.ktx2`),
    ]);
    map.colorSpace = THREE.SRGBColorSpace;
    normalMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.colorSpace = THREE.NoColorSpace;
    for (const t of [map, normalMap, roughnessMap]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
    }
    return { map, normalMap, roughnessMap };
  }

  /** Clones the maps with a UV repeat (clones share the GPU texture). */
  static withRepeat(maps: SurfaceMaps, x: number, y: number): SurfaceMaps {
    const clone = (t: THREE.Texture) => {
      const c = t.clone();
      c.repeat.set(x, y);
      return c;
    };
    return {
      map: clone(maps.map),
      normalMap: clone(maps.normalMap),
      roughnessMap: clone(maps.roughnessMap),
    };
  }

  dispose(): void {
    this.loader.dispose();
  }
}
