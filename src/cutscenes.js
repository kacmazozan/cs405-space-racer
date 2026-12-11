import * as THREE from 'three/webgpu';
import { ALDERAAN, CUTSCENE, PLANET, SUPERLASER } from './config.js';
import { makeAlderaan } from './alderaan.js';
import { BezierMove, piecewise, startHandle } from './bezier.js';
import { BigExplosion } from './bigExplosion.js';
import { glowing } from './effects.js';
import * as sound from './sound.js';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = vec(0, 1, 0);
const FORWARD = vec(0, 0, 1);
const still = vec(0, 0, 0);

// The two short films at the end of a run. The camera flies along Bezier curves, as in the rest of the game.
//
//   victory: the ship shoots two torpedoes into the Death Star and turns away | from far: it explodes
//   defeat:  the ship is gone | the superlaser fires | its beam hits the planet Alderaan, which explodes
//
// Each film is a list of events [second, what happens]; update() runs the events whose time has come.
export class Cutscenes {
  constructor(camera, ship, planet, explosions, gameplayObjects) {
    this.camera = camera;
    this.ship = ship;
    this.planet = planet;
    this.explosions = explosions;
    this.gameplayObjects = gameplayObjects;           // asteroids, TIE fighters, ...: hidden after the first cut

    this.group = new THREE.Group();
    this.bang = new BigExplosion();
    this.alderaan = makeAlderaan();
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 24).rotateX(Math.PI / 2).translate(0, 0, 0.5),   // from the origin along +z
      new THREE.MeshBasicNodeMaterial({ color: glowing(0x3dff5c, 4) }),
    );
    const torpedo = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 12), new THREE.MeshBasicNodeMaterial({ color: glowing(0xff5a9a, 6) }));
    this.torpedoes = [torpedo, torpedo.clone()].map((mesh) => ({ mesh, move: null }));
    this.group.add(this.bang.group, this.alderaan, this.beam, ...this.torpedoes.map((t) => t.mesh));
    this.reset();
  }

  // Everything as before the film, for the next run.
  reset() {
    this.film = null;                   // null, 'victory' or 'defeat'
    this.events = [];
    this.shipMove = null;
    this.bang.reset();
    this.alderaan.visible = false;
    this.beam.visible = false;
    for (const torpedo of this.torpedoes) {
      torpedo.move = null;
      torpedo.mesh.visible = false;
    }
    for (const object of this.gameplayObjects) object.visible = true;
    this.planet.mesh.visible = true;
    this.ship.root.visible = true;
    this.ship.root.quaternion.identity();
    this.ship.root.scale.setScalar(1);
  }

  get active() { return this.film !== null; }
  get finished() { return this.time >= CUTSCENE.seconds; }
  get exploded() { return this.bang.started; }

  play(film, charge) {
    this.film = film;
    this.time = 0;
    this.chargeAtStart = charge;
    this.events = film === 'victory' ? this.victory() : this.defeat();
  }

  update(dt) {
    this.time += dt;
    while (this.events.length > 0 && this.events[0][0] <= this.time) this.events.shift()[1]();

    this.moveShip(dt);
    this.moveTorpedoes(dt);
    this.growBeam();
    this.bang.update(dt);
    if (this.film === 'defeat') {       // the weapon gets full
      const t = THREE.MathUtils.smoothstep(this.time, 0, CUTSCENE.fireAt);
      this.planet.update(dt, THREE.MathUtils.lerp(this.chargeAtStart, 1, t));
    } else this.planet.update(dt, this.chargeAtStart);
    this.alderaan.rotation.y += 0.02 * dt;

    this.eyeMove.advance(dt);
    this.lookMove.advance(dt);
    this.camera.position.copy(this.eyeMove.position());
    this.camera.up.lerp(UP, 1 - Math.exp(-4 * dt)).normalize();
    this.camera.lookAt(this.lookMove.position());
  }

  // One camera shot: the eye and the point it looks at move along one Bezier curve each.
  shot(seconds, [eyeFrom, eyeTo], [lookFrom, lookTo], startVelocity = still) {
    this.eyeMove = new BezierMove([[eyeFrom, startHandle(eyeFrom, startVelocity, seconds), eyeTo.clone(), eyeTo]], seconds);
    this.lookMove = new BezierMove([[lookFrom, startHandle(lookFrom, startVelocity, seconds), lookTo.clone(), lookTo]], seconds);
  }

  hideGameplay() {
    for (const object of this.gameplayObjects) object.visible = false;
  }

  // Where the camera is now and a point 60 m in front of it: the first shot starts without a jump.
  cameraNow() {
    const eye = this.camera.position.clone();
    return [eye, eye.clone().addScaledVector(this.camera.getWorldDirection(vec(0, 0, 0)), 60)];
  }

  explode(mesh, radius) {
    this.bang.start(mesh.position, radius);
    sound.planetExplosion();
  }

  // ---- the victory

  victory() {
    const { ship, planet } = this;
    const start = ship.root.position.clone();
    const velocity = vec(ship.velocityX, ship.velocityY, -ship.speed);
    ship.hull.visible = true;

    // The ship flies on, then pulls up and away. Same start velocity, so nobody sees the joint (C1).
    const path = (points) => points.map(([x, y, z]) => start.clone().add(vec(x, y, z)));
    const [turn, away] = path([[0, 0, -75], [70, 130, -60]]);
    const segments = piecewise([[start, still], [turn, vec(10, 30, -50)], [away, vec(90, 150, 90)]]);
    segments[0][1] = startHandle(start, velocity, 1.7);
    this.shipMove = new BezierMove(segments, 1.7);

    // The first shot starts exactly where the game camera is.
    const [eye, look] = this.cameraNow();
    const target = this.surfaceBelow(start);
    this.shot(3.4, [eye, start.clone().add(vec(-16, 10, -30))], [look, target.clone().lerp(start, 0.35).add(vec(8, 30, 0))], velocity);

    const p = planet.position;
    const from = (x, y, z) => p.clone().add(vec(x, y, z));
    return [
      [1.0, () => this.fireTorpedo(0, target)],
      [1.25, () => this.fireTorpedo(1, target)],
      [3.6, () => {                                   // cut: far away, the ship comes towards us
        this.hideGameplay();
        this.shot(5, [from(560, 170, 1500), from(430, 200, 1800)], [from(60, 40, 300), from(0, 0, 0)]);
        this.shipMove = new BezierMove([[from(508, 146, 1378), from(502, 155, 1435), from(505, 180, 1560), from(560, 235, 1770)]], 3.2);
        ship.root.scale.setScalar(3);                 // a film trick: the real size is hard to see here
      }],
      [5.3, () => this.explode(planet.mesh, PLANET.radius)],
      [5.3 + CUTSCENE.hideAfter, () => { planet.mesh.visible = false; }],
    ];
  }

  // The point of the trench (the equator of the Death Star) in front of the ship.
  surfaceBelow(position) {
    const direction = position.clone().sub(this.planet.position).setY(0).normalize();
    return this.planet.position.clone().addScaledVector(direction, PLANET.radius);
  }

  fireTorpedo(i, target) {
    const torpedo = this.torpedoes[i];
    const start = this.ship.root.position.clone().add(vec(i === 0 ? -0.8 : 0.8, -0.3, -4));
    const middle = start.clone().lerp(target, 0.5);
    torpedo.move = new BezierMove([[start, middle, middle.clone().add(vec(0, 6, 0)), target]], 1);
    torpedo.mesh.visible = true;
    sound.laser();
  }

  moveTorpedoes(dt) {
    for (const torpedo of this.torpedoes) {
      if (!torpedo.move) continue;
      torpedo.move.advance(dt);
      torpedo.mesh.position.copy(torpedo.move.position());
      if (!torpedo.move.finished) continue;
      torpedo.move = null;
      torpedo.mesh.visible = false;
      this.explosions.add(torpedo.mesh.position, 14);
      sound.explosion(torpedo.mesh.position.clone().sub(this.camera.position));
    }
  }

  // The ship flies along its curve, and its nose (-z) turns softly into the flying direction.
  moveShip(dt) {
    if (!this.shipMove) return;
    const { ship } = this;
    this.shipMove.advance(dt);
    ship.root.position.copy(this.shipMove.position());
    ship.velocityX *= Math.exp(-5 * dt);              // the hull stops banking
    ship.velocityY *= Math.exp(-5 * dt);
    ship.idle(dt);
    const direction = this.shipMove.velocity().normalize();
    const wanted = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(still, direction, UP));
    ship.root.quaternion.slerp(wanted, 1 - Math.exp(-4 * dt));
  }

  // ---- the defeat

  defeat() {
    const { ship, planet } = this;
    ship.root.visible = false;
    this.explosions.add(ship.root.position, 7);

    // First the camera only drifts a little further and looks at the place where the ship was.
    const [eye, look] = this.cameraNow();
    this.shot(1.8, [eye, eye.clone().add(vec(0, 2, -6))], [look, look.clone()]);

    return [
      [CUTSCENE.fireAt - CUTSCENE.chargeSound, () => sound.superlaser()],
      [1.8, () => {                                   // cut: in front of the big dish
        this.hideGameplay();
        this.aim();
        const { focus, axis, side } = this;
        const eyes = [760, 620].map((ahead) => focus.clone().addScaledVector(axis, ahead).addScaledVector(side, 260));
        this.shot(CUTSCENE.fireAt - 1, eyes, [focus.clone(), focus.clone()]);
      }],
      [CUTSCENE.fireAt, () => { this.beam.visible = true; }],
      [CUTSCENE.fireAt + 0.9, () => {                 // cut: Alderaan, the beam comes from the side
        const { axis, side } = this;
        const p = this.alderaan.position;
        const eyes = [1150, 1300].map((far) => p.clone().addScaledVector(side, far).addScaledVector(axis, -250).add(vec(0, 260, 0)));
        this.shot(5, eyes, [p.clone().addScaledVector(axis, -120), p.clone()]);
      }],
      [CUTSCENE.hitAt + 0.5, () => this.explode(this.alderaan, ALDERAAN.radius)],
      [CUTSCENE.hitAt + 0.5 + CUTSCENE.hideAfter, () => { this.alderaan.visible = false; this.beam.visible = false; }],
    ];
  }

  // The superlaser points along the axis of the dish. Put Alderaan on that line.
  // The Death Star has turned a little since the start, so this is computed when it is needed.
  aim() {
    const { mesh, superlaser } = this.planet;
    mesh.updateMatrixWorld();
    this.axis = FORWARD.clone().applyQuaternion(superlaser.group.getWorldQuaternion(new THREE.Quaternion()));
    this.side = this.axis.clone().cross(UP).normalize();
    this.focus = mesh.position.clone().addScaledVector(this.axis, SUPERLASER.focus * PLANET.radius);
    this.alderaan.position.copy(this.focus).addScaledVector(this.axis, ALDERAAN.distance);
    this.alderaan.visible = true;
    this.beam.position.copy(this.focus);
    this.beam.quaternion.setFromUnitVectors(FORWARD, this.axis);
  }

  growBeam() {
    if (!this.beam.visible) return;
    const t = THREE.MathUtils.clamp((this.time - CUTSCENE.fireAt) / (CUTSCENE.hitAt - CUTSCENE.fireAt), 0.001, 1);
    const width = CUTSCENE.beamWidth * (1 + 0.15 * Math.sin(40 * this.time));
    this.beam.scale.set(width, width, t * (ALDERAAN.distance - ALDERAAN.radius));
  }
}
