/** Painted wings: Yamika's Bee Wings (clear, veined, shimmering) and Clementine's butterfly wings. */
import * as THREE from 'three';
import { grid } from './kit';

type Pt = [number, number];
type Curve = [Pt, Pt, Pt];

/** A closed outline made of bezier curves, starting at the wing's root. Canvas pixels. */
interface Outline {
  from: Pt;
  curves: Curve[];
}

function trace(g: CanvasRenderingContext2D, o: Outline): void {
  g.beginPath();
  g.moveTo(...o.from);
  for (const [a, b, c] of o.curves) g.bezierCurveTo(...a, ...b, ...c);
  g.closePath();
}

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Gently cupped card, root at the origin, spreading towards +x. */
function wingCard(w: number, h: number, drop: number, cup: number): THREE.BufferGeometry {
  const g = grid(
    6,
    8,
    (u, v, out) =>
      out.set(v * w, u * h - drop, Math.sin(v * Math.PI * 0.9) * cup - v * v * cup * 0.4),
    { closed: false },
  );
  return g;
}

// ───────────────────────────── Bee Wings ─────────────────────────────

/** Both wings of one side share a picture: the fore wing above, the hind wing below. */
function beeWingTexture(): THREE.Texture {
  const fore: Outline = {
    from: [8, 300],
    curves: [
      [
        [60, 190],
        [210, 40],
        [380, 14],
      ],
      [
        [500, -4],
        [520, 90],
        [440, 176],
      ],
      [
        [350, 268],
        [150, 316],
        [8, 300],
      ],
    ],
  };
  const hind: Outline = {
    from: [8, 306],
    curves: [
      [
        [120, 300],
        [300, 316],
        [348, 384],
      ],
      [
        [380, 452],
        [290, 506],
        [200, 486],
      ],
      [
        [110, 462],
        [40, 380],
        [8, 306],
      ],
    ],
  };
  return canvas(512, 512, (g) => {
    for (const [o, veins] of [
      [
        hind,
        [
          [
            [60, 330],
            [190, 350],
            [336, 400],
          ],
          [
            [50, 340],
            [150, 400],
            [262, 488],
          ],
          [
            [40, 350],
            [90, 410],
            [150, 466],
          ],
        ],
      ],
      [
        fore,
        [
          [
            [90, 220],
            [240, 90],
            [440, 40],
          ],
          [
            [100, 250],
            [260, 150],
            [474, 110],
          ],
          [
            [110, 280],
            [260, 220],
            [420, 190],
          ],
          [
            [90, 295],
            [200, 284],
            [310, 262],
          ],
        ],
      ],
    ] as [Outline, Pt[][]][]) {
      g.save();
      trace(g, o);
      g.clip();
      // Soap-bubble colours, clearer near her back.
      const sheen = g.createLinearGradient(0, 480, 480, 20);
      sheen.addColorStop(0, 'rgba(255,244,214,0.30)');
      sheen.addColorStop(0.3, 'rgba(190,236,255,0.50)');
      sheen.addColorStop(0.55, 'rgba(214,196,255,0.58)');
      sheen.addColorStop(0.78, 'rgba(255,196,226,0.62)');
      sheen.addColorStop(1, 'rgba(255,232,170,0.72)');
      g.fillStyle = sheen;
      g.fillRect(0, 0, 512, 512);
      // Cells between the veins.
      g.strokeStyle = 'rgba(176,122,48,0.55)';
      g.lineWidth = 2.5;
      for (let i = 0; i < veins.length - 1; i++) {
        for (let k = 1; k <= 4; k++) {
          const on = (v: Pt[], t: number): Pt => {
            const s = 1 - t;
            const [p0, p1, p2, p3] = [o.from, v[0], v[1], v[2]];
            const f = (d: 0 | 1) =>
              s ** 3 * p0[d] + 3 * s * s * t * p1[d] + 3 * s * t * t * p2[d] + t ** 3 * p3[d];
            return [f(0), f(1)];
          };
          const a = on(veins[i], 0.28 + k * 0.145);
          const b = on(veins[i + 1], 0.22 + k * 0.145 + (k % 2) * 0.04);
          g.beginPath();
          g.moveTo(...a);
          g.quadraticCurveTo((a[0] + b[0]) / 2 + 9, (a[1] + b[1]) / 2, ...b);
          g.stroke();
        }
      }
      g.strokeStyle = 'rgba(160,104,36,0.9)';
      g.lineCap = 'round';
      for (const [i, v] of veins.entries()) {
        g.lineWidth = 6 - i * 0.9;
        g.beginPath();
        g.moveTo(...o.from);
        g.bezierCurveTo(...v[0], ...v[1], ...v[2]);
        g.stroke();
      }
      // Sparkles.
      g.fillStyle = 'rgba(255,255,255,0.95)';
      for (let i = 0; i < 26; i++) {
        const x = 70 + ((i * 197) % 420);
        const y = 20 + ((i * 131) % 470);
        g.beginPath();
        g.arc(x, y, 1.6 + (i % 3) * 1.3, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      trace(g, o);
      g.strokeStyle = 'rgba(198,138,52,1)';
      g.lineWidth = 8;
      g.lineJoin = 'round';
      g.stroke();
      g.strokeStyle = 'rgba(255,230,160,0.9)';
      g.lineWidth = 2.5;
      g.stroke();
    }
  });
}

/** Her wings, hinged on her back; children 0 and 1 are the right and left side. */
export function makeBeeWings(): THREE.Group {
  const group = new THREE.Group();
  const tex = beeWingTexture();
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: '#ffffff',
    emissiveMap: tex,
    emissiveIntensity: 0.28,
    transparent: true,
    roughness: 0.15,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  // The picture's root sits 302/512 of the way down it.
  const size = 0.78;
  const geo = wingCard(size, size, size * (1 - 302 / 512), -0.09);
  for (const side of [1, -1]) {
    const hinge = new THREE.Group();
    const m = new THREE.Mesh(geo, mat);
    m.scale.x = side;
    m.rotation.x = -0.12;
    hinge.add(m);
    group.add(hinge);
  }
  return group;
}

// ───────────────────────────── butterfly wings ─────────────────────────────

/** Orange like her scarf, with the yellow rings she had as a caterpillar. */
export function butterflyWingTexture(): THREE.Texture {
  const fore: Outline = {
    from: [10, 300],
    curves: [
      [
        [50, 180],
        [230, 20],
        [420, 12],
      ],
      [
        [506, 10],
        [516, 70],
        [470, 120],
      ],
      [
        [448, 160],
        [462, 190],
        [420, 232],
      ],
      [
        [360, 296],
        [150, 330],
        [10, 300],
      ],
    ],
  };
  const hind: Outline = {
    from: [10, 304],
    curves: [
      [
        [150, 300],
        [330, 270],
        [380, 330],
      ],
      [
        [410, 366],
        [388, 392],
        [372, 408],
      ],
      [
        [364, 440],
        [330, 452],
        [308, 462],
      ],
      [
        [280, 500],
        [226, 508],
        [190, 486],
      ],
      [
        [110, 450],
        [40, 380],
        [10, 304],
      ],
    ],
  };
  const ring = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => {
    for (const [k, c] of [
      [1, '#5a2a1e'],
      [0.82, '#ffe08a'],
      [0.52, '#4f9a94'],
      [0.28, '#2c2030'],
    ] as [number, string][]) {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x, y, r * k, r * k * 0.92, 0.4, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(x - r * 0.12, y - r * 0.12, r * 0.1, 0, Math.PI * 2);
    g.fill();
  };
  return canvas(512, 512, (g) => {
    for (const [o, veins, tone] of [
      [
        hind,
        [
          [
            [120, 310],
            [260, 310],
            [384, 372],
          ],
          [
            [90, 330],
            [210, 370],
            [340, 446],
          ],
          [
            [70, 350],
            [140, 410],
            [250, 496],
          ],
        ],
        ['#ffd877', '#f58a3a', '#d4522c'],
      ],
      [
        fore,
        [
          [
            [90, 200],
            [260, 70],
            [468, 30],
          ],
          [
            [110, 230],
            [280, 130],
            [486, 96],
          ],
          [
            [120, 262],
            [290, 190],
            [452, 168],
          ],
          [
            [110, 290],
            [250, 260],
            [400, 246],
          ],
        ],
        ['#ffc85f', '#f47f31', '#cf4a2a'],
      ],
    ] as [Outline, Pt[][], string[]][]) {
      g.save();
      trace(g, o);
      g.clip();
      const fill = g.createRadialGradient(10, 302, 20, 10, 302, 520);
      fill.addColorStop(0, tone[0]);
      fill.addColorStop(0.5, tone[1]);
      fill.addColorStop(1, tone[2]);
      g.fillStyle = fill;
      g.fillRect(0, 0, 512, 512);
      // Soft stripes of powder.
      g.globalAlpha = 0.16;
      for (let i = 0; i < 40; i++) {
        g.strokeStyle = i % 2 ? '#fff0c0' : '#a8371f';
        g.lineWidth = 3;
        const a = -1.25 + i * 0.045;
        g.beginPath();
        g.moveTo(10, 302);
        g.lineTo(10 + Math.cos(a) * 540, 302 + Math.sin(a) * 540);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.strokeStyle = '#5a2a1e';
      g.lineCap = 'round';
      for (const v of veins) {
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(...o.from);
        g.bezierCurveTo(...v[0], ...v[1], ...v[2]);
        g.stroke();
      }
      // Dark scalloped border with two rows of cream dots following it.
      trace(g, o);
      g.strokeStyle = '#4a2219';
      g.lineWidth = 60;
      g.stroke();
      g.strokeStyle = '#fff3d6';
      g.lineCap = 'round';
      g.setLineDash([0.1, 27]);
      g.lineWidth = 12;
      g.stroke();
      g.restore();
    }
    // The border near the root would look heavy: tint it warm again.
    const root = g.createRadialGradient(10, 302, 10, 10, 302, 170);
    root.addColorStop(0, 'rgba(255,206,110,1)');
    root.addColorStop(0.6, 'rgba(252,160,74,0.85)');
    root.addColorStop(1, 'rgba(244,127,49,0)');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = root;
    g.fillRect(0, 0, 512, 512);
    ring(g, 366, 118, 37);
    ring(g, 262, 396, 33);
  });
}

/** One side of the butterfly, lying flat (in the xz plane), root at the origin. */
export function butterflyWingGeometry(size: number): THREE.BufferGeometry {
  return wingCard(size, size, size * (1 - 302 / 512), 0.1).rotateX(-Math.PI / 2);
}
