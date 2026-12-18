/**
 * Pooled sparkle bursts (star pickups, items appearing). One Points object for all of
 * them: one draw call, no allocation per burst.
 */
import * as THREE from 'three';

const MAX = 400;

export class Sparkles {
  readonly points: THREE.Points;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly size: Float32Array;
  private readonly vel = new Float32Array(MAX * 3);
  private readonly life = new Float32Array(MAX);
  private readonly maxLife = new Float32Array(MAX);
  private next = 0;
  private readonly tmpColor = new THREE.Color();

  constructor() {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float size;
        attribute vec3 color;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * 220.0 / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          // Four-point twinkle: a soft dot plus a thin cross.
          float d = length(p);
          float cross = max(0.0, 1.0 - abs(p.x) * 8.0) * max(0.0, 1.0 - abs(p.y)) +
                        max(0.0, 1.0 - abs(p.y) * 8.0) * max(0.0, 1.0 - abs(p.x));
          float a = smoothstep(1.0, 0.0, d) * 0.6 + cross * 0.8;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vColor * a, 1.0);
        }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  burst(at: THREE.Vector3, count = 20, color = '#ffe28a', speed = 3): void {
    const c = this.tmpColor.set(color);
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX;
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const s = speed * (0.4 + Math.random() * 0.6);
      this.vel[i * 3] = r * Math.cos(a) * s;
      this.vel[i * 3 + 1] = Math.abs(u) * s + 1;
      this.vel[i * 3 + 2] = r * Math.sin(a) * s;
      this.pos.set([at.x, at.y, at.z], i * 3);
      this.col.set([c.r, c.g, c.b], i * 3);
      this.maxLife[i] = this.life[i] = 0.6 + Math.random() * 0.5;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) {
        this.size[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 4 * dt;
      const drag = Math.exp(-2.5 * dt);
      for (let k = 0; k < 3; k++) {
        this.vel[i * 3 + k] *= drag;
        this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
      }
      const t = Math.max(0, this.life[i] / this.maxLife[i]);
      this.size[i] = 0.35 * Math.sin(t * Math.PI) + 0.05;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.size.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }
}
