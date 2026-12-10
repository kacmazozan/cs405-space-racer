import * as THREE from 'three/webgpu';
import { LASER, SHIP } from './config.js';
import { axis, mouse } from './input.js';

const ray = new THREE.Vector3();

// Where does the player want to go? Returns the wanted sideways and vertical speed in m/s.
// The ship glides towards these speeds (Ship.move), so its nose never jumps; response = how fast.
export function readSteering(ship, camera) {
  const x = axis('ArrowLeft', 'ArrowRight'), y = axis('ArrowDown', 'ArrowUp');
  if (x !== 0 || y !== 0) mouse.active = false;      // the last device that was used counts
  if (!mouse.active) {
    return { x: x * SHIP.steerSpeed, y: y * SHIP.steerSpeed, response: SHIP.keyResponse };
  }
  return steerToMouse(ship, camera);
}

// The nose should point at what is under the mouse.
function steerToMouse(ship, camera) {
  // 1. The line from the camera through the mouse. unproject turns a point on the screen
  //    (-1 ... 1 in x and y) into a point in the world: the projection backwards.
  camera.updateMatrixWorld();
  ray.set(mouse.x, mouse.y, 0.5).unproject(camera).sub(camera.position);

  // 2. The point on this line that is as far ahead as the aim ring, relative to the ship.
  const ahead = LASER.aimDistance * ship.noseDirection().z;       // negative: the ship flies along -z
  const eye = camera.position.clone().sub(ship.root.position);
  const aim = eye.addScaledVector(ray, (ahead - eye.z) / Math.min(-0.01, ray.z));

  // 3. Flying there: the sideways speed relates to the forward speed as aim.x to the distance ahead.
  const limit = (speed) => THREE.MathUtils.clamp(speed, -SHIP.steerSpeed, SHIP.steerSpeed);
  return {
    x: limit(aim.x / -ahead * ship.speed),
    y: limit(aim.y / -ahead * ship.speed),
    response: SHIP.mouseResponse,
  };
}
