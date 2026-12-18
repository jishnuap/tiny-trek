/**
 * Graybox Yamika: a chibi stand-in built from primitives in the concept_06 colours
 * (acorn hat, black bob, mustard vest, khaki shorts, red boots, stick-lantern).
 * Shown while the rigged model (avatar.ts) loads. Faces +z at rotation 0. Origin at the feet.
 */
import * as THREE from 'three';
import { palette } from '../render/palette';

export class GrayboxAvatar {
  readonly root = new THREE.Group();
  /** Squash/stretch pivot at the feet. */
  private readonly body = new THREE.Group();
  readonly lanternLight: THREE.PointLight;
  private readonly lanternGlass: THREE.MeshStandardMaterial;
  private squash = 0;
  private squashVel = 0;
  private walkPhase = 0;
  private readonly legs: THREE.Mesh[] = [];

  constructor() {
    const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
    const add = (
      geo: THREE.BufferGeometry,
      m: THREE.Material,
      x: number,
      y: number,
      z: number,
      parent: THREE.Object3D = this.body,
    ) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Legs + boots
    for (const s of [-1, 1]) {
      const leg = add(
        new THREE.CylinderGeometry(0.06, 0.06, 0.2, 8),
        mat(palette.heroSkin),
        s * 0.08,
        0.2,
        0,
      );
      add(
        new THREE.CylinderGeometry(0.075, 0.08, 0.14, 10),
        mat(palette.heroBoots),
        0,
        -0.1,
        0.01,
        leg,
      );
      this.legs.push(leg);
    }
    // Shorts, shirt, vest
    add(new THREE.CylinderGeometry(0.15, 0.16, 0.12, 12), mat(palette.heroShorts), 0, 0.33, 0);
    add(new THREE.CylinderGeometry(0.13, 0.15, 0.2, 12), mat('#e9e4d8'), 0, 0.47, 0);
    const vest = add(
      new THREE.CylinderGeometry(0.14, 0.16, 0.19, 12, 1, true),
      mat(palette.heroVest, { side: THREE.DoubleSide }),
      0,
      0.47,
      -0.005,
    );
    vest.scale.set(1.03, 1, 1.03);
    // Backpack
    add(new THREE.BoxGeometry(0.18, 0.18, 0.08), mat('#8a6a48'), 0, 0.48, -0.17);
    // Head, hair, acorn hat
    add(new THREE.SphereGeometry(0.2, 20, 16), mat(palette.heroSkin), 0, 0.74, 0.01);
    const hair = add(
      new THREE.SphereGeometry(0.215, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
      mat(palette.heroHair),
      0,
      0.75,
      -0.015,
    );
    hair.scale.set(1, 1.02, 1.02);
    add(
      new THREE.CylinderGeometry(0.215, 0.2, 0.14, 20),
      mat(palette.heroHair),
      0,
      0.66,
      -0.03,
    ).scale.set(1, 1, 0.9);
    add(
      new THREE.SphereGeometry(0.235, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      mat(palette.heroHat),
      0,
      0.84,
      0,
    ).scale.y = 0.75;
    add(new THREE.CylinderGeometry(0.015, 0.02, 0.07, 6), mat(palette.heroHat), 0, 1.0, 0);
    // Eyes (so facing is readable)
    for (const s of [-1, 1])
      add(new THREE.SphereGeometry(0.025, 8, 8), mat('#1d1612'), s * 0.07, 0.75, 0.19);

    // Stick-lantern held to the right, with a glowing jar.
    const stick = add(
      new THREE.CylinderGeometry(0.015, 0.02, 0.5, 6),
      mat(palette.bark),
      0.22,
      0.5,
      0.12,
    );
    stick.rotation.x = Math.PI / 2.6;
    this.lanternGlass = mat('#fff3cf', {
      emissive: new THREE.Color(palette.lanternGlow),
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.9,
    });
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.11, 10), this.lanternGlass, 0.22, 0.52, 0.36);
    this.lanternLight = new THREE.PointLight(palette.lanternGlow, 0, 9, 1.6);
    this.lanternLight.position.set(0.22, 0.55, 0.36);
    this.body.add(this.lanternLight);

    this.root.add(this.body);
  }

  setLantern(on: boolean): void {
    this.lanternLight.intensity = on ? 6 : 0;
    this.lanternGlass.emissiveIntensity = on ? 3 : 0.3;
  }

  /** Kicks the squash spring: positive stretches (jump), negative squashes (landing). */
  kick(amount: number): void {
    this.squashVel += amount;
  }

  update(dt: number, speed: number, grounded: boolean): void {
    // Damped spring back to rest.
    const k = 180;
    const damping = 16;
    this.squashVel += (-k * this.squash - damping * this.squashVel) * dt;
    this.squash += this.squashVel * dt;
    const s = THREE.MathUtils.clamp(this.squash, -0.35, 0.35);
    this.body.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5);

    // Simple leg swing and bob while walking.
    this.walkPhase += dt * (grounded ? speed * 3.2 : 0);
    const swing = grounded ? Math.min(1, speed / 4) * 0.6 : 0.25;
    this.legs[0].rotation.x = Math.sin(this.walkPhase) * swing;
    this.legs[1].rotation.x = -Math.sin(this.walkPhase) * swing;
    this.body.position.y = grounded
      ? Math.abs(Math.sin(this.walkPhase)) * Math.min(1, speed / 4) * 0.04
      : 0;
  }
}
