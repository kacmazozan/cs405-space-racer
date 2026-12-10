import { GAME, SHIP } from './config.js';
import { spheresTouch } from './collision.js';

// The rules of the game: lives, collisions, and which state the game is in.
export class Game {
  constructor(ship, asteroids) {
    this.ship = ship;
    this.asteroids = asteroids;
    this.restart();
  }

  restart() {
    this.state = 'playing';             // 'playing' or 'gameover'
    this.lives = GAME.lives;
    this.invulnerableTime = 0;          // seconds of protection left
    this.ship.reset();
    this.asteroids.reset();
  }

  update(dt) {
    if (this.state !== 'playing') return;   // game over: nothing moves any more

    this.ship.update(dt);
    this.asteroids.update(dt);

    this.invulnerableTime = Math.max(0, this.invulnerableTime - dt);
    if (this.invulnerableTime === 0) this.checkShipHit();
    this.ship.blink(this.invulnerableTime);
  }

  checkShipHit() {
    for (const asteroid of this.asteroids.list) {
      if (!asteroid.alive) continue;
      if (!spheresTouch(this.ship.root.position, SHIP.radius, asteroid.position, asteroid.radius)) continue;

      this.asteroids.destroy(asteroid);
      this.lives -= 1;
      this.invulnerableTime = GAME.invulnerableSeconds;
      if (this.lives === 0) this.state = 'gameover';
      return;                           // at most one life per hit: the ship is protected now
    }
  }
}
