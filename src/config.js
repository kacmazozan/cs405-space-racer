// All the numbers of the game in one place. Units: 1 unit = 1 metre, seconds.
// The ship flies along -z, the direction a Three.js camera looks by default.

export const GAME = {
  lives: 3,
  invulnerableSeconds: 2,   // protection after a hit (G5)
};

export const SHIP = {
  radius: 2,          // bounding sphere for collisions; a bit smaller than the wings, so near misses feel fair
  minSpeed: 28,       // above zero: the ship can never stop (G1)
  maxSpeed: 80,
  startSpeed: 45,
  acceleration: 25,   // how fast W / S change the speed, in m/s per second
  steerSpeed: 22,     // sideways and vertical speed, m/s
  keyResponse: 2.8,   // arrow keys: higher = the nose turns faster, lower = softer
  mouseResponse: 5.5, // the same for the mouse; higher, because the camera turns along and slows the ring down
  limitX: 45,         // the ship stays inside this corridor
  limitY: 28,
  wingAngle: 0.28,    // how far each wing opens (radians, 16 degrees)
  wingOpenSeconds: 1.5,
};

export const PLANET = {
  radius: 400,
  distance: 5600,     // from the start point to the planet's centre
  winFactor: 1.5,     // the run is won inside winFactor * radius (G2)
  spin: 0.004,        // turns slowly, radians per second
  startAngle: -0.2,
  dish: {             // the big dish of the Death Star
    direction: [-0.35, 0.42, 0.84],   // from the centre of the planet, towards the player and up
    angle: 0.34,      // its radius as an angle (radians, about 19 degrees)
    depth: 0.07,      // part of the planet's radius
  },
};
// Distance to fly = 5600 - 1.5 * 400 = 5000 m: 63 s at full speed, 179 s at minimum speed.

export const ASTEROIDS = {
  count: 140,
  minRadius: 2,
  maxRadius: 8,
  startGap: 250,      // no asteroids in the first metres, so the player can get used to the controls
  driftingPart: 0.4,  // 40 % of them drift sideways
  maxDrift: 7,        // m/s
  maxSpin: 1.2,       // radians per second
};

export const LASER = {
  speed: 400,         // m/s, faster than the ship
  interval: 0.25,     // seconds between two shots (G4: limited fire rate)
  range: 600,         // a bolt disappears after this distance
  length: 6,
  radius: 1.2,        // thickness of a bolt in the hit test. The cannons are 3 m off centre and the
                      // smallest rock has radius 2: with 1.2 more, no rock straight ahead is missed up to 240 m
  aimDistance: 120,   // the bolts of the four cannons cross this far ahead of the ship
};

export const EXPLOSION = {
  duration: 1.2,      // seconds
  fragments: 12,
};

// Decoration beside the route. The ship stays within limitX and limitY, far away from them.
export const DESTROYERS = {
  length: 500,        // metres
  speed: 6,           // m/s
  ships: [            // turn: around the y axis (0 = flies like the player, PI = towards the player)
    { position: [-330, 60, -900], turn: 0.12, roll: 0.06 },
    { position: [380, -90, -1500], turn: -0.2, roll: -0.05 },
    { position: [-420, -120, -2300], turn: Math.PI - 0.25, roll: 0 },
    { position: [430, 130, -3000], turn: 0.1, roll: 0.08 },
    { position: [-560, 150, -3900], turn: -0.15, roll: -0.04 },
  ],
};

export const CAMERA = {
  introSeconds: 6,
  switchSeconds: 1.4,     // from chase to cockpit or back
  eyeSeconds: 0.6,        // duration of one chase curve: smaller = the camera follows more tightly
  targetSeconds: 0.45,
};

export const GOD = {
  speed: 60,              // m/s
  fastSpeed: 500,         // with Shift
  response: 5,            // higher = the camera reaches its speed sooner
  turnPerPixel: 0.004,    // radians
  returnSeconds: 2.4,
};

export const EFFECTS = {
  reflection: 5,          // strength of the sky in the metal and glass of the ship
  glowStrength: 0.5,
  glowRadius: 0.15,       // 0 ... 1: how far the light spreads
  glowThreshold: 1,       // only pixels brighter than this glow
};

