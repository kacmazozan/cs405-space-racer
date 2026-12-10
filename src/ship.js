import * as THREE from 'three/webgpu';
import { SHIP } from './config.js';
import { axis } from './input.js';

// The ship is a scene graph (S1): every part is placed relative to its parent.
//
//   root                 position in the world
//   └─ hull              its nose points where the ship flies; it banks in turns
//      ├─ aim mark       shows where the laser goes
//      ├─ body, nose, cockpit, fin
//      └─ wing (x 2)
//         └─ engine      swivels up / down when steering
//            └─ flame    flickers, longer at high speed

const WING_SWEEP = 0.35;   // the wings point backwards by this angle (radians, about 20 degrees)

const paint = new THREE.MeshStandardNodeMaterial({ color: 0xb8c4d6, roughness: 0.45, metalness: 0.3 });
const darkMetal = new THREE.MeshStandardNodeMaterial({ color: 0x3a404c, roughness: 0.5, metalness: 0.6 });
const glass = new THREE.MeshStandardNodeMaterial({ color: 0x16324f, roughness: 0.1, metalness: 0.2 });
const fire = new THREE.MeshBasicNodeMaterial({ color: 0xff9a3c });   // Basic = not lit: it glows by itself

// A small ring far ahead of the ship: the laser flies through its centre.
function makeAimMark() {
  const mark = new THREE.Mesh(
    new THREE.RingGeometry(1.6, 2, 32),
    new THREE.MeshBasicNodeMaterial({ color: 0x5dff8a, transparent: true, opacity: 0.6, depthTest: false }),
  );
  mark.position.z = -90;
  return mark;
}

// Near the edge of the corridor the allowed speed towards it goes down to zero,
// so the ship stops there softly instead of hitting an invisible wall.
function slowAtEdge(wantedSpeed, position, limit) {
  const room = 1.2;                     // allowed speed per metre left to the edge
  return THREE.MathUtils.clamp(wantedSpeed, (-limit - position) * room, (limit - position) * room);
}

export class Ship {
  constructor() {
    this.engines = [];                  // filled by makeWing, used by animate
    this.flames = [];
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
    this.time = 0;                      // game time, for the flicker
    this.hull.visible = true;
  }

  // ---- building the parts. The nose points to -z, the engines to +z.

  makeHull() {
    const hull = new THREE.Group();
    hull.rotation.order = 'YXZ';        // turn left / right first, then nose up / down, then bank

    // Cylinders and cones stand along y: rotate them so that they lie along z.
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 3, 24), paint);
    body.rotation.x = -Math.PI / 2;

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.8, 24), paint);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -2.4;             // half the body (1.5) + half the cone (0.9)

    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), glass);
    cockpit.scale.set(0.9, 0.8, 1.9);   // a sphere stretched along z
    cockpit.position.set(0, 0.48, -0.6);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.9), paint);
    fin.position.set(0, 1, 1);

    hull.add(makeAimMark(), body, nose, cockpit, fin, this.makeWing(-1), this.makeWing(+1));
    return hull;
  }

  // side: -1 = left, +1 = right
  makeWing(side) {
    const wing = new THREE.Group();     // its origin is where the wing meets the body
    wing.position.set(side * 0.5, 0, 0.5);
    wing.rotation.y = -side * WING_SWEEP;

    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.2), paint);
    panel.position.x = side * 1.3;      // half its width: it starts at the wing's origin
    wing.add(panel, this.makeEngine(side));
    return wing;
  }

  makeEngine(side) {
    const engine = new THREE.Group();
    engine.position.x = side * 2.6;             // at the tip of the wing
    engine.rotation.y = side * WING_SWEEP;      // undo the wing's rotation: the engine points straight back

    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.7, 20), darkMetal);
    casing.rotation.x = -Math.PI / 2;
    engine.add(casing, this.makeFlame());
    this.engines.push(engine);
    return engine;
  }

  makeFlame() {
    // Move the cone inside its geometry so that its BASE is at the origin.
    // Then scale.z makes the flame longer backwards only, and it stays attached to the engine.
    const geometry = new THREE.ConeGeometry(0.26, 1, 16);
    geometry.translate(0, 0.5, 0);
    geometry.rotateX(Math.PI / 2);              // the tip now points to +z
    const flame = new THREE.Mesh(geometry, fire);
    flame.position.z = 0.85;                    // the back end of the engine
    this.flames.push(flame);
    return flame;
  }

  // ---- called once per frame

  update(dt) {
    this.time += dt;
    this.move(dt);
    this.animate();
  }

  move(dt) {
    // 1. forward speed: W faster, S slower, kept between the minimum and the maximum
    this.speed += axis('KeyS', 'KeyW') * SHIP.acceleration * dt;
    this.speed = THREE.MathUtils.clamp(this.speed, SHIP.minSpeed, SHIP.maxSpeed);

    // 2. steering: the velocity glides towards the wanted one instead of jumping to it.
    //    k = the part of the gap closed this frame; with exp() it is independent of the frame rate.
    const k = 1 - Math.exp(-SHIP.steerResponse * dt);
    const p = this.root.position;
    const wantedX = slowAtEdge(axis('ArrowLeft', 'ArrowRight') * SHIP.steerSpeed, p.x, SHIP.limitX);
    const wantedY = slowAtEdge(axis('ArrowDown', 'ArrowUp') * SHIP.steerSpeed, p.y, SHIP.limitY);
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
    const turn = this.velocityX / SHIP.steerSpeed;    // -1 ... +1
    const climb = this.velocityY / SHIP.steerSpeed;   // -1 ... +1

    // The nose points along the velocity (velocityX, velocityY, -speed).
    this.hull.rotation.y = Math.atan2(-this.velocityX, this.speed);
    this.hull.rotation.x = Math.atan2(this.velocityY, Math.hypot(this.velocityX, this.speed));
    this.hull.rotation.z = -turn * 0.6;               // bank into the turn
    for (const engine of this.engines) engine.rotation.x = climb * 0.4;

    const power = this.speed / SHIP.maxSpeed;         // 0.35 ... 1
    const flicker = 1 + 0.15 * Math.sin(this.time * 45) + 0.1 * Math.sin(this.time * 71);
    for (const flame of this.flames) flame.scale.z = 2.6 * power * flicker;
  }
}
