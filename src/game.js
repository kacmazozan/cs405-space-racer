import { GAME, SHIP } from './config.js';
import { spheresTouch } from './collision.js';

// The rules of the game: lives, score, collisions, and which state the game is in.
export class Game {
  constructor(ship, asteroids, laser, explosions) {
    this.ship = ship;
    this.asteroids = asteroids;
    this.laser = laser;
    this.explosions = explosions;
    this.restart();
  }

  restart() {
    this.state = 'playing';             // 'playing' or 'gameover'
    this.lives = GAME.lives;
    this.score = 0;                     // asteroids destroyed by the laser (G6)
    this.invulnerableTime = 0;          // seconds of protection left
    this.ship.reset();
    this.asteroids.reset();
    this.laser.reset();
    this.explosions.reset();
  }

  update(dt) {
    this.explosions.update(dt);             // also after game over, so that the last one can finish
    if (this.state !== 'playing') return;   // game over: nothing else moves any more

    this.ship.update(dt);
    this.asteroids.update(dt);

    for (const asteroid of this.laser.update(dt, this.ship.root.position, this.asteroids.list)) {
      this.destroy(asteroid);
      this.score += 1;
    }

    this.invulnerableTime = Math.max(0, this.invulnerableTime - dt);
    if (this.invulnerableTime === 0) this.checkShipHit();
    this.ship.blink(this.invulnerableTime);
  }

  destroy(asteroid) {
    this.asteroids.destroy(asteroid);
    this.explosions.add(asteroid.position, asteroid.radius);
  }

  checkShipHit() {
    for (const asteroid of this.asteroids.list) {
      if (!asteroid.alive) continue;
      if (!spheresTouch(this.ship.root.position, SHIP.radius, asteroid.position, asteroid.radius)) continue;

      this.destroy(asteroid);
      this.lives -= 1;
      this.invulnerableTime = GAME.invulnerableSeconds;
      if (this.lives === 0) this.state = 'gameover';
      return;                           // at most one life per hit: the ship is protected now
    }
  }
}
