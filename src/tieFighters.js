import * as THREE from 'three/webgpu';
import { SHIP, TIE } from './config.js';
import { BezierMove, startHandle } from './bezier.js';
import { EnemyFire } from './enemyFire.js';
import { glowing } from './effects.js';
import * as sound from './sound.js';
import { makeTieMaterials } from './tieTextures.js';

// TIE fighters: they fly towards the player and try to crash into the ship.
// Each one flies along cubic Bezier curves. Every curveSeconds it looks where the ship is and
// builds the next curve. The new curve starts with the velocity of the old one (C1), so it never jerks.
// Shortly before the crash it stops looking and flies straight on: that is the player's chance to dodge.
export class TieFighters {
  constructor() {
    this.group = new THREE.Group();
    this.model = makeTie();
    this.fire = new EnemyFire();
    this.list = [];                     // { alive, position, radius, ... }, like the asteroids
  }

  reset() {
    this.group.clear();
    this.fire.reset();
    this.list = [];
    this.wait = TIE.firstAfter;         // seconds until the next one appears
  }

  update(dt, ship, distanceLeft) {
    this.wait -= dt;
    if (this.wait <= 0 && this.list.length < TIE.maxAtOnce && distanceLeft > TIE.startDistance) {
      this.add(ship, ship);
      this.wait = TIE.every;
    }
    for (const tie of this.list) {
      if (!tie.target.root.visible) tie.target = ship;         // its victim is dead: now the player
      if (tie.move.finished) tie.move = this.nextCurve(tie, tie.target);
      tie.move.advance(dt);
      tie.position.copy(tie.move.position());
      tie.velocity.copy(tie.move.velocity());
      this.turn(tie);
      this.act(tie, ship, dt);
      if (tie.position.z > ship.root.position.z + 40) this.remove(tie);    // it missed and is behind us
    }
    this.list = this.list.filter((tie) => tie.alive);
    this.fire.update(dt, ship);
  }

  // Shoot now and then, and howl when it comes near.
  act(tie, ship, dt) {
    const offset = tie.position.clone().sub(ship.root.position);
    const distance = -offset.z;                 // metres ahead of the ship
    const toTarget = tie.target.root.position.z - tie.position.z;
    tie.reload = Math.max(0, tie.reload - dt);
    if (tie.reload === 0 && toTarget < TIE.shootFrom && toTarget > TIE.shootUntil) {
      this.fire.shoot(tie.position, tie.target, tie.target === ship ? TIE.aimError : 0.5);
      sound.enemyLaser(offset);
      tie.reload = TIE.shootEvery;
    }
    if (!tie.screamed && distance / (TIE.speed + ship.speed) < TIE.howlSeconds) {
      sound.tieFlyby(offset);
      tie.screamed = true;
    }
  }

  destroy(tie) { this.remove(tie); }

  remove(tie) {
    tie.alive = false;
    this.group.remove(tie.mesh);
  }

  // A new one, far ahead. It comes from a random place of the corridor, or straight at a ship of the squad.
  add(ship, target, holdFire = 0) {
    const mesh = this.model.clone();    // geometry and materials are shared
    const tie = {
      mesh,
      target,                           // the ship it attacks
      alive: true,
      radius: TIE.radius,
      reload: holdFire,                 // seconds until it may shoot again
      screamed: false,
      position: mesh.position,          // the same vector: moving the one moves the other
      velocity: new THREE.Vector3(0, 0, TIE.speed),
    };
    tie.position.set(
      (Math.random() * 2 - 1) * SHIP.limitX,
      (Math.random() * 2 - 1) * SHIP.limitY,
      ship.root.position.z - TIE.startDistance,
    );
    if (target !== ship) {
      tie.position.x = target.root.position.x + 6 * (Math.random() - 0.5);
      tie.position.y = target.root.position.y + 6 * (Math.random() - 0.5);
    }
    tie.move = this.nextCurve(tie, target);
    this.turn(tie);
    this.group.add(mesh);
    this.list.push(tie);
  }

  nextCurve(tie, ship) {
    const T = TIE.curveSeconds;
    const velocity = tie.velocity.clone();      // straight on, unless we still aim
    const toShip = ship.root.position.clone().sub(tie.position);
    const secondsToCrash = toShip.z / (TIE.speed + ship.speed);
    const lead = Math.min(secondsToCrash, TIE.leadSeconds);    // aim a bit ahead of a moving ship
    toShip.x += ship.velocityX * lead;
    toShip.y += ship.velocityY * lead;
    if (secondsToCrash > TIE.lockSeconds) {
      // the sideways speed that brings it to the ship in time, but not faster than it can turn
      velocity.set(toShip.x, toShip.y, 0).divideScalar(secondsToCrash).clampLength(0, TIE.sideSpeed);
      velocity.z = TIE.speed;
    }
    const p0 = tie.position.clone();
    const p3 = p0.clone().addScaledVector(velocity, T);
    const p1 = startHandle(p0, tie.velocity, T);            // leaves with the old velocity
    const p2 = p3.clone().addScaledVector(velocity, -T / 3);   // arrives with the new one
    return new BezierMove([[p0, p1, p2, p3]], T);
  }

  // The window looks along the flight path, and the fighter banks into its turns.
  turn(tie) {
    tie.mesh.lookAt(tie.position.clone().add(tie.velocity));
    tie.mesh.rotateZ(-0.05 * tie.velocity.x);
  }
}

// The model: a round cabin, two arms and two hexagonal wings. It looks along +z,
// because lookAt turns the +z side of an object towards the target.
export function makeTie() {
  const { panel, ball } = makeTieMaterials();
  const metal = new THREE.MeshStandardNodeMaterial({ color: 0x8d949d, roughness: 0.6, metalness: 0.4 });
  const green = new THREE.MeshBasicNodeMaterial({ color: glowing(0x39ff5a, 4) });
  const red = new THREE.MeshBasicNodeMaterial({ color: glowing(0xff3020, 5) });

  const model = new THREE.Group();
  model.scale.setScalar(1.3);
  const cabin = new THREE.Mesh(new THREE.SphereGeometry(1.35, 40, 28).rotateX(Math.PI / 2), ball);
  model.add(cabin);

  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.x = side * 3;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.6, 2, 12).rotateZ(side * -Math.PI / 2), metal);
    arm.position.x = -side * 1;
    // A cylinder with 6 sides is a hexagonal plate. Materials: rim, then the two big faces.
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.14, 6).rotateZ(Math.PI / 2), [metal, panel, panel]);
    wing.add(arm, plate);

    const gun = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), green);
    gun.position.set(side * 0.4, -0.85, 1.05);
    const engine = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), red);
    engine.position.set(side * 0.5, 0.2, -1.2);
    model.add(wing, gun, engine);
  }
  return model;
}
