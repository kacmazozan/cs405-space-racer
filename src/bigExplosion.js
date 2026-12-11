import * as THREE from 'three/webgpu';
import { normalView, positionViewDirection, uniform } from 'three/tsl';
import { BIG_EXPLOSION } from './config.js';
import { glowing } from './effects.js';

const { chunks: CHUNKS, embers: EMBERS } = BIG_EXPLOSION;
const random = THREE.MathUtils.randFloat;

// A whole planet blows up: a white flash, a ring of light, big dark pieces and small glowing embers.
// Used in both cutscenes. The pieces are two InstancedMeshes, like the asteroids.
export class BigExplosion {
  constructor() {
    this.group = new THREE.Group();

    this.flash = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), addedLight(0xffc890, 5));
    // normal . direction to the camera: 1 in the middle of the ball, 0 at its edge. So it is a soft ball
    // of light and not a flat disc.
    this.flashOpacity = uniform(1);
    this.flash.material.opacityNode = normalView.dot(positionViewDirection).clamp(0, 1).pow(2.5).mul(this.flashOpacity);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 128), addedLight(0xffb060, 2.5));
    this.ring.material.side = THREE.DoubleSide;
    this.ring.rotation.set(-1.25, 0.25, 0);          // nearly flat, so we see it as an ellipse

    const rock = new THREE.MeshStandardNodeMaterial({ color: 0x77736c, roughness: 0.9 });
    const fire = new THREE.MeshBasicNodeMaterial({ color: glowing(0xff8a30, 5) });
    this.chunks = this.makePieces(CHUNKS, new THREE.DodecahedronGeometry(1), rock);
    this.embers = this.makePieces(EMBERS, new THREE.IcosahedronGeometry(1, 0), fire);
    this.group.add(this.flash, this.ring);
    this.reset();
  }

  makePieces(count, geometry, material) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return { mesh, list: [] };
  }

  reset() {
    this.age = 0;
    this.group.visible = false;
  }

  get started() { return this.group.visible; }

  // radius: of the planet that explodes. All sizes and speeds are parts of it.
  start(position, radius) {
    this.age = 0;
    this.radius = radius;
    this.group.position.copy(position);
    this.group.visible = true;
    this.chunks.list = Array.from({ length: CHUNKS }, () => makePiece(radius, random(0.02, 0.1), random(0.1, 0.8), Infinity));
    this.embers.list = Array.from({ length: EMBERS }, () => makePiece(radius, random(0.006, 0.02), random(0.4, 1.6), random(2, 7)));
    this.update(0);
  }

  update(dt) {
    if (!this.started) return;
    this.age += dt;

    // The flash hides the planet within a moment, then it keeps growing and fades.
    const grow = Math.min(1, this.age / BIG_EXPLOSION.flashGrow);
    const fade = Math.max(0, 1 - (this.age - BIG_EXPLOSION.flashGrow) / BIG_EXPLOSION.flashFade);
    this.flash.scale.setScalar(this.radius * (0.2 + 1.3 * grow + 0.6 * (1 - Math.min(1, fade))));
    this.flashOpacity.value = Math.min(1, fade) ** 2;

    const ringTime = this.age - 0.2;
    this.ring.visible = ringTime > 0;
    this.ring.scale.setScalar(this.radius * (1 + BIG_EXPLOSION.ringSpeed * Math.max(0, ringTime)));
    this.ring.material.opacity = Math.max(0, 1 - ringTime / BIG_EXPLOSION.ringSeconds);

    this.write(this.chunks, dt);
    this.write(this.embers, dt);
  }

  write({ mesh, list }, dt) {
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    list.forEach((piece, i) => {
      piece.position.addScaledVector(piece.velocity, dt);
      rotation.setFromAxisAngle(piece.axis, piece.spin * this.age);
      scale.copy(piece.shape).multiplyScalar(Math.max(0, 1 - this.age / piece.lifetime));   // embers burn down, chunks stay
      mesh.setMatrixAt(i, matrix.compose(piece.position, rotation, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}

// A piece starts at a random place inside the planet and flies straight away from its centre.
function makePiece(radius, size, speed, lifetime) {
  const direction = new THREE.Vector3().randomDirection();
  return {
    position: direction.clone().multiplyScalar(radius * 0.95 * Math.cbrt(Math.random())),   // cbrt: evenly in the volume
    velocity: direction.multiplyScalar(radius * speed),
    shape: new THREE.Vector3(random(0.6, 1.4), random(0.6, 1.4), random(0.6, 1.4)).multiplyScalar(radius * size),
    axis: new THREE.Vector3().randomDirection(),
    spin: random(-2, 2),
    lifetime,
  };
}

// Light that is added to what is behind it and can fade out.
function addedLight(color, strength) {
  return new THREE.MeshBasicNodeMaterial({
    color: glowing(color, strength), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
}
