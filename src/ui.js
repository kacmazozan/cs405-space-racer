import { GAME, SHIP } from './config.js';
import { mouse } from './input.js';

// The HUD (always visible) and the screen for each game state, as normal HTML on top of the canvas.
const hud = document.getElementById('hud');
const screen = document.getElementById('screen');
const message = document.getElementById('message');
const pointer = document.getElementById('pointer');   // a small dot that replaces the mouse arrow

const CONTROLS = `
  <table>
    <tr><td>Mouse / arrow keys</td><td>steer</td></tr>
    <tr><td>W / S</td><td>faster / slower</td></tr>
    <tr><td>Left click / Space</td><td>fire the laser</td></tr>
    <tr><td>C</td><td>cockpit / chase camera</td></tr>
    <tr><td>G</td><td>God mode: free camera</td></tr>
    <tr><td>P</td><td>pause</td></tr>
    <tr><td>M</td><td>sound on / off</td></tr>
    <tr><td>R</td><td>restart</td></tr>
  </table>`;

const result = (game) => `<p>score ${game.score}<br>TIE fighters shot down: ${game.tiesShot}</p>`;

const SCREENS = {
  start: () => `<h1>SPACE RACER</h1>
    <p>Reach the Death Star. Shoot the asteroids or dodge them.<br>
    Watch out for TIE fighters: they shoot and try to crash into you.<br>You have ${GAME.lives} lives.</p>
    ${CONTROLS}<p class="go">press Enter to start</p>`,
  intro: () => '',
  playing: () => '',
  god: () => '',
  returning: () => '',
  paused: () => `<h1>PAUSED</h1>${CONTROLS}<p class="go">press P to continue</p>`,
  gameover: (game) => `<h1>GAME OVER</h1>${result(game)}<p class="go">press R to restart</p>`,
  win: (game) => `<h1>YOU REACHED THE DEATH STAR</h1>${result(game)}<p class="go">press R to play again</p>`,
};

const GOD_HELP = ['', 'GOD MODE, the game is paused', 'drag   look around', 'WASD   fly', 'Q / E  down / up', 'Shift  faster', 'G      back to the game'];

let shownState = null;

export function updateUI(game) {
  const hearts = '♥'.repeat(game.lives) + '♡'.repeat(GAME.lives - game.lives);
  hud.textContent = [
    `lives    ${hearts}`,
    `score    ${game.score}`,
    `TIEs     ${game.tiesShot}`,
    `distance ${game.distanceLeft().toFixed(0)} m`,
    `speed    ${game.ship.speed.toFixed(0)} / ${SHIP.maxSpeed} m/s`,
    ...(game.state === 'god' ? GOD_HELP : []),
  ].join('\n');

  const alone = game.squad.secondsAlone;
  message.hidden = !(game.state === 'playing' && alone > 1 && alone < 5);

  pointer.hidden = game.state !== 'playing' || !mouse.active;
  pointer.style.left = `${(mouse.x + 1) * 50}%`;
  pointer.style.top = `${(1 - mouse.y) * 50}%`;

  if (game.state !== shownState) {      // rebuild the screen only when the state changes
    shownState = game.state;
    screen.innerHTML = SCREENS[game.state](game);
    screen.hidden = screen.innerHTML === '';
    document.body.style.cursor = game.state === 'playing' ? 'none' : '';
  }
}