export const TIE = {
  radius: 3.6,
  speed: 40,              // m/s towards the player
  sideSpeed: 16,          // slower than the ship (steerSpeed), so you can outrun its turns
  curveSeconds: 0.6,      // length of one Bezier curve = how often it looks where the ship is
  leadSeconds: 0.7,       // aims where the ship will be after this time
  lockSeconds: 1.4,       // in the last seconds before the crash it only flies straight on
  startDistance: 600,     // appears this far ahead
  firstAfter: 14,         // seconds; before that, two of them hunt the squad (see SQUAD)
  every: 8,
  maxAtOnce: 3,
  boltSpeed: 170,         // m/s: slow enough to see the green bolts coming
  shootEvery: 2.2,        // seconds between two shots of one fighter
  shootFrom: 400,         // shoots when it is nearer than this ...
  shootUntil: 110,        // ... but not from very near: there you only have to dodge the fighter itself
  aimError: 3,            // metres
  howlSeconds: 2,         // the howl starts this long before the fighter reaches the ship
};

// The other X-wings at the start. position: relative to the player. fate: how they will die.
export const SQUAD = [
  { position: [13, -3, -24], fate: 'rock' },
  { position: [-14, 7, -36], fate: 'shot' },
  { position: [21, 8, -48], fate: 'shot' },
  { position: [-25, -5, -58], fate: 'rock' },
];

// They also fire now and then, but always miss.
export const SQUAD_FIRE = {
  waitMin: 0.5,       // seconds between two shots of one ship: random between these two
  waitMax: 1.6,
  spread: 12,         // metres beside the aim point, 120 m ahead
  clearance: 9,       // a shot passes every rock and TIE fighter by at least this many metres
};

export const MUSIC = {
  volume: { battle: 0.9, emergency: 0.7, victory: 0.5, defeat: 0.5 },   // quieter recordings get more
  emergencyFrom: 2000, // metres left to the Death Star when the alarm begins
  fadeSeconds: 2.5,    // one piece fades into the other
};

// The battle around the Star Destroyers: decoration only (see battle.js).
export const BATTLE = {
  orbits: [           // ellipses around a destroyer, in units of its model (1 unit = 5 m)
    { x: 26, z: 62, y: 30, tilt: 5, direction: 1 },     // above it
    { x: 24, z: 48, y: -15, tilt: 3, direction: -1 },   // below it, the other way round
  ],
  turnSpeed: 0.3,     // radians per second: one round takes 21 s
  tieBehind: 0.3,     // the TIE fighter follows this angle behind the X-wing
  fighterScale: 2,    // larger than the real ones, or you would hardly see them from the corridor
  bank: 0.5,          // radians
  boltSpeed: 380,     // m/s
  range: 650,         // metres
  bigBolt: [2, 2, 26],     // width, height, length in metres: the guns of the destroyer
  smallBolt: [1, 1, 12],   // the fighters
  keepOut: 100,       // no shot comes closer to the middle of the route than this
  flashSeconds: 0.4,
  flashSize: 9,       // metres
  maxInstances: 300,
};

// The Death Star collects energy (see superlaser.js). Lengths in metres.
export const SUPERLASER = {
  beams: 8,
  beamsReady: 0.7,    // charge at which all beams have reached the middle
  beamWidth: 4,
  focus: 1.12,        // where the beams meet: this many planet radii from the centre of the planet
  coreMin: 5,         // radius of the ball of energy at charge 0 and 1
  coreMax: 34,
  sparks: 40,
  sparkDistance: 170,
  sparkSeconds: 1.6,
  sparkSize: 3,
};

// ---- the cutscenes at the end of a run (see cutscenes.js)
export const CUTSCENE = {
  seconds: 11,      // then the result screen appears
  hideAfter: 0.25,    // seconds after the start of the explosion: the flash is now larger than the planet
  fireAt: 5,          // defeat: the superlaser fires ...
  chargeSound: 4.64,  // ... this long after the start of its sound: first it charges, then comes the shot
  hitAt: 6.5,         // ... and its beam arrives at Alderaan
  beamWidth: 14,      // metres
};

export const ALDERAAN = {
  radius: 350,
  distance: 3600,     // from the middle of the superlaser
};

export const BIG_EXPLOSION = {
  chunks: 220,
  embers: 350,
  flashGrow: 0.35,    // seconds
  flashFade: 2.2,
  ringSpeed: 1.6,     // planet radii per second
  ringSeconds: 4.5,
};
