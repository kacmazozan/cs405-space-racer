import * as THREE from 'three/webgpu';
import { ASTEROIDS, PLANET, SHIP } from './config.js';
import { loadTexture, seededRandom } from './textures.js';

const random = (min, max) => min + Math.random() * (max - min);

// All asteroids are ONE InstancedMesh: the GPU gets one rock shape and a list of
// matrices and colours (one per asteroid) and draws all of them in a single draw call.
export class AsteroidField {
  // Loading pictures takes time, and a constructor cannot wait: use await AsteroidField.load().
  static async load() {
    return new AsteroidField(await loadRockMaterial());
  }

  constructor(material) {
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

// Grey to brown, light or dark. The GPU multiplies it with the colour of the rock picture.
function randomRockColour() {
  return new THREE.Color().setHSL(random(0.05, 0.1), random(0.05, 0.35), random(0.55, 0.85));
}

// Rock pictures, repeated 1.5 times along each side of a cube face.
async function loadRockMaterial() {
  const [map, normalMap, roughnessMap] = await Promise.all([
    loadTexture('textures/rock_color.jpg', THREE.SRGBColorSpace),
    loadTexture('textures/rock_normal.jpg', THREE.NoColorSpace),
    loadTexture('textures/rock_roughness.jpg', THREE.NoColorSpace),
  ]);
  for (const texture of [map, normalMap, roughnessMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1.5, 1.5);
  }
  const material = new THREE.MeshStandardNodeMaterial({ map, normalMap, roughnessMap });
  material.normalScale.set(1.5, 1.5);               // make the small dents a bit stronger
  return material;
}

// A sphere of radius 1 with bumps and craters: each vertex moves in or out along its own direction.
// We start from a cube and blow it up to a sphere. Each of the 6 faces keeps its own texture
// coordinates (u, v from 0 to 1). A SphereGeometry would squeeze the picture together at its poles.
function makeRockGeometry() {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 22, 22, 22);
  const random = seededRandom(7);
  const craters = Array.from({ length: 9 }, () => ({
    center: new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(),
    radius: 0.2 + 0.3 * random(),
  }));

  const position = geometry.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).normalize();   // cube -> sphere
    const bumps = 0.5 * Math.sin(3.1 * p.x + 1.3) * Math.sin(2.7 * p.y + 0.4) * Math.sin(3.4 * p.z + 2.1)
                + 0.3 * Math.sin(5.3 * p.x + 4.0 * p.y) * Math.sin(4.7 * p.z + 1.7);
    let height = 0.88 + 0.3 * bumps;
    for (const crater of craters) height += craterHeight(p.distanceTo(crater.center) / crater.radius) * crater.radius;
    p.multiplyScalar(height);                       // stays about inside the sphere of radius 1
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();                  // the surface changed, so the lighting needs new normals
  smoothEdges(geometry);
  return geometry;
}

// d: distance from the middle of the crater, 1 = its edge. A bowl with a raised rim.
function craterHeight(d) {
  const bowl = d < 1 ? -0.35 * (1 - d * d) : 0;
  const rim = 0.1 * Math.exp(-(((d - 1) / 0.2) ** 2));
  return bowl + rim;
}

// Where two cube faces meet, each face has its own copy of the points.
// Give all copies of a point the same average normal, otherwise the edges show in the lighting.
function smoothEdges(geometry) {
  const { position, normal } = geometry.attributes;
  const copies = new Map();             // "x,y,z" -> the indices of the points at that place
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(4)).join();
    if (!copies.has(key)) copies.set(key, []);
    copies.get(key).push(i);
  }
  const sum = new THREE.Vector3(), n = new THREE.Vector3();
  for (const indices of copies.values()) {
    sum.set(0, 0, 0);
    for (const i of indices) sum.add(n.fromBufferAttribute(normal, i));
    sum.normalize();
    for (const i of indices) normal.setXYZ(i, sum.x, sum.y, sum.z);
  }
}
