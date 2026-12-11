import * as THREE from 'three/webgpu';
import { PLANET } from './config.js';
import { Ship } from './ship.js';
import { Squad } from './squad.js';
import { AsteroidField } from './asteroids.js';
import { Planet } from './planet.js';
import { Destroyers } from './destroyers.js';
import { Battle } from './battle.js';
import { followCamera, makeSky } from './sky.js';
import { TieFighters } from './tieFighters.js';
import { Laser } from './laser.js';
import { Explosions } from './explosions.js';
import { Cutscenes } from './cutscenes.js';
import { Game } from './game.js';
import { onPress } from './input.js';
import { CameraRig } from './cameraRig.js';
import { GodMode } from './godMode.js';
import { makePipeline, reflectSky } from './effects.js';
import { readSteering } from './steering.js';
import { freeze, playMusic, toggleMute } from './sound.js';
import { updateUI } from './ui.js';

// ---- renderer, scene, camera
const renderer = new THREE.WebGPURenderer({ antialias: true });
await renderer.init();                          // asks the browser for the GPU, so we have to wait
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.2, 12000);   // fov, aspect, near, far

function resize() {
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---- light: the star, plus a little ambient light so that dark sides are not pure black
const star = new THREE.DirectionalLight(0xfff1dc, 3);
star.position.set(-1, 0.6, 0.5);                // light comes FROM here; only the direction matters
scene.add(star, new THREE.AmbientLight(0x8090c0, 0.15));

// ---- objects
const sky = await makeSky();
scene.add(sky);

const ship = new Ship();
reflectSky(ship.root, sky);
scene.add(ship.root);
const squad = new Squad();              // uses the same materials, so it reflects the sky too
scene.add(squad.group);

const asteroids = await AsteroidField.load();
scene.add(asteroids.mesh);

const ties = new TieFighters();
scene.add(ties.group, ties.fire.group);

const laser = new Laser();
const explosions = new Explosions();
scene.add(laser.group, explosions.group);

const planet = new Planet();
scene.add(planet.mesh);

const destroyers = new Destroyers();
scene.add(destroyers.group);
const battle = new Battle(destroyers);
scene.add(battle.group);

scene.add(makeDust(4000));

const cutscenes = new Cutscenes(camera, ship, planet, explosions, [asteroids.mesh, ties.group, ties.fire.group, laser.group, squad.group]);
scene.add(cutscenes.group);

const game = new Game(ship, squad, planet, destroyers, battle, asteroids, ties, laser, explosions, cutscenes);
const rig = new CameraRig(camera, ship);
onPress('Enter', () => {
  if (game.state === 'intro') skipIntro();
  else if (cutscenes.active) game.endCutscene();
  else game.start();
});
onPress('KeyC', () => { if (game.state === 'playing') rig.switchView(); });
const god = new GodMode(camera, game);
onPress('KeyG', () => god.toggle());
onPress('KeyM', toggleMute);
onPress('KeyP', () => game.togglePause());
onPress('KeyR', () => {
  if (game.state === 'start') return;
  game.restart();
  rig.snapToChase();
});

function skipIntro() {
  game.endIntro();
  rig.snapToChase();
}

// Small points along the route. Without something passing by, you cannot see that you move.
function makeDust(count) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[3 * i] = (Math.random() - 0.5) * 300;
    positions[3 * i + 1] = (Math.random() - 0.5) * 200;
    positions[3 * i + 2] = -Math.random() * PLANET.distance;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(geometry, new THREE.PointsNodeMaterial({ color: 0x9fb0d0 }));
}

const pipeline = makePipeline(renderer, scene, camera);

// ---- the game loop: update everything by dt, then draw
let last = performance.now();

renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);   // seconds since the last frame; at most 0.05
  last = now;

  if (game.state === 'playing') ship.wanted = readSteering(ship, camera);
  game.update(dt);
  freeze(game.clockStopped);
  if (!game.clockStopped) playMusic(game.music);

  if (god.active) god.update(dt);
  else if (!cutscenes.active) rig.update(game.clockStopped ? 0 : dt);  // after the ship, so that it uses the new position
  ship.aimMark.visible = !god.active && !cutscenes.active;
  if (rig.introFinished) game.endIntro();

  followCamera(sky, camera);
  updateUI(game);

  pipeline.render();                            // draws the scene, then the glow on top
});

// For debugging in the browser console only.
if (import.meta.env.DEV) window.debug = { game, rig, god, pipeline, ship, squad, planet, destroyers, battle, sky, asteroids, ties, laser, explosions, cutscenes, camera, scene, renderer };
