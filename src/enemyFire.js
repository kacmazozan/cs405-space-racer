import * as THREE from 'three/webgpu';
import { LASER, SHIP, TIE } from './config.js';
import { segmentHitsSphere } from './collision.js';
import { glowing } from './effects.js';

const geometry = new THREE.BoxGeometry(0.3, 0.3, LASER.length);
const material = new THREE.MeshBasicNodeMaterial({ color: glowing(0x2bff4a, 4) });

// The green bolts of the TIE fighters. They fly straight, so the player can dodge them.
export class EnemyFire {
  constructor() {
    this.group = new THREE.Group();
    this.bolts = [];
  }

  reset() {
    this.group.clear();
    this.bolts = [];
  }

  // Aim at the place where the ship will be if it keeps flying straight ahead, with a small random error.
  // The sideways movement of the ship is not used: who keeps moving is not hit.
  shoot(from, ship) {
    const aim = ship.root.position.clone();
    const seconds = (aim.z - from.z) / (TIE.boltSpeed + ship.speed);    // until bolt and ship meet
    aim.z -= ship.speed * seconds;
    aim.x += (Math.random() * 2 - 1) * TIE.aimError;
    aim.y += (Math.random() * 2 - 1) * TIE.aimError;

    const direction = aim.sub(from).normalize();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
    this.group.add(mesh);
    this.bolts.push({ mesh, direction, before: from.clone() });
  }

  update(dt, ship) {
    for (const bolt of this.bolts) {
      bolt.before.copy(bolt.mesh.position);
      bolt.mesh.position.addScaledVector(bolt.direction, TIE.boltSpeed * dt);
    }
    for (const bolt of this.bolts.filter((b) => b.mesh.position.z > ship.root.position.z + 30)) this.remove(bolt);
  }

  // The bolt that hit the ship in this frame, if there is one. The same segment test as for our laser.
  findHit(ship) {
    return this.bolts.find((bolt) => segmentHitsSphere(bolt.before, bolt.mesh.position, ship.root.position, SHIP.radius));
  }

  remove(bolt) {
    this.group.remove(bolt.mesh);
    this.bolts = this.bolts.filter((other) => other !== bolt);
  }
}
