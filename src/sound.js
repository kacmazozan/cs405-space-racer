// Sound effects, made by the Web Audio API of the browser. There are no sound files: every sound is
// built from oscillators (a tone) and noise (random numbers), shaped by filters and volume curves.

let context = null;                     // the browser allows sound only after the first key or click
let output = null;
let muted = false;

function start() {
  if (context) return;
  context = new AudioContext();
  output = makeOutput(context);
}
addEventListener('keydown', start);
addEventListener('pointerdown', start);

export function toggleMute() {
  muted = !muted;
  if (output) output.gain.value = muted ? 0 : 0.5;
}

// The game clock stands still (pause, God mode): freeze the running sounds too.
export function freeze(frozen) {
  if (!context) return;
  if (frozen && context.state === 'running') context.suspend();
  if (!frozen && context.state === 'suspended') context.resume();
}

// offset = from the ship to the source of the sound: far away is quieter, left is in the left ear.
export const laser = () => play(laserSound, null, 0.7);
export const enemyLaser = (offset) => play(enemyLaserSound, offset, 0.9);
export const explosion = (offset) => play(explosionSound, offset, 1);
export const shipHit = () => play(shipHitSound, null, 1);
export const tieScream = (offset) => play(tieScreamSound, offset, 1);

function play(sound, offset, volume) {
  if (!context || muted || context.state !== 'running') return;
  const gain = context.createGain();
  const pan = context.createStereoPanner();
  gain.gain.value = offset ? volume / (1 + offset.length() / 120) : volume;
  pan.pan.value = offset ? Math.max(-0.8, Math.min(0.8, offset.x / 40)) : 0;
  gain.connect(pan).connect(output);
  sound(context, gain, context.currentTime);
}

// Master volume, then a compressor: many sounds at once are turned down instead of crackling.
export function makeOutput(ctx) {
  const volume = ctx.createGain();
  volume.gain.value = 0.5;
  volume.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  return volume;
}

// ---- building blocks. Each one starts at time t and stops by itself.

// A tone whose pitch glides through the points [seconds, hertz].
function tone(ctx, out, t, type, pitch, seconds) {
  const oscillator = ctx.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(pitch[0][1], t);
  for (const [at, hertz] of pitch.slice(1)) oscillator.frequency.exponentialRampToValueAtTime(hertz, t + at);
  oscillator.connect(out);
  oscillator.start(t);
  oscillator.stop(t + seconds);
  return oscillator;
}

function noise(ctx, out, t, seconds) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(out);
  source.start(t);
}

// A volume curve through the points [seconds, volume].
function envelope(ctx, out, t, points) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(points[0][1], t);
  for (const [at, volume] of points.slice(1)) gain.gain.linearRampToValueAtTime(volume, t + at);
  gain.connect(out);
  return gain;
}

function filter(ctx, out, type, hertz, q) {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = hertz;
  node.Q.value = q;
  node.connect(out);
  return node;
}

// ---- the sounds

// "Pew": the pitch falls very fast.
export function laserSound(ctx, out, t) {
  const volume = envelope(ctx, out, t, [[0, 0], [0.005, 0.5], [0.08, 0.3], [0.22, 0]]);
  tone(ctx, volume, t, 'sawtooth', [[0, 1900], [0.07, 620], [0.22, 170]], 0.22);
  tone(ctx, volume, t, 'square', [[0, 950], [0.07, 310], [0.22, 85]], 0.22);
}

// The same idea, deeper and rougher.
export function enemyLaserSound(ctx, out, t) {
  const volume = envelope(ctx, out, t, [[0, 0], [0.005, 0.6], [0.12, 0.35], [0.3, 0]]);
  const band = filter(ctx, volume, 'bandpass', 900, 0.8);
  tone(ctx, band, t, 'square', [[0, 1300], [0.1, 420], [0.3, 110]], 0.3);
  tone(ctx, band, t, 'sawtooth', [[0, 1340], [0.1, 450], [0.3, 100]], 0.3);
}

// Noise that gets duller and fades, plus a deep thump.
export function explosionSound(ctx, out, t) {
  const rumble = envelope(ctx, out, t, [[0, 0], [0.01, 1], [0.25, 0.5], [1.3, 0]]);
  const low = filter(ctx, rumble, 'lowpass', 2500, 0.7);
  low.frequency.setValueAtTime(2500, t);
  low.frequency.exponentialRampToValueAtTime(90, t + 1.2);
  noise(ctx, low, t, 1.3);
  const thump = envelope(ctx, out, t, [[0, 0], [0.01, 0.9], [0.5, 0]]);
  tone(ctx, thump, t, 'sine', [[0, 120], [0.5, 32]], 0.5);
}

// Our own ship is hit: an explosion and two alarm beeps.
export function shipHitSound(ctx, out, t) {
  explosionSound(ctx, out, t);
  for (const at of [0.35, 0.65]) {
    const beep = envelope(ctx, out, t + at, [[0, 0], [0.01, 0.25], [0.16, 0.25], [0.2, 0]]);
    tone(ctx, beep, t + at, 'square', [[0, 620], [0.2, 600]], 0.2);
  }
}

// The howl of a TIE fighter that flies past. Several slightly different rough tones and wind noise go
// through narrow filters, which gives them a voice. The pitch falls when it has passed (Doppler effect).
export function tieScreamSound(ctx, out, t) {
  const seconds = 2.4, passing = 1.3;
  const volume = envelope(ctx, out, t, [[0, 0], [0.5, 0.25], [passing, 0.9], [1.6, 0.6], [seconds, 0]]);
  const voices = [[750, 5, 1], [1250, 7, 0.8], [2300, 6, 0.45]].map(([hertz, q, loud]) => {
    const part = ctx.createGain();
    part.gain.value = loud;
    part.connect(volume);
    return filter(ctx, part, 'bandpass', hertz, q);
  });
  const mix = ctx.createGain();
  for (const voice of voices) mix.connect(voice);

  for (const detune of [0.97, 1, 1.035]) {
    const pitch = [[0, 300], [0.6, 390], [passing, 430], [1.7, 290], [seconds, 230]];
    const voice = tone(ctx, mix, t, 'sawtooth', pitch.map(([at, hertz]) => [at, hertz * detune]), seconds);
    const shake = ctx.createGain();     // a fast trembling of the pitch
    shake.gain.value = 22;
    shake.connect(voice.frequency);
    tone(ctx, shake, t, 'sine', [[0, 27], [seconds, 19]], seconds);
  }
  const wind = ctx.createGain();
  wind.gain.value = 0.7;
  wind.connect(mix);
  noise(ctx, wind, t, seconds);
}
