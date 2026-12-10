import * as THREE from 'three/webgpu';
import { ASTEROIDS, PLANET, SHIP } from './config.js';

const random = (min, max) => min + Math.random() * (max - min);

// All asteroids are ONE InstancedMesh: the GPU gets one rock shape and a list of
// matrices and colours (one per asteroid) and draws all of them in a single draw call.
export class AsteroidField {
  constructor() {
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
    this.mesh = new THREE.InstancedMesh(makeRockGeometry(), material, ASTEROIDS.count);
    this.mesh.frustumCulled = false;    // the instances are spread over the whole route: always draw

    this.reset();
  }

  // A new random field.
  reset() {
    this.list = [];                     // the game data of each asteroid, index = instance number
    for (let i = 0; i < ASTEROIDS.count; i++) {
      this.list.push(makeAsteroid(i));
      this.mesh.setColorAt(i, randomRockColour());
    }
    this.mesh.instanceColor.needsUpdate = true;
    this.writeMatrices();
  }

  update(dt) {
    for (const a of this.list) {
      a.angle += a.spin * dt;                       // tumble
      a.position.addScaledVector(a.velocity, dt);   // drift: position += velocity * dt
      // at the edge of the corridor: turn back
      if (Math.abs(a.position.x) > SHIP.limitX) a.velocity.x = -Math.sign(a.position.x) * Math.abs(a.velocity.x);
      if (Math.abs(a.position.y) > SHIP.limitY) a.velocity.y = -Math.sign(a.position.y) * Math.abs(a.velocity.y);
    }
    this.writeMatrices();
  }

  destroy(asteroid) {
    asteroid.alive = false;
    this.writeMatrices();                           // now, not next frame: after the last hit there is none
  }

  // Turn each asteroid's position, rotation and scale into the matrix of its instance.
  writeMatrices() {
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    this.list.forEach((a, i) => {
      rotation.setFromAxisAngle(a.axis, a.angle);
      if (a.alive) matrix.compose(a.position, rotation, a.scale);
      else matrix.makeScale(0, 0, 0);               // destroyed: shrunk to nothing
      this.mesh.setMatrixAt(i, matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;    // send the new matrices to the GPU
  }
}

function makeAsteroid(i) {
  // Spread them evenly along the route, then move each one a little at random.
  const routeLength = PLANET.distance - PLANET.winFactor * PLANET.radius;
  const spacing = (routeLength - ASTEROIDS.startGap) / ASTEROIDS.count;
  const z = -(ASTEROIDS.startGap + (i + Math.random()) * spacing);

  const radius = random(ASTEROIDS.minRadius, ASTEROIDS.maxRadius);
  const velocity = new THREE.Vector3();
  if (Math.random() < ASTEROIDS.driftingPart) {
    velocity.set(random(-1, 1), random(-1, 1), 0).multiplyScalar(ASTEROIDS.maxDrift);
  }

  return {
    alive: true,
    position: new THREE.Vector3(random(-SHIP.limitX, SHIP.limitX), random(-SHIP.limitY, SHIP.limitY), z),
    velocity,
    radius,                                         // the bounding sphere, for the collision tests
    // a different stretch along x, y and z makes every rock a different shape
    scale: new THREE.Vector3(random(0.7, 1), random(0.7, 1), random(0.7, 1)).multiplyScalar(radius),
    axis: new THREE.Vector3().randomDirection(),    // tumbles around this axis ...
    angle: random(0, 2 * Math.PI),                  // ... currently turned by this angle ...
    spin: random(0.2, 1) * ASTEROIDS.maxSpin,       // ... at this speed
  };
}

// Grey to brown, light or dark.
function randomRockColour() {
  return new THREE.Color().setHSL(random(0.05, 0.1), random(0.05, 0.3), random(0.35, 0.65));
}

// A sphere of radius 1 with bumps: each vertex moves in or out along its own direction.
function makeRockGeometry() {
  const columns = 40, rows = 24;
  const geometry = new THREE.SphereGeometry(1, columns, rows);
  const position = geometry.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const bumps = 0.5 * Math.sin(3.1 * p.x + 1.3) * Math.sin(2.7 * p.y + 0.4) * Math.sin(3.4 * p.z + 2.1)
                + 0.3 * Math.sin(5.3 * p.x + 4.0 * p.y) * Math.sin(4.7 * p.z + 1.7)
                + 0.2 * Math.sin(9.1 * p.y + 6.0 * p.z) * Math.sin(8.3 * p.x + 0.6);
    p.multiplyScalar(0.85 + 0.3 * bumps);           // stays about inside the sphere of radius 1
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();                  // the surface changed, so the lighting needs new normals

  // The first and last column of a sphere are the same points stored twice (u = 0 and u = 1).
  // Give both the same average normal, otherwise a line shows in the lighting.
  const normal = geometry.attributes.normal;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let row = 0; row <= rows; row++) {
    const first = row * (columns + 1), last = first + columns;
    a.fromBufferAttribute(normal, first).add(b.fromBufferAttribute(normal, last)).normalize();
    normal.setXYZ(first, a.x, a.y, a.z);
    normal.setXYZ(last, a.x, a.y, a.z);
  }
  return geometry;
}
