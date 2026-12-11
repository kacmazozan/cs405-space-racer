import * as THREE from 'three/webgpu';
import { LASER } from './config.js';
import { isDown } from './input.js';
import { segmentHitsSphere } from './collision.js';
import { glowing } from './effects.js';
import * as sound from './sound.js';

const geometry = new THREE.BoxGeometry(0.25, 0.25, LASER.length);
const material = new THREE.MeshBasicNodeMaterial({ color: glowing(0xff2b2b, 5) });   // not lit: it glows by itself

export class Laser {
  constructor() {
    this.group = new THREE.Group();     // holds the bolts that are flying now
    this.bolts = [];
    this.cooldown = 0;                  // seconds until the next shot is allowed
    this.nextCannon = 0;                // the four cannons fire in turn
  }

  reset() {
    this.group.clear();
    this.bolts = [];
    this.cooldown = 0;
  }

  // The player's laser: fires while the key is down.
  // Returns the targets (asteroids, TIE fighters) that were hit in this frame.
  update(dt, ship, targets) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if ((isDown('Space') || isDown('MouseLeft')) && this.cooldown === 0) {
      this.fire(ship, this.aimPoint(ship));
      this.cooldown = LASER.interval;
      sound.laser();
    }
    return this.move(dt, targets);
  }

  // Moves the bolts and returns the targets they hit in this frame.
  move(dt, targets) {
    const hits = [];
    for (const bolt of this.bolts) {
      const start = bolt.mesh.position.clone();
      bolt.mesh.position.addScaledVector(bolt.direction, LASER.speed * dt);
      bolt.flown += LASER.speed * dt;

      const target = this.findTarget(start, bolt.mesh.position, targets, hits);
      if (target) hits.push(target);
      if (target || bolt.flown > LASER.range) {
        bolt.finished = true;
        this.group.remove(bolt.mesh);
      }
    }
    this.bolts = this.bolts.filter((bolt) => !bolt.finished);
    return hits;
  }

  // A point straight ahead of the nose.
  aimPoint(ship) {
    return ship.root.position.clone().addScaledVector(ship.noseDirection(), LASER.aimDistance);
  }

  // A bolt starts at the tip of a wing and flies towards the aim point.
  // Its direction is fixed at the moment of firing.
  fire(ship, aimPoint) {
    const start = ship.muzzles[this.nextCannon].getWorldPosition(new THREE.Vector3());
    const direction = aimPoint.clone().sub(start).normalize();
    this.nextCannon = (this.nextCannon + 1) % ship.muzzles.length;

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(start);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), direction);   // turn the box along its path
    this.group.add(mesh);
    this.bolts.push({ mesh, direction, flown: 0, finished: false });
  }

  // The target on the path from start to end; if there are several, the one nearest to start.
  findTarget(start, end, targets, alreadyHit) {
    let nearest = null;
    for (const target of targets) {
      if (!target.alive || alreadyHit.includes(target)) continue;
      if (!segmentHitsSphere(start, end, target.position, target.radius + LASER.radius)) continue;
      if (!nearest || start.distanceTo(target.position) < start.distanceTo(nearest.position)) nearest = target;
    }
    return nearest;
  }
}
