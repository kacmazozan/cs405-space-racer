import * as THREE from 'three/webgpu';
import { LASER, SHIP } from './config.js';
import { axis } from './input.js';
import { glowing } from './effects.js';
import { makeShipMaterials } from './shipTextures.js';

// The ship, inspired by the X-wing of Star Wars and built from simple shapes.
// It is a scene graph (S1): every part is placed relative to its parent.
//
//   root                     position in the world
//   └─ hull                  its nose points where the ship flies; it banks in turns
//      ├─ aim mark           shows where the laser goes
//      ├─ fuselage, canopy, ...
//      ├─ droid
//      │  └─ head            looks left and right
//      └─ wing (x 4)         opens to the X shape at the start of a run
//         ├─ cannon
//         │  └─ muzzle       the point where the laser bolts start
//         └─ engine
//            └─ flame        flickers, longer at high speed

const textured = makeShipMaterials();   // fuselage, wing, engine, ... (see shipTextures.js)
const darkMetal = new THREE.MeshStandardNodeMaterial({ color: 0x34383f, roughness: 0.5, metalness: 0.6 });
const silver = new THREE.MeshStandardNodeMaterial({ color: 0x8f969e, roughness: 0.5, metalness: 0.7 });
const fire = new THREE.MeshBasicNodeMaterial({ color: glowing(0xff5a22, 5) });   // Basic = not lit: it glows by itself
const aimColor = new THREE.MeshBasicNodeMaterial({ color: 0xffd05c, transparent: true, opacity: 0.6, depthTest: false });

// A cylinder that lies along z. Three.js makes it stand along y, so we rotate it.
function tube(frontRadius, backRadius, length, material, sides = 20) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(frontRadius, backRadius, length, sides), material);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

// Near the edge of the corridor the allowed speed towards it goes down to zero,
// so the ship stops there softly instead of hitting an invisible wall.
function slowAtEdge(wantedSpeed, position, limit) {
  const room = 1.2;                     // allowed speed per metre left to the edge
  return THREE.MathUtils.clamp(wantedSpeed, (-limit - position) * room, (limit - position) * room);
}

export class Ship {
  constructor() {
    this.wings = [];                    // filled while building, used by animate and by the laser
    this.flames = [];
    this.muzzles = [];
    this.root = new THREE.Group();
    this.hull = this.makeHull();
    this.root.add(this.hull);
    this.reset();
  }

  // Back to the start point.
  reset() {
    this.root.position.set(0, 0, 0);
    this.speed = SHIP.startSpeed;       // forward speed
    this.velocityX = 0;                 // sideways speed
    this.velocityY = 0;                 // vertical speed
    this.wanted = { x: 0, y: 0, response: SHIP.keyResponse };   // the speeds the player asks for, see steering.js
    this.time = 0;                      // game time since the start of the run
    this.hull.visible = true;
    this.animate();
  }

  // ---- building the parts. The nose points to -z, the engines to +z.

  makeHull() {
    const hull = new THREE.Group();
    hull.rotation.order = 'YXZ';        // turn left / right first, then nose up / down, then bank

    const front = tube(0.2, 0.52, 3.6, textured.fuselage, 8);   // 8 sides, getting thinner towards the nose
    front.position.z = -2;
    const nose = tube(0.1, 0.2, 0.35, darkMetal, 8);
    nose.position.z = -3.97;
    const back = tube(0.52, 0.6, 2.3, textured.fuselage, 8);
    back.position.z = 0.95;
    // a cylinder has three materials: its side, its front end and its back end
    const tail = tube(0.52, 0.48, 0.12, [darkMetal, darkMetal, textured.backPlate], 8);
    tail.position.z = 2.15;

    const canopyGeometry = new THREE.SphereGeometry(1, 32, 24);
    canopyGeometry.rotateX(-Math.PI / 2);              // its poles point forward and back: so do the frame lines
    const canopy = new THREE.Mesh(canopyGeometry, textured.canopy);
    canopy.scale.set(0.3, 0.32, 0.9);   // a sphere stretched along z
    canopy.position.set(0, 0.4, -0.75);

    this.droid = this.makeDroid();
    this.droid.position.set(0, 0.5, 0.5);              // behind the canopy

    hull.add(this.makeAimMark(), front, nose, back, tail, canopy, this.droid);
    for (const side of [-1, +1]) {                     // left, right
      for (const level of [-1, +1]) hull.add(this.makeWing(side, level));   // lower, upper
    }
    return hull;
  }

