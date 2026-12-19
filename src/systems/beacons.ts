/**
 * Golden markers over things she has been asked to find: a glow with a bobbing arrow, above
 * the grass, so something lying in a meadow can still be spotted. Normal blending, not
 * additive: added light washes out to white against the pale haze. A faint copy of the arrow
 * shows through whatever is in front of it. They fade in when she comes near (finding the
 * right place is still hers to do) and thin out at arm's length.
 */
import * as THREE from 'three';

const MAX = 4;
const HEIGHT = 4.2;
const WIDTH = 2;
/** Height of the arrow over the thing: above the grass, or under a low roof. */
const ARROW = 3;
const ARROW_LOW = 1.7;
/** How much of the arrow shows through grass in front of it. */
const GHOST = 0.35;
/** Fully visible closer than NEAR, invisible beyond FAR. */
const NEAR = 18;
const FAR = 30;

/** How strong a glow is at distance `d` from her (0..1). */
export function beaconStrength(d: number): number {
  const far = 1 - THREE.MathUtils.smoothstep(d, NEAR, FAR);
  const close = THREE.MathUtils.smoothstep(d, 0.8, 3);
  return far * (0.3 + 0.7 * close);
}

export class Beacons {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[];
  private readonly strength: THREE.InstancedBufferAttribute;
  private readonly arrow: THREE.InstancedBufferAttribute;
  private readonly time = { value: 0 };
  private readonly m = new THREE.Matrix4();

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.strength = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    geo.setAttribute('aStrength', this.strength);
    this.arrow = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    geo.setAttribute('aArrow', this.arrow);
    this.meshes = [this.build(geo, false), this.build(geo, true)];
    // Both draw the same places.
    this.meshes[1].instanceMatrix = this.meshes[0].instanceMatrix;
    this.group.add(...this.meshes);
    this.group.visible = false;
  }

  private build(geo: THREE.BufferGeometry, ghost: boolean): THREE.InstancedMesh {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.time },
      vertexShader: /* glsl */ `
        attribute float aStrength;
        attribute float aArrow;
        varying vec2 vUv;
        varying float vS;
        varying float vArrow;
        void main() {
          vUv = uv;
          vArrow = aArrow;
          vS = aStrength;
          // Upright card that turns to the camera.
          vec3 base = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec2 d = normalize(cameraPosition.xz - base.xz + vec2(1e-4));
          vec3 right = vec3(d.y, 0.0, -d.x);
          vec3 p = base + right * position.x * ${WIDTH.toFixed(1)} + vec3(0.0, position.y * ${HEIGHT.toFixed(1)}, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying float vS;
        varying float vArrow;
        void main() {
          // In world units: x across, y up from the ground.
          vec2 p = vec2((vUv.x - 0.5) * ${WIDTH.toFixed(1)}, vUv.y * ${HEIGHT.toFixed(1)});
          // A soft column of light…
          float column = exp(-pow(p.x / 0.28, 2.0)) * smoothstep(0.0, 0.3, p.y) * smoothstep(vArrow, 0.6, p.y);
          // …under a bobbing arrow that points down at the thing.
          vec2 a = p - vec2(0.0, vArrow + 0.18 * sin(uTime * 3.2));
          float head = max(abs(a.x) * 0.80 - (a.y + 0.62) * 0.60, a.y + 0.02);
          float stem = max(abs(a.x) - 0.2, abs(a.y - 0.28) - 0.34);
          float d = min(head, stem);
          float fill = smoothstep(0.02, -0.02, d);
          float rim = smoothstep(0.13, 0.09, d);
          vec3 col = mix(vec3(1.0, 0.62, 0.04), vec3(0.42, 0.17, 0.02), rim);
          col = mix(col, vec3(1.9, 1.05, 0.06), fill);
          float alpha = ${ghost ? `rim * ${GHOST}` : 'max(column * 0.5, rim)'} * vS;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(col, alpha);
        }`,
      transparent: true,
      depthWrite: false,
      depthFunc: ghost ? THREE.GreaterDepth : THREE.LessEqualDepth,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.name = ghost ? 'beacons-ghost' : 'beacons';
    return mesh;
  }

  /**
   * `at`: the ground positions of everything she's looking for right now.
   * `low`: whether a place has a low roof.
   */
  update(
    time: number,
    feet: THREE.Vector3,
    at: readonly THREE.Vector3[],
    low: (p: THREE.Vector3) => boolean,
  ): void {
    this.time.value = time;
    let n = 0;
    for (const p of at) {
      const s = beaconStrength(Math.hypot(p.x - feet.x, p.z - feet.z));
      if (s < 0.01 || n >= MAX) continue;
      this.meshes[0].setMatrixAt(n, this.m.makeTranslation(p.x, p.y, p.z));
      this.strength.setX(n, s);
      this.arrow.setX(n, low(p) ? ARROW_LOW : ARROW);
      n++;
    }
    for (const mesh of this.meshes) mesh.count = n;
    this.group.visible = n > 0;
    if (n) {
      this.meshes[0].instanceMatrix.needsUpdate = true;
      this.arrow.needsUpdate = true;
      this.strength.needsUpdate = true;
    }
  }
}
