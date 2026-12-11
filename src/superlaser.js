import * as THREE from 'three/webgpu';
import { PLANET, SUPERLASER } from './config.js';
import { glowing } from './effects.js';

// The Death Star prepares to fire: eight beams from the edge of the dish meet in front of it, in a ball
// of energy that grows, and sparks fly into it. Only an effect: it never really fires.
// "charge" goes from 0 to 1 and comes from the distance: the closer the player, the fuller the weapon.
export class Superlaser {
  constructor() {
    // A child of the planet, so it turns together with it. Its +z axis points out of the dish.
    this.group = new THREE.Group();
    this.group.quaternion.setFromUnitVectors(forward, new THREE.Vector3(...PLANET.dish.direction).normalize());

    const focus = new THREE.Vector3(0, 0, SUPERLASER.focus * PLANET.radius);
    const beamMaterial = new THREE.MeshBasicNodeMaterial({
      color: glowing(0x2bff4a, 2.5), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const coreMaterial = new THREE.MeshBasicNodeMaterial({ color: glowing(0x7dff95, 3) });

    this.beams = [];
    for (let i = 0; i < SUPERLASER.beams; i++) {
      const around = (i / SUPERLASER.beams) * 2 * Math.PI;
      const out = 0.85 * PLANET.dish.angle;                    // angle from the middle of the dish to the start of the beam
      const start = new THREE.Vector3(Math.sin(out) * Math.cos(around), Math.sin(out) * Math.sin(around), Math.cos(out))
        .multiplyScalar(PLANET.radius);
      const path = focus.clone().sub(start);
      const mesh = new THREE.Mesh(beamGeometry, beamMaterial);
      mesh.position.copy(start);
      mesh.quaternion.setFromUnitVectors(forward, path.clone().normalize());
      this.group.add(mesh);
      this.beams.push({ mesh, length: path.length() });
    }

    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), coreMaterial);
    this.core.position.copy(focus);
    this.group.add(this.core);

    this.sparks = [];
    for (let i = 0; i < SUPERLASER.sparks; i++) {
      const mesh = new THREE.Mesh(sparkGeometry, coreMaterial);
      const from = new THREE.Vector3().randomDirection();
      from.z = Math.abs(from.z);                               // from outside, not through the planet
      this.group.add(mesh);
      this.sparks.push({ mesh, from, offset: Math.random() });
    }
    this.reset();
  }

  reset() {
    this.time = 0;
    this.update(0, 0);
  }

  update(dt, charge) {
    this.time += dt;
    const flicker = 1 + 0.15 * Math.sin(25 * this.time) + 0.1 * Math.sin(61 * this.time);

    // The beams switch on one after the other; the last one reaches the middle at beamsReady.
    const on = (charge / SUPERLASER.beamsReady) * this.beams.length;
    this.beams.forEach(({ mesh, length }, i) => {
      const grown = THREE.MathUtils.clamp(on - i, 0, 1);
      const width = SUPERLASER.beamWidth * (0.5 + 0.5 * charge) * flicker;
      mesh.visible = grown > 0;
      mesh.scale.set(width, width, Math.max(0.001, grown * length));
    });

    this.core.scale.setScalar(THREE.MathUtils.lerp(SUPERLASER.coreMin, SUPERLASER.coreMax, charge) * (0.9 + 0.1 * flicker));

    for (const { mesh, from, offset } of this.sparks) {
      const way = (this.time / SUPERLASER.sparkSeconds + offset) % 1;       // 0 = far away, 1 = in the ball
      mesh.position.copy(this.core.position).addScaledVector(from, SUPERLASER.sparkDistance * (1 - way) ** 2);
      mesh.scale.setScalar(SUPERLASER.sparkSize * (0.3 + charge) * Math.sin(Math.PI * way));
    }
  }
}

const forward = new THREE.Vector3(0, 0, 1);
// A tube of length 1 that starts at the origin and goes to +z: scale.z is then its length.
const beamGeometry = new THREE.CylinderGeometry(1, 1, 1, 12).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const sparkGeometry = new THREE.IcosahedronGeometry(1, 1);
