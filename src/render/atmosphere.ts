/**
 * Air: golden dust motes drifting around the camera and soft light shafts along the sun
 * direction. Both are additive and cheap (one draw call each).
 */
import * as THREE from 'three';
import { SUN_DIRECTION } from './lighting';
import { mulberry32 } from './noise';
import { palette } from './palette';

export const atmosphereUniforms = {
  uTime: { value: 0 },
  uCenter: { value: new THREE.Vector3() },
};

export function createMotes(count = 700, box = 50): THREE.Points {
  const rand = mulberry32(77);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) seeds.set([rand(), rand(), rand(), rand()], i * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: atmosphereUniforms.uTime,
      uCenter: atmosphereUniforms.uCenter,
      uBox: { value: box },
      uColor: { value: new THREE.Color(palette.starGlow).multiplyScalar(2.2) },
      uScale: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform vec3 uCenter;
      uniform float uBox;
      uniform float uScale;
      varying float vAlpha;
      void main() {
        vec3 local = aSeed.xyz * vec3(uBox, 14.0, uBox);
        local += vec3(sin(uTime * 0.13 + aSeed.w * 20.0) * 2.0, uTime * (0.08 + aSeed.w * 0.12), cos(uTime * 0.11 + aSeed.x * 20.0) * 2.0);
        vec3 corner = uCenter - vec3(uBox * 0.5, 0.5, uBox * 0.5);
        vec3 p = corner + mod(local - corner, vec3(uBox, 14.0, uBox));
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.5 + 0.5 * sin(uTime * (1.0 + aSeed.y * 2.0) + aSeed.z * 30.0);
        float edge = smoothstep(uBox * 0.5, uBox * 0.3, length(p.xz - uCenter.xz));
        vAlpha = tw * edge;
        gl_PointSize = (0.06 + aSeed.w * 0.08) * uScale * 900.0 / -mv.z;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(uColor * a * vAlpha, a * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.name = 'motes';
  return points;
}

function shaftTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  const img = g.createImageData(64, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 64; x++) {
      const u = x / 63;
      const v = y / 255;
      const across = Math.exp(-(((u - 0.5) / 0.22) ** 2));
      const along = Math.sin(Math.PI * v) ** 1.5 * (1 - v * 0.5);
      const a = across * along;
      const o = (y * 64 + x) * 4;
      img.data.set([255, 255, 255, Math.round(a * 255)], o);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  return t;
}

export interface Shafts {
  group: THREE.Group;
  update(camera: THREE.Camera): void;
}

/** Light shafts placed at given ground points, slanting along the sun direction. */
export function createShafts(spots: [number, number, number, number][]): Shafts {
  const group = new THREE.Group();
  group.name = 'shafts';
  const tex = shaftTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color(palette.sunWarm).multiplyScalar(0.5),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    side: THREE.DoubleSide,
    // Flat cards: no need to draw back and front separately.
    forceSinglePass: true,
  });
  const meshes: THREE.Mesh[] = [];
  for (const [x, y, z, w] of spots) {
    const len = 60;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), mat);
    // Centre the shaft so its lower end lands near the given point.
    m.position.set(x, y, z).addScaledVector(SUN_DIRECTION, len * 0.42);
    meshes.push(m);
    group.add(m);
  }
  const axis = SUN_DIRECTION.clone();
  const toCam = new THREE.Vector3();
  const xAxis = new THREE.Vector3();
  const zAxis = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  return {
    group,
    update(camera) {
      for (const m of meshes) {
        // Cylindrical billboard around the sun axis.
        toCam.subVectors(camera.position, m.position);
        xAxis.crossVectors(axis, toCam).normalize();
        zAxis.crossVectors(xAxis, axis).normalize();
        basis.makeBasis(xAxis, axis, zAxis);
        m.quaternion.setFromRotationMatrix(basis);
      }
    },
  };
}
