import * as THREE from 'three/webgpu';
import { DESTROYERS } from './config.js';
import { glowing } from './effects.js';
import { makeDestroyerMaterials } from './destroyerTextures.js';

const WEDGE_WIDTH = 56;       // one picture covers 56 x 56 units, then it repeats

// Star Destroyers beside the route. Decoration only: they are outside the corridor of the ship,
// so they have no collision test. The model is 100 units long, its bow points to -z.
export class Destroyers {
  constructor() {
    this.group = new THREE.Group();
    const model = makeModel();
    this.ships = DESTROYERS.ships.map((placement) => {
      const ship = model.clone();       // a copy of the scene graph; geometry and materials are shared
      ship.scale.setScalar(DESTROYERS.length / 100);
      ship.rotation.set(0, placement.turn, placement.roll);
      this.group.add(ship);
      return { ship, placement };
    });
    this.reset();
  }

  reset() {
    for (const { ship, placement } of this.ships) ship.position.set(...placement.position);
  }

  update(dt) {
    for (const { ship } of this.ships) ship.translateZ(-DESTROYERS.speed * dt);   // along its own axis
  }
}

function makeModel() {
  const { hull, wall } = makeDestroyerMaterials();
  const dark = new THREE.MeshStandardNodeMaterial({ color: 0x2c2f34, roughness: 0.8 });
  const glow = new THREE.MeshBasicNodeMaterial({ color: glowing(0x8cc4ff, 2) });

  const model = new THREE.Group();
  const add = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    model.add(mesh);
    return mesh;
  };

  // the hull: an upper and a lower wedge with a dark gap between them
  add(makeWedge(WEDGE_WIDTH, 100, 7), hull, 0, 0.5, 0);
  add(makeWedge(WEDGE_WIDTH, 100, 6), hull, 0, -0.5, 0).rotation.z = Math.PI;   // the same shape upside down
  add(makeWedge(54, 97, 1), dark, 0, -0.5, 1);

  // the superstructure: steps that get smaller, then the bridge with its two globes
  const steps = [   // width, height, length, width at the front (part of the width), y, z
    [25, 5, 46, 0.3, 5.5, 25], [17, 4, 33, 0.35, 9.5, 31], [10, 4, 18, 0.5, 13, 37.5],
    [4, 6, 5, 1, 17, 42], [16, 3, 4.5, 0.85, 21, 42],
  ];
  const sides = [wall, wall, hull, hull, wall, wall];   // a box has 6 sides: +x, -x, +y, -y, +z, -z
  for (const [w, h, l, front, y, z] of steps) add(makeStep(w, h, l, front), sides, 0, y, z);
  const globe = new THREE.SphereGeometry(1.6, 16, 12);
  for (const x of [-5, 5]) add(globe, hull, x, 23.8, 42);

  // three engines at the back
  const engine = new THREE.CylinderGeometry(2.6, 3, 5, 24).rotateX(Math.PI / 2);
  // The light sticks out 1.5 units. Closer to the engine, the depth buffer could not tell the two
  // surfaces apart from far away, and they would flicker (z-fighting).
  const light = new THREE.CylinderGeometry(2, 2.3, 2, 24).rotateX(Math.PI / 2);
  for (const x of [-12, 0, 12]) {
    add(engine, dark, x, 0, 51);
    add(light, glow, x, 0, 54);
  }
  return model;
}

// A box that is narrower at the front. A BoxGeometry puts the whole picture on each of its 6 sides,
// which squeezes it on small sides. So we scale u and v with the size of the side: the plates
// then have the same size everywhere (the picture covers WEDGE_WIDTH units, as on the hull).
function makeStep(width, height, length, front) {
  const geometry = new THREE.BoxGeometry(width, height, length);
  const { position, uv } = geometry.attributes;
  const sides = [[length, height], [length, height], [width, length], [width, length], [width, height], [width, height]];
  for (let i = 0; i < position.count; i++) {
    const [sideU, sideV] = sides[Math.floor(i / 4)];             // 4 corners per side: +x, -x, +y, -y, +z, -z
    uv.setXY(i, uv.getX(i) * sideU / WEDGE_WIDTH, uv.getY(i) * sideV / WEDGE_WIDTH);
    if (position.getZ(i) < 0) position.setX(i, position.getX(i) * front);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// A wedge with a flat underside: the bow is a point, the back a triangle of the given height.
// Built by hand from 4 triangles. Corners are listed counter-clockwise, seen from outside.
function makeWedge(width, length, height) {
  const bow = [0, 0, -length / 2];
  const left = [-width / 2, 0, length / 2];
  const right = [width / 2, 0, length / 2];
  const top = [0, height, length / 2];
  const corners = [
    bow, left, top,       // upper left side
    bow, top, right,      // upper right side
    bow, right, left,     // underside
    left, right, top,     // back
  ];
  const uv = corners.map(([x, y, z], i) => (i < 9
    ? [x / WEDGE_WIDTH + 0.5, 0.5 - z / WEDGE_WIDTH]   // planar mapping from above
    : [x / WEDGE_WIDTH + 0.5, y / WEDGE_WIDTH]));      // the back: planar mapping from behind

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2));
  geometry.computeVertexNormals();               // no shared corners: every side is flat
  return geometry;
}
