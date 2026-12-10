import * as THREE from 'three/webgpu';
import { EXPLOSION } from './config.js';
import { glowing } from './effects.js';

const flashGeometry = new THREE.SphereGeometry(1, 24, 16);
const rockGeometry = new THREE.DodecahedronGeometry(1);
const rockMaterial = new THREE.MeshStandardNodeMaterial({ color: 0x8d7c6a, roughness: 0.95 });

// An explosion = a flash that grows and fades + fragments that fly apart and shrink.
export class Explosions {
  constructor() {
    this.group = new THREE.Group();
    this.list = [];
  }

  reset() {
    for (const explosion of this.list) this.remove(explosion);
    this.list = [];
  }

  add(position, size) {
    const root = new THREE.Group();
    root.position.copy(position);

    const flash = new THREE.Mesh(flashGeometry, new THREE.MeshBasicNodeMaterial({
      color: glowing(0xff9a40, 6),
      transparent: true,
      blending: THREE.AdditiveBlending,   // adds light to what is behind it, like a real flash
      depthWrite: false,
    }));
    root.add(flash);

    const fragments = [];
    for (let i = 0; i < EXPLOSION.fragments; i++) {
      const mesh = new THREE.Mesh(rockGeometry, rockMaterial);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, 0);
      root.add(mesh);
      const direction = new THREE.Vector3().randomDirection();
      fragments.push({
        mesh,
        size: size * (0.1 + 0.15 * Math.random()),
        velocity: direction.multiplyScalar(size * (1.5 + 2 * Math.random())),
      });
    }

    this.group.add(root);
    this.list.push({ root, flash, fragments, size, age: 0 });
  }

  update(dt) {
    for (const explosion of this.list) {
      explosion.age += dt;
      const t = Math.min(1, explosion.age / EXPLOSION.duration);   // 0 = start, 1 = over

      const f = Math.min(1, t * 3);                                // the flash takes the first third
      explosion.flash.scale.setScalar(explosion.size * (0.4 + f));
      explosion.flash.material.opacity = 1 - f;

      for (const fragment of explosion.fragments) {
        fragment.mesh.position.addScaledVector(fragment.velocity, dt);
        fragment.mesh.rotation.x += 4 * dt;
        fragment.mesh.scale.setScalar(Math.max(0.001, fragment.size * (1 - t)));
      }
      if (t === 1) this.remove(explosion);
    }
    this.list = this.list.filter((explosion) => explosion.age < EXPLOSION.duration);
  }

  remove(explosion) {
    this.group.remove(explosion.root);
    explosion.flash.material.dispose();   // each flash has its own material: free it on the GPU
  }
}
