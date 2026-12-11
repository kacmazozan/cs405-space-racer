import * as THREE from 'three/webgpu';
import { abs, asin, atan, dFdx, dFdy, float, fract, positionGeometry, select, texture, vec2 } from 'three/tsl';
import { PLANET } from './config.js';
import { drawDeathStar } from './planetTextures.js';
import { Superlaser } from './superlaser.js';
import { colorTexture } from './textures.js';

// ---- spherical mapping in TSL (T2), adapted from sphUV and wrapped in the Week 9 race game.
// This code runs on the GPU for every pixel of the planet.

// Direction from the centre of the sphere -> place in the equirectangular picture.
//   u = longitude: the angle around the y axis, 0 ... 1
//   v = latitude:  0 at the south pole, 0.5 at the equator, 1 at the north pole
// Week 9 uses + for u. With - the picture is not mirrored when you look at the sphere from outside.
const sphericalUV = (d) => vec2(
  float(0.5).sub(atan(d.z, d.x).div(2 * Math.PI)),
  asin(d.y.clamp(-1, 1)).div(Math.PI).add(0.5),
);

// The seam: where u jumps from 1 to 0, two neighbouring pixels have very different u. The GPU
// thinks the picture is extremely small there and takes the smallest mip level: a blurry line.
// So we give it the derivatives ourselves. uv2 is the same mapping with u shifted by half a turn,
// so its jump is on the other side of the sphere; per pixel we use the one that changes less.
function sampleWithoutSeam(map, uv) {
  const uv2 = vec2(fract(uv.x.add(0.5)), uv.y);
  const smaller = (derivative) =>
    select(abs(derivative(uv).x).lessThan(abs(derivative(uv2).x)), derivative(uv), derivative(uv2));
  return texture(map, uv).grad(smaller(dFdx), smaller(dFdy));
}

// The target "planet" of the game: a Death Star.
export class Planet {
  constructor() {
    const { color, lights } = drawDeathStar();
    const colorMap = wrapAround(colorTexture(color));
    const lightsMap = wrapAround(colorTexture(lights));

    // positionGeometry = the position in OBJECT space, as stored in the geometry. It does not change
    // when the planet turns, so the picture turns together with the planet.
    const uv = sphericalUV(positionGeometry.normalize());
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, metalness: 0.2 });
    material.colorNode = sampleWithoutSeam(colorMap, uv);
    material.emissiveNode = sampleWithoutSeam(lightsMap, uv).mul(1.5);   // windows: they shine on the night side

    this.mesh = new THREE.Mesh(makeGeometry(), material);
    this.mesh.position.set(0, 0, -PLANET.distance);
    this.position = this.mesh.position;
    this.superlaser = new Superlaser();
    this.mesh.add(this.superlaser.group);
    this.reset();
  }

  reset() {
    this.mesh.rotation.y = PLANET.startAngle;
    this.superlaser.reset();
  }

  update(dt, charge) {
    this.mesh.rotation.y += PLANET.spin * dt;
    this.superlaser.update(dt, charge);
  }
}

function wrapAround(map) {
  map.wrapS = THREE.RepeatWrapping;     // left and right edge of the picture belong together
  return map;
}

// A sphere with a real hollow for the big dish.
function makeGeometry() {
  const geometry = new THREE.SphereGeometry(1, 320, 160);
  const dish = new THREE.Vector3(...PLANET.dish.direction).normalize();
  const { position, normal } = geometry.attributes;
  const p = new THREE.Vector3();
  const inDish = [];
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const d = p.angleTo(dish) / PLANET.dish.angle;       // 0 = middle of the dish, 1 = its edge
    if (d < 1) {
      p.multiplyScalar(1 - PLANET.dish.depth * (1 - d * d));
      position.setXYZ(i, p.x, p.y, p.z);
    }
    if (d < 1.05) inDish.push(i);
  }
  // New normals only where the shape changed; everywhere else the sphere's own normals are exact.
  const old = normal.clone();
  geometry.computeVertexNormals();
  const changed = new Set(inDish);
  const { normal: fresh } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    if (!changed.has(i)) fresh.setXYZ(i, old.getX(i), old.getY(i), old.getZ(i));
  }
  return geometry.scale(PLANET.radius, PLANET.radius, PLANET.radius);
}
