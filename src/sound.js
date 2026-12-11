// Sound effects and music with the Web Audio API of the browser. The four sounds are mixed from real
// recordings (see README): an elephant and a car on a wet road, a metal spring, an explosion.

import { MUSIC } from './config.js';

const FILES = {
  laser: 'sounds/laser.mp3',
  tieLaser: 'sounds/tie-laser.mp3',
  tieFlyby: 'sounds/tie-flyby.mp3',
  explosion: 'sounds/explosion.mp3',
  superlaser: 'sounds/superlaser.mp3',
  // music: first the Intro once, then the Loop again and again. A piece can also have only one of them.
  battleIntro: 'music/battle-intro.ogg',
  battleLoop: 'music/battle-loop.ogg',
  emergencyLoop: 'music/emergency-loop.ogg',
  victoryIntro: 'music/victory.mp3',
  defeatIntro: 'music/defeat.mp3',
};
const VOLUME = 0.6;

let context = null;                     // the browser allows sound only after the first key or click
let output = null;
let muted = false;
const buffers = {};                     // the decoded sounds, ready to play

function start() {
  if (context) return;
  context = new AudioContext();
  // Master volume, then a compressor: many sounds at once are turned down instead of crackling.
  output = context.createGain();
  output.gain.value = muted ? 0 : VOLUME;
  output.connect(context.createDynamicsCompressor()).connect(context.destination);
  for (const name of Object.keys(FILES)) load(name);
}
addEventListener('keydown', start);
addEventListener('pointerdown', start);

async function load(name) {
  const response = await fetch(FILES[name]);
  buffers[name] = await context.decodeAudioData(await response.arrayBuffer());
}

export function toggleMute() {
  muted = !muted;
  if (output) output.gain.value = muted ? 0 : VOLUME;
}

// The game clock stands still (pause, God mode): freeze the running sounds too.
export function freeze(frozen) {
  if (!context) return;
  if (frozen && context.state === 'running') context.suspend();
  if (!frozen && context.state === 'suspended') context.resume();
}

// offset = from the ship to the source of the sound: far away is quieter, left is in the left ear.
export const laser = (offset) => play('laser', { volume: 0.45, pitch: vary(), offset });
export const enemyLaser = (offset) => play('tieLaser', { volume: 1, pitch: vary(), offset });
export const explosion = (offset) => play('explosion', { volume: 1, pitch: vary(), offset });
export const shipHit = () => play('explosion', { volume: 1.3, pitch: 0.75 });      // slower = deeper
export const planetExplosion = () => play('explosion', { volume: 1.6, pitch: 0.45 });
export const superlaser = () => play('superlaser', { volume: 1.3 });   // charges, then fires (CUTSCENE.chargeSound)
export const tieFlyby = (offset) => play('tieFlyby', { volume: 1.2, offset });

// A little faster or slower each time, so that the same sound does not get boring.
const vary = () => 0.94 + 0.12 * Math.random();

function play(name, { volume, pitch = 1, offset = null }) {
  if (!buffers[name] || context.state !== 'running') return;
  const source = context.createBufferSource();
  source.buffer = buffers[name];
  source.playbackRate.value = pitch;

  const gain = context.createGain();
  gain.gain.value = offset ? volume / (1 + offset.length() / 150) : volume;
  const pan = context.createStereoPanner();
  pan.pan.value = offset ? Math.max(-0.8, Math.min(0.8, offset.x / 40)) : 0;

  source.connect(gain).connect(pan).connect(output);
  source.start();
}

// ---- music

let music = null;                       // what plays now: { piece, gain, sources }

// piece: 'battle', 'emergency', 'victory', 'defeat' or null (silence). Called in every frame: does something only when the piece changes.
export function playMusic(piece) {
  if (!context || piece === (music?.piece ?? null)) return;
  const parts = [`${piece}Intro`, `${piece}Loop`].filter((name) => FILES[name]);
  if (!parts.every((name) => buffers[name])) return;      // still loading

  const now = context.currentTime;
  if (music) {                          // the old piece gets quieter while the new one gets louder
    fade(music.gain, 0);
    for (const source of music.sources) source.stop(now + MUSIC.fadeSeconds);
  }
  music = null;
  if (!piece) return;

  const gain = context.createGain();
  gain.gain.value = 0;
  gain.connect(output);
  fade(gain, MUSIC.volume[piece]);
  let startTime = now;
  const sources = parts.map((name) => {
    const source = context.createBufferSource();
    source.buffer = buffers[name];
    source.loop = name.endsWith('Loop');
    source.connect(gain);
    source.start(startTime);
    startTime += source.buffer.duration;     // the loop starts exactly when the intro ends
    return source;
  });
  music = { piece, gain, sources };
}

function fade(node, volume) {
  const now = context.currentTime;
  node.gain.cancelScheduledValues(now);
  node.gain.setValueAtTime(node.gain.value, now);
  node.gain.linearRampToValueAtTime(volume, now + MUSIC.fadeSeconds);
}
