/** The garden fence along the back: weathered pickets, seen through the haze. Visual only. */
import * as THREE from 'three';
import { mulberry32 } from '../../render/noise';
import { surface } from '../../render/surfaces';
import type { TextureLibrary } from '../../render/textures';
import { HALF } from '../layout';
import { Bag, board, move, place } from './kit';

export function createFence(textures: TextureLibrary): THREE.Mesh {
  const bag = new Bag();
  const rand = mulberry32(5);
  const z = -HALF - 2;
  const from = -HALF - 40;
  const to = HALF + 40;
  const step = 9;
  for (let x = from; x < to; x += step) {
    const h = 43 + rand() * 2.4;
    const tone = new THREE.Color('#a58a66').multiplyScalar(0.82 + rand() * 0.3).getStyle();
    const m = place([x + step / 2, h / 2 - 2, z], [0, 0, (rand() - 0.5) * 0.012]);
    bag.add(board(step - 0.6, h, 1, 'y', rand() * 10), tone, m);
    // Clipped top corners.
    const top = new THREE.CylinderGeometry((step - 0.6) * 0.36, (step - 0.6) * 0.5, 2.6, 4, 1);
    top.rotateY(Math.PI / 4).scale(1.414, 1, 0.17);
    bag.add(top, tone, m.clone().multiply(move(0, h / 2 + 1.28, 0)));
  }
  for (const y of [9, 33]) {
    for (let x = from; x < to; x += 55) {
      bag.add(board(54.6, 4, 1.6, 'x', rand() * 10), '#8f744f', move(x + 27.5, y, z + 1.2));
    }
  }
  return bag.mesh(surface(textures, 'wood_planks', { moss: 0.5, roughness: 0.95 }), 'fence');
}
