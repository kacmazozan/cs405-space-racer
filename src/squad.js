import * as THREE from 'three/webgpu';
import { LASER, SHIP, SQUAD, SQUAD_FIRE } from './config.js';
import { segmentHitsSphere } from './collision.js';
import { Laser } from './laser.js';
import { Ship } from './ship.js';
import * as sound from './sound.js';

const randomWait = () => THREE.MathUtils.randFloat(SQUAD_FIRE.waitMin, SQUAD_FIRE.waitMax);

// The other X-wings at the start of a run. Nobody survives for long: some steer into an asteroid,
// the others are shot down by TIE fighters. Then the player is the last one.
// They are normal Ship objects (the same scene graph), but a small program steers them.
export class Squad {
  constructor() {
    this.group = new THREE.Group();
    this.laser = new Laser();           // their own bolts, which never hit anything
    this.group.add(this.laser.group);
    this.pilots = SQUAD.map(({ position, fate }) => {
      const ship = new Ship();
      ship.aimMark.visible = false;
      this.group.add(ship.root);
      return { ship, position, fate, alive: true, rock: null, reload: 0 };
    });
    this.reset();
  }

  reset() {
    this.secondsAlone = 0;              // time since the last one died
    this.laser.reset();
    for (const pilot of this.pilots) {
      pilot.alive = true;
      pilot.reload = randomWait();      // seconds until its next shot
      pilot.rock = null;
      pilot.ship.reset();
      pilot.ship.root.position.set(...pilot.position);
      pilot.ship.root.visible = true;
    }
  }

  get alive() { return this.pilots.filter((pilot) => pilot.alive); }

  // The ones that the TIE fighters will hunt.
  get victims() { return this.pilots.filter((pilot) => pilot.fate === 'shot'); }

  idle(dt) {
    for (const pilot of this.alive) pilot.ship.idle(dt);
  }

  update(dt, player, asteroids, dangers) {
    this.laser.move(dt, []);            // no targets: these bolts only fly
    if (this.alive.length === 0) this.secondsAlone += dt;
    for (const pilot of this.alive) {
      const { ship } = pilot;
      ship.wanted = pilot.fate === 'rock' ? this.steerToRock(pilot, asteroids) : { x: 0, y: 0, response: SHIP.keyResponse };
      ship.update(dt);
      ship.speed = player.speed;        // stays next to the player

      pilot.reload -= dt;
      if (pilot.reload <= 0) {
        this.shootAndMiss(ship, player, dangers);
        pilot.reload = randomWait();
      }
    }
  }

  // Aim a bit beside the nose, at random. If something is in the way, try another direction.
  shootAndMiss(ship, player, dangers) {
    const from = ship.root.position;
    for (let attempt = 0; attempt < 10; attempt++) {
      const aim = this.laser.aimPoint(ship);
      aim.x += THREE.MathUtils.randFloatSpread(2 * SQUAD_FIRE.spread);
      aim.y += THREE.MathUtils.randFloatSpread(2 * SQUAD_FIRE.spread);
      const end = from.clone().addScaledVector(aim.clone().sub(from).normalize(), LASER.range);
      if (dangers.some((d) => d.alive && segmentHitsSphere(from, end, d.position, d.radius + SQUAD_FIRE.clearance))) continue;
      this.laser.fire(ship, aim);
      sound.laser(from.clone().sub(player.root.position));
      return;
    }
  }

  lose(pilot) {
    pilot.alive = false;
    pilot.ship.root.visible = false;
  }

  // Choose a rock ahead and fly towards it: sideways speed = sideways distance / time until we are there.
  steerToRock(pilot, asteroids) {
    const { ship } = pilot;
    const here = ship.root.position;
    const secondsTo = (rock) => (here.z - rock.position.z) / ship.speed;
    if (!pilot.rock?.alive || secondsTo(pilot.rock) < 0) {
      const taken = this.alive.map((other) => other.rock);
      const reachable = asteroids.filter((rock) => rock.alive && !taken.includes(rock) && secondsTo(rock) > 1
        && Math.hypot(rock.position.x - here.x, rock.position.y - here.y) < 8 * secondsTo(rock));
      pilot.rock = reachable.sort((a, b) => secondsTo(a) - secondsTo(b))[0] ?? null;     // the nearest one
    }
    if (!pilot.rock) return { x: 0, y: 0, response: SHIP.keyResponse };
    const seconds = Math.max(0.2, secondsTo(pilot.rock));
    const limit = (speed) => THREE.MathUtils.clamp(speed, -SHIP.steerSpeed, SHIP.steerSpeed);
    return {
      x: limit((pilot.rock.position.x - here.x) / seconds),
      y: limit((pilot.rock.position.y - here.y) / seconds),
      response: SHIP.keyResponse,
    };
  }
}
