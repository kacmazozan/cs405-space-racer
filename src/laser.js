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
  update(dt, shipPosition, asteroids) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (isDown('Space') && this.cooldown === 0) {
      this.fire(shipPosition);
      this.cooldown = LASER.interval;
    }

    const hits = [];
    for (const bolt of this.bolts) {
      const start = bolt.mesh.position.clone();
      bolt.mesh.position.z -= LASER.speed * dt;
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

  fire(shipPosition) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(shipPosition);
    mesh.position.z -= 3;               // starts at the nose of the ship
    this.group.add(mesh);
    this.bolts.push({ mesh, flown: 0, finished: false });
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
