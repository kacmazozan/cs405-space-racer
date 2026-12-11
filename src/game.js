import { GAME, MUSIC, PLANET, SHIP } from './config.js';
import { mouse } from './input.js';
import { spheresTouch } from './collision.js';
import * as sound from './sound.js';

// The rules of the game: lives, score, collisions, and which state the game is in.
//
//   start --Enter--> intro --> playing <--P--> paused
//                              playing --> defeat  --> gameover   (no lives left)
//                              playing --> victory --> win        (close enough to the planet)
//   defeat and victory are the cutscenes; Enter shows the result at once (see cutscenes.js)
//   R: a new run, from every state except start
//   G: God mode, from every state except start (see godMode.js)
export class Game {
  constructor(ship, squad, planet, destroyers, battle, asteroids, ties, laser, explosions, cutscenes) {
    this.ship = ship;
    this.squad = squad;
    this.planet = planet;
    this.destroyers = destroyers;
    this.battle = battle;
    this.asteroids = asteroids;
    this.ties = ties;
    this.laser = laser;
    this.explosions = explosions;
    this.cutscenes = cutscenes;
    this.newRun();
    this.state = 'start';
  }

  // ---- the keys (see main.js)
  start() { if (this.state === 'start') this.state = 'intro'; }
  endIntro() {
    if (this.state !== 'intro') return;
    this.state = 'playing';
    mouse.active = false;               // fly straight until the player moves the mouse or presses a key
  }
  restart() { if (this.state !== 'start') this.newRun(); }
  endCutscene() {                       // the film goes on behind the result screen
    if (this.state === 'victory') this.state = 'win';
    if (this.state === 'defeat') this.state = 'gameover';
  }
  togglePause() {
    if (this.state === 'playing') this.state = 'paused';
    else if (this.state === 'paused') this.state = 'playing';
  }

  // Everything back to the beginning, without reloading the page.
  newRun() {
    this.state = 'playing';
    this.lives = GAME.lives;
    this.score = 0;                     // asteroids destroyed by the laser (G6)
    this.tiesShot = 0;                  // counted apart: the score is asteroids only
    this.invulnerableTime = 0;          // seconds of protection left
    mouse.active = false;
    this.ship.reset();
    this.squad.reset();
    this.planet.reset();
    this.destroyers.reset();
    this.battle.reset();
    this.asteroids.reset();
    this.ties.reset();
    this.squad.victims.forEach((victim, i) => this.ties.add(this.ship, victim.ship, 4 * i));   // one after the other
    this.laser.reset();
    this.explosions.reset();
    this.cutscenes.reset();
  }

  // Start screen, pause and God mode: the game clock stands still. Only the game stops, the page keeps rendering.
  get clockStopped() { return ['start', 'paused', 'god', 'returning'].includes(this.state); }

  // The piece of music that fits to this moment (see sound.js).
  get music() {
    const { film, exploded } = this.cutscenes;
    if (film === 'defeat') return 'defeat';
    if (film === 'victory') return exploded ? 'victory' : 'emergency';     // it begins with the big bang
    return this.distanceLeft() < MUSIC.emergencyFrom ? 'emergency' : 'battle';
  }

  update(dt) {
    if (this.clockStopped) return;
    this.battle.update(dt);                 // only decoration: it goes on during the intro and after the end
    if (this.state === 'intro') {           // the camera flies in: the wings open, but nobody moves yet
      this.ship.idle(dt);
      this.squad.idle(dt);
      return;
    }
    this.explosions.update(dt);             // also after the end, so that the last one can finish
    if (this.cutscenes.active) {            // the run is over: only the film moves now
      this.cutscenes.update(dt);
      if (this.cutscenes.finished) this.endCutscene();
      return;
    }

    this.ship.update(dt);
    this.planet.update(dt, this.charge);
    this.destroyers.update(dt);
    this.asteroids.update(dt);
    this.squad.update(dt, this.ship, this.asteroids.list, this.dangers());
    this.ties.update(dt, this.ship, this.distanceLeft());
    this.checkSquadHit();

    for (const target of this.laser.update(dt, this.ship, this.dangers())) {
      if (this.ties.list.includes(target)) this.tiesShot += 1;
      else this.score += 1;
      this.destroy(target);
    }

    this.invulnerableTime = Math.max(0, this.invulnerableTime - dt);
    if (this.invulnerableTime === 0) this.checkShipHit();
    this.ship.blink(this.invulnerableTime);

    if (this.state === 'playing' && this.distanceLeft() === 0) this.end('victory');
  }

  // Metres left to the sphere around the planet in which the run is won (G2).
  distanceLeft() {
    const toCenter = this.ship.root.position.distanceTo(this.planet.position);
    return Math.max(0, toCenter - PLANET.winFactor * PLANET.radius);
  }

  // How full the weapon of the Death Star is: 0 at the start, 1 on arrival.
  get charge() {
    const wholeWay = PLANET.distance - PLANET.winFactor * PLANET.radius;
    return Math.max(0, 1 - this.distanceLeft() / wholeWay);
  }

  // Everything that can be shot and that can hit the ship.
  dangers() { return [...this.asteroids.list, ...this.ties.list]; }

  destroy(target) {
    const owner = this.ties.list.includes(target) ? this.ties : this.asteroids;
    owner.destroy(target);
    this.explosions.add(target.position, target.radius);
    sound.explosion(target.position.clone().sub(this.ship.root.position));
  }

  // The same tests for the other X-wings. They have one life only.
  checkSquadHit() {
    for (const pilot of this.squad.alive) {
      const { position } = pilot.ship.root;
      const danger = this.dangers().find((d) => d.alive && spheresTouch(position, SHIP.radius, d.position, d.radius));
      const bolt = this.ties.fire.findHit(pilot.ship);
      if (!danger && !bolt) continue;

      if (danger) this.destroy(danger);
      if (bolt) this.ties.fire.remove(bolt);
      this.squad.lose(pilot);
      this.explosions.add(position, 4);
      sound.explosion(position.clone().sub(this.ship.root.position));
    }
  }

  checkShipHit() {
    for (const danger of this.dangers()) {
      if (!danger.alive) continue;
      if (!spheresTouch(this.ship.root.position, SHIP.radius, danger.position, danger.radius)) continue;

      this.destroy(danger);
      this.loseLife();
      return;                           // at most one life per hit: the ship is protected now
    }
    const bolt = this.ties.fire.findHit(this.ship);
    if (bolt) {
      this.explosions.add(bolt.mesh.position, 1);
      this.ties.fire.remove(bolt);
      this.loseLife();
    }
  }

  loseLife() {
    this.lives -= 1;
    this.invulnerableTime = GAME.invulnerableSeconds;
    sound.shipHit();
    if (this.lives === 0) this.end('defeat');
  }

  end(film) {
    this.state = film;
    this.cutscenes.play(film, this.charge);
  }
}
