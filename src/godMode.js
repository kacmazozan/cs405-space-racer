import * as THREE from 'three/webgpu';
import { GOD } from './config.js';
import { BezierMove, piecewise, startHandle } from './bezier.js';
import { axis, isDown, mouse, takeDrag } from './input.js';

const UP = new THREE.Vector3(0, 1, 0);

// God mode (S4): the game clock stands still and the camera flies freely.
//
//   any state --G--> god --G--> returning ---> the state from before
//
// Only the camera gets time here. The game and its camera rig get none (Game.clockStopped),
// so after the return everything goes on exactly where it stopped.
export class GodMode {
  constructor(camera, game) {
    this.camera = camera;
    this.game = game;
    this.velocity = new THREE.Vector3();
  }

  get active() { return this.game.state === 'god' || this.game.state === 'returning'; }

  toggle() {
    if (this.game.state === 'god') this.startReturn();
    else if (this.game.state !== 'start' && this.game.state !== 'returning') this.enter();
  }

  enter() {
    this.stateBefore = this.game.state;
    this.game.state = 'god';
    this.home = { position: this.camera.position.clone(), quaternion: this.camera.quaternion.clone() };
    this.velocity.set(0, 0, 0);
    takeDrag();                         // forget older mouse movement
    // Start with the direction of the game camera, as three angles: turn, nod, tilt.
    this.angles = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
  }

  update(dt) {
    if (this.game.state === 'god') this.fly(dt);
    else this.flyBack(dt);
  }

  // ---- the free camera

  fly(dt) {
    const drag = takeDrag();            // pixels since the last frame, with the left button held
    this.angles.y -= drag.x * GOD.turnPerPixel;
    this.angles.x -= drag.y * GOD.turnPerPixel;
    this.angles.x = THREE.MathUtils.clamp(this.angles.x, -1.55, 1.55);   // not over the top
    this.angles.z *= Math.exp(-5 * dt);          // the tilt of the cockpit view goes away
    this.camera.quaternion.setFromEuler(this.angles);

    // The wanted velocity in the camera's own frame, then turned into the world.
    const wanted = new THREE.Vector3(axis('KeyA', 'KeyD'), axis('KeyQ', 'KeyE'), axis('KeyW', 'KeyS'));
    const fast = isDown('ShiftLeft') || isDown('ShiftRight');
    wanted.normalize().multiplyScalar(fast ? GOD.fastSpeed : GOD.speed);
    wanted.applyQuaternion(this.camera.quaternion);

    this.velocity.lerp(wanted, 1 - Math.exp(-GOD.response * dt));        // soft start and stop
    this.camera.position.addScaledVector(this.velocity, dt);
  }

  // ---- back to the game camera

  // Two joined Bezier segments over a point above the middle of the way,
  // so the camera flies over the ship and not through it.
  startReturn() {
    this.game.state = 'returning';
    const T = GOD.returnSeconds / 2;
    const start = this.camera.position.clone(), end = this.home.position;
    const way = end.clone().sub(start);
    const middle = start.clone().lerp(end, 0.5).addScaledVector(UP, 0.2 * way.length());
    const still = new THREE.Vector3();
    const segments = piecewise([[start, still], [middle, way], [end, still]]);
    segments[0][1] = startHandle(start, this.velocity, T);   // P1 = P0 + v T / 3: no jump if it still moves
    this.move = new BezierMove(segments, T);
    this.turnStart = this.camera.quaternion.clone();
    this.time = 0;
  }

  flyBack(dt) {
    this.move.advance(dt);
    this.time += dt;
    this.camera.position.copy(this.move.position());
    // The direction: slerp turns along the shortest way from one orientation to the other.
    const s = THREE.MathUtils.smoothstep(this.time, 0, GOD.returnSeconds);
    this.camera.quaternion.slerpQuaternions(this.turnStart, this.home.quaternion, s);

    if (this.move.finished) {
      this.camera.quaternion.copy(this.home.quaternion);
      this.game.state = this.stateBefore;
      mouse.active = false;             // the ship flies straight on until the player steers again
    }
  }
}
