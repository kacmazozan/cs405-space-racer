import * as THREE from 'three/webgpu';
import { CAMERA, LASER, SHIP } from './config.js';
import { BezierMove, piecewise, startHandle } from './bezier.js';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = vec(0, 1, 0);

// A point that always moves towards a goal along a Bezier curve.
// When the goal moves, it builds a new curve from where it is now, keeping its velocity (C1).
class Follower {
  constructor(duration) {
    this.duration = duration;
    this.set(vec(0, 0, 0));
  }

  set(position, velocity = vec(0, 0, 0)) {
    this.position = position.clone();
    this.velocity = velocity.clone();
    this.move = null;
  }

  follow(goal, dt) {
    if (!this.move || this.move.end.distanceTo(goal) > 0.001) {
      const p1 = startHandle(this.position, this.velocity, this.duration);
      // P2 = P3: the curve arrives at the goal with velocity 0
      this.move = new BezierMove([[this.position, p1, goal.clone(), goal.clone()]], this.duration);
    }
    this.move.advance(dt);
    this.position = this.move.position();
    this.velocity = this.move.velocity();
  }
}

// Moves the game camera (S2). All points are in the ship's LOCAL frame: relative to ship.root.
// So the curves travel with the ship, and their end points stay at the right place.
//
//   intro       flies in along a piecewise curve and ends behind the ship
//   chase       trails behind the ship
//   transition  flies between chase and cockpit
//   cockpit     fixed to the hull
export class CameraRig {
  constructor(camera, ship) {
    this.camera = camera;
    this.ship = ship;
    this.eye = new Follower(CAMERA.eyeSeconds);         // where the camera is
    this.target = new Follower(CAMERA.targetSeconds);   // what it looks at
    this.startIntro();
  }

  // ---- the goals of the two views

  // Behind and above the ship. When the ship moves to the right the goal is a bit to the left,
  // so the camera trails; the target is on the other side, so it looks where the ship goes.
  chaseGoal() {
    const { velocityX: vx, velocityY: vy, speed } = this.ship;
    const look = 18 / speed;            // the camera turns by a part of the angle of the nose
    return {
      eye: vec(-vx * 0.12, 3 - vy * 0.08, 11 + (speed - SHIP.startSpeed) * 0.05),
      target: vec(vx * look, 1.8 + vy * look, -40),   // straight ahead: the aim ring is mid-screen
    };
  }

  // The seat of the pilot. hull.matrix takes a point from the hull's frame to the ship's local frame.
  // The pilot's head turns only half as far as the nose, so the aim ring moves on the screen
  // and the mouse can point at things in this view too.
  cockpitGoal() {
    const { hull } = this.ship;
    hull.updateMatrix();
    const halfTurn = new THREE.Euler(hull.rotation.x / 2, hull.rotation.y / 2, 0, 'YXZ');
    return {
      eye: vec(0, 0.85, -0.55).applyMatrix4(hull.matrix),
      target: vec(0, 0, -LASER.aimDistance).applyEuler(halfTurn),
    };
  }

  // ---- changing the view

  startIntro() {
    const goal = this.chaseGoal();
    const still = vec(0, 0, 0);
    this.view = 'intro';
    this.eyeMove = new BezierMove(piecewise([
      [vec(-15, 1, -17), still],                        // far in front of the ship, on its left (the lit side)
      [vec(-7, 0.8, -6), vec(5, 0.5, 9)],               // close to the nose
      [vec(-6.5, 2.6, 5), vec(3, 2.5, 8)],              // along the engines
      [goal.eye, still],                                // behind the ship
    ]), CAMERA.introSeconds / 3);
    this.targetMove = new BezierMove(piecewise([
      [vec(0, 0.2, -1), still],
      [vec(0, 0.2, -1), still],
      [vec(0, 0.8, -3), vec(0, 1, -8)],
      [goal.target, still],
    ]), CAMERA.introSeconds / 3);
    this.eye.set(this.eyeMove.position());
    this.target.set(this.targetMove.position());
    this.camera.up.copy(UP);
    this.place();
  }

  get introFinished() { return this.view !== 'intro'; }

  // Straight to the place behind the ship, for a restart.
  snapToChase() {
    const goal = this.chaseGoal();
    this.view = 'chase';
    this.eye.set(goal.eye);
    this.target.set(goal.target);
    this.place();
  }

  switchView() {
    if (this.view === 'intro') return;
    const toCockpit = this.view === 'chase' || (this.view === 'transition' && this.next === 'chase');
    this.next = toCockpit ? 'cockpit' : 'chase';
    this.view = 'transition';

    // Two segments over a point above the droid, otherwise the camera would fly through it.
    const T = CAMERA.switchSeconds / 2;
    const above = vec(0, 3.8, 1.5);
    const tangent = vec(0, -1.5, -5).multiplyScalar(toCockpit ? 1 : -1);
    const goal = this.goalOf(this.next);
    const [first, second] = piecewise([[this.eye.position, vec(0, 0, 0)], [above, tangent], [goal.eye, vec(0, 0, 0)]]);
    first[1] = startHandle(this.eye.position, this.eye.velocity, T);
    this.eyeMove = new BezierMove([first, second], T);

    this.targetMove = new BezierMove([[
      this.target.position,
      startHandle(this.target.position, this.target.velocity, 2 * T),
      goal.target,
      goal.target.clone(),
    ]], 2 * T);
    this.upStart = this.camera.up.clone();
    this.transitionTime = 0;
  }

  goalOf(view) { return view === 'cockpit' ? this.cockpitGoal() : this.chaseGoal(); }

  // ---- once per frame

  update(dt) {
    if (dt === 0) return;               // the game clock stands still: so does its camera
    if (this.view === 'chase') {
      const goal = this.chaseGoal();
      this.eye.follow(goal.eye, dt);
      this.target.follow(goal.target, dt);
    } else if (this.view === 'cockpit') {
      const goal = this.cockpitGoal();
      this.eye.set(goal.eye);
      this.target.set(goal.target);
    } else {
      if (this.view === 'transition') this.moveEndPoints();
      this.eyeMove.advance(dt);
      this.targetMove.advance(dt);
      this.eye.set(this.eyeMove.position(), this.eyeMove.velocity());
      this.target.set(this.targetMove.position(), this.targetMove.velocity());
      if (this.eyeMove.finished) this.view = this.view === 'intro' ? 'chase' : this.next;
    }
    this.updateUp(dt);
    this.place();
  }

  // The ship may steer during the transition: put P2 and P3 of the curves on the goal of this frame.
  moveEndPoints() {
    const goal = this.goalOf(this.next);
    const last = this.eyeMove.segments[1];
    last[2] = last[3] = goal.eye;
    const only = this.targetMove.segments[0];
    only[2] = only[3] = goal.target;
  }

  // Which way is up for the camera: the world's up, or in the cockpit the hull's up (it banks).
  updateUp(dt) {
    const hullUp = UP.clone().applyQuaternion(this.ship.hull.quaternion);
    if (this.view === 'cockpit') this.camera.up.copy(hullUp);
    else if (this.view === 'transition') {
      this.transitionTime += dt;
      const s = THREE.MathUtils.smoothstep(this.transitionTime, 0, CAMERA.switchSeconds);
      this.camera.up.copy(this.upStart).lerp(this.next === 'cockpit' ? hullUp : UP, s).normalize();
    } else this.camera.up.copy(UP);
  }

  // From the local frame to the world.
  place() {
    const origin = this.ship.root.position;
    this.camera.position.copy(origin).add(this.eye.position);
    this.camera.lookAt(origin.clone().add(this.target.position));
  }
}
