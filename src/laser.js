import * as THREE from 'three/webgpu';
import { LASER } from './config.js';
import { isDown } from './input.js';
import { segmentHitsSphere } from './collision.js';

const geometry = new THREE.BoxGeometry(0.25, 0.25, LASER.length);
const material = new THREE.MeshBasicNodeMaterial({ color: 0x5dff8a });   // not lit: it glows by itself

export class Laser {
  constructor() {
    this.group = new THREE.Group();     // holds the bolts that are flying now
    this.bolts = [];
    this.cooldown = 0;                  // seconds until the next shot is allowed
  }

  reset() {
    this.group.clear();
    this.bolts = [];
    this.cooldown = 0;
  }

  // Moves the bolts and returns the asteroids they hit in this frame.
  update(dt, ship, asteroids) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (isDown('Space') && this.cooldown === 0) {
      this.fire(ship);
      this.cooldown = LASER.interval;
    }

    const hits = [];
    for (const bolt of this.bolts) {
      const start = bolt.mesh.position.clone();
      bolt.mesh.position.addScaledVector(bolt.direction, LASER.speed * dt);
      bolt.flown += LASER.speed * dt;

      const target = this.findTarget(start, bolt.mesh.position, asteroids, hits);
      if (target) hits.push(target);
      if (target || bolt.flown > LASER.range) {
        bolt.finished = true;
        this.group.remove(bolt.mesh);
      }
    }
    this.bolts = this.bolts.filter((bolt) => !bolt.finished);
    return hits;
  }

  // The bolt takes the direction of the nose at the moment of firing, and keeps it.
  fire(ship) {
    const direction = ship.noseDirection();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.quaternion.copy(ship.hull.quaternion);                             // turned like the ship
    mesh.position.copy(ship.root.position).addScaledVector(direction, 3);   // starts at the nose
    this.group.add(mesh);
    this.bolts.push({ mesh, direction, flown: 0, finished: false });
  }

  // The asteroid on the path from start to end; if there are several, the one nearest to start.
  findTarget(start, end, asteroids, alreadyHit) {
    let nearest = null;
    for (const asteroid of asteroids) {
      if (!asteroid.alive || alreadyHit.includes(asteroid)) continue;
      if (!segmentHitsSphere(start, end, asteroid.position, asteroid.radius)) continue;
      if (!nearest || start.distanceTo(asteroid.position) < start.distanceTo(nearest.position)) nearest = asteroid;
    }
    return nearest;
  }
}