  // An astromech droid: only its shoulders and its head stick out of the hull.
  makeDroid() {
    const droid = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.4, 32), textured.droidBody);
    body.position.y = 0.1;

    this.droidHead = new THREE.Group();
    this.droidHead.position.y = 0.3;
    const halfSphere = new THREE.SphereGeometry(0.26, 32, 16, 0, 2 * Math.PI, 0, Math.PI / 2);
    this.droidHead.add(new THREE.Mesh(halfSphere, textured.droidHead));

    droid.add(body, this.droidHead);
    return droid;
  }

  // side: -1 = left, +1 = right.  level: -1 = lower wing, +1 = upper wing.
  makeWing(side, level) {
    const wing = new THREE.Group();                    // its origin is the hinge, next to the fuselage
    wing.position.set(side * 0.4, level * 0.05, 1);

    const panel = new THREE.Mesh(makeWingGeometry(side), textured.wing);

    wing.add(panel, this.makeEngine(side, level), this.makeCannon(side));
    this.wings.push({ group: wing, openAngle: side * level * SHIP.wingAngle });
    return wing;
  }

  makeEngine(side, level) {
    const engine = new THREE.Group();
    engine.position.set(side * 0.65, level * 0.3, 0.1);

    const casing = tube(0.3, 0.3, 1.5, textured.engine);
    const intake = tube(0.24, 0.24, 0.06, darkMetal);  // the dark opening at the front
    intake.position.z = -0.75;
    const nozzle = tube(0.24, 0.18, 0.8, darkMetal);
    nozzle.position.z = 1.1;

    engine.add(casing, intake, nozzle, this.makeFlame());
    return engine;
  }

  makeFlame() {
    // Move the cone inside its geometry so that its BASE is at the origin.
    // Then scale.z makes the flame longer backwards only, and it stays attached to the engine.
    const geometry = new THREE.ConeGeometry(0.16, 1, 16);
    geometry.translate(0, 0.5, 0);
    geometry.rotateX(Math.PI / 2);                     // the tip now points to +z
    const flame = new THREE.Mesh(geometry, fire);
    flame.position.z = 1.5;                            // the back end of the nozzle
    this.flames.push(flame);
    return flame;
  }

  makeCannon(side) {
    const cannon = new THREE.Group();
    cannon.position.x = side * 2.9;                    // the tip of the wing
    const base = tube(0.09, 0.11, 1.3, darkMetal, 12);
    const barrel = tube(0.035, 0.05, 1.7, silver, 12);
    barrel.position.z = -1.5;

    const muzzle = new THREE.Object3D();               // an empty object: only its position is used
    muzzle.position.z = -2.35;
    cannon.add(base, barrel, muzzle);
    this.muzzles.push(muzzle);
    return cannon;
  }

  // A small ring far ahead of the ship: all four cannons aim at its centre.
  makeAimMark() {
    const mark = this.aimMark = new THREE.Mesh(new THREE.RingGeometry(2, 2.5, 32), aimColor);
    mark.position.z = -LASER.aimDistance;
    return mark;
  }

  // ---- called once per frame

  update(dt) {
    this.time += dt;
    this.move(dt);
    this.animate();
  }

  // Only the moving parts, the ship stays where it is.
  idle(dt) {
    this.time += dt;
    this.animate();
  }

  move(dt) {
    // 1. forward speed: W faster, S slower, kept between the minimum and the maximum
    this.speed += axis('KeyS', 'KeyW') * SHIP.acceleration * dt;
    this.speed = THREE.MathUtils.clamp(this.speed, SHIP.minSpeed, SHIP.maxSpeed);

    // 2. steering: the velocity glides towards the wanted one instead of jumping to it.
    //    k = the part of the gap closed this frame; with exp() it is independent of the frame rate.
    const k = 1 - Math.exp(-this.wanted.response * dt);
    const p = this.root.position;
    const wantedX = slowAtEdge(this.wanted.x, p.x, SHIP.limitX);
    const wantedY = slowAtEdge(this.wanted.y, p.y, SHIP.limitY);
    this.velocityX += (wantedX - this.velocityX) * k;
    this.velocityY += (wantedY - this.velocityY) * k;

    // 3. position += velocity * dt
    p.x = THREE.MathUtils.clamp(p.x + this.velocityX * dt, -SHIP.limitX, SHIP.limitX);
    p.y = THREE.MathUtils.clamp(p.y + this.velocityY * dt, -SHIP.limitY, SHIP.limitY);
    p.z -= this.speed * dt;
  }

  // While the ship is protected, hide and show it five times per second.
  blink(protectedTime) {
    this.hull.visible = protectedTime === 0 || Math.floor(protectedTime * 10) % 2 === 0;
  }

  // Unit vector from the ship through its nose, in world space. The laser flies this way.
  noseDirection() {
    return new THREE.Vector3(0, 0, -1).applyQuaternion(this.hull.quaternion);
  }

  // Turn the parts of the ship. This does not change where the ship flies.
  animate() {
    // The nose points along the velocity (velocityX, velocityY, -speed).
    this.hull.rotation.y = Math.atan2(-this.velocityX, this.speed);
    this.hull.rotation.x = Math.atan2(this.velocityY, Math.hypot(this.velocityX, this.speed));
    this.hull.rotation.z = -this.velocityX / SHIP.steerSpeed * 0.6;   // bank into the turn

    // The wings are closed at the start and open in the first seconds. smoothstep: slow - fast - slow.
    const open = THREE.MathUtils.smoothstep(this.time, 0.5, 0.5 + SHIP.wingOpenSeconds);
    for (const wing of this.wings) wing.group.rotation.z = wing.openAngle * open;

    this.droidHead.rotation.y = 0.9 * Math.sin(this.time * 0.9) + 0.3 * Math.sin(this.time * 2.3);

    const power = this.speed / SHIP.maxSpeed;         // 0.35 ... 1
    const flicker = 1 + 0.15 * Math.sin(this.time * 45) + 0.1 * Math.sin(this.time * 71);
    for (const flame of this.flames) flame.scale.z = 1.8 * power * flicker;
  }
}

// A flat box from the hinge outwards that gets narrower towards the tip.
// Its texture coordinates are a planar mapping: u goes from the hinge (0) to the tip (1),
// v from the back (0) to the front (1). So left and right wing show the same picture, mirrored.
function makeWingGeometry(side) {
  const length = 2.9, depth = 1.6;
  const geometry = new THREE.BoxGeometry(length, 0.07, depth);
  geometry.translate(side * length / 2, 0, 0);         // the hinge end is at x = 0
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const t = Math.abs(position.getX(i)) / length;     // 0 at the hinge, 1 at the tip
    uv.setXY(i, t, 0.5 - position.getZ(i) / depth);
    position.setZ(i, position.getZ(i) * (1 - 0.45 * t));
  }
  geometry.computeVertexNormals();
  return geometry;
}
