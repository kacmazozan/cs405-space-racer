import { GAME, SHIP } from './config.js';

// The HUD (always visible) and the screen for each game state, as normal HTML on top of the canvas.
const hud = document.getElementById('hud');
const screen = document.getElementById('screen');

const CONTROLS = `
  <table>
    <tr><td>Arrow keys</td><td>steer</td></tr>
    <tr><td>W / S</td><td>faster / slower</td></tr>
    <tr><td>Space</td><td>fire the laser</td></tr>
    <tr><td>C</td><td>cockpit / chase camera</td></tr>
    <tr><td>P</td><td>pause</td></tr>
    <tr><td>R</td><td>restart</td></tr>
  </table>`;

const SCREENS = {
  start: () => `<h1>SPACE RACER</h1>
    <p>Reach the Death Star. Shoot the asteroids or dodge them.<br>You have ${GAME.lives} lives.</p>
    ${CONTROLS}<p class="go">press Enter to start</p>`,
  intro: () => '',
  playing: () => '',
  paused: () => `<h1>PAUSED</h1>${CONTROLS}<p class="go">press P to continue</p>`,
  gameover: (game) => `<h1>GAME OVER</h1><p>score ${game.score}</p><p class="go">press R to restart</p>`,
  win: (game) => `<h1>YOU REACHED THE DEATH STAR</h1><p>score ${game.score}</p><p class="go">press R to play again</p>`,
};

let shownState = null;

export function updateUI(game) {
  const hearts = '♥'.repeat(game.lives) + '♡'.repeat(GAME.lives - game.lives);
  hud.textContent = [
    `lives    ${hearts}`,
    `score    ${game.score}`,
    `distance ${game.distanceLeft().toFixed(0)} m`,
    `speed    ${game.ship.speed.toFixed(0)} / ${SHIP.maxSpeed} m/s`,
  ].join('\n');

  if (game.state !== shownState) {      // rebuild the screen only when the state changes
    shownState = game.state;
    screen.innerHTML = SCREENS[game.state](game);
    screen.hidden = screen.innerHTML === '';
  }
}
