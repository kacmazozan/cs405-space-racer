import * as THREE from 'three/webgpu';
import { GAME, PLANET, SHIP } from './config.js';
import { Ship } from './ship.js';
import { AsteroidField } from './asteroids.js';
import { Laser } from './laser.js';
import { Explosions } from './explosions.js';
import { Game } from './game.js';
import { onPress } from './input.js';

// ---- renderer, scene, camera
const renderer = new THREE.WebGPURenderer({ antialias: true });
await renderer.init();                          // asks the browser for the GPU, so we have to wait
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x03040a);
const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 12000);   // fov, aspect, near, far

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
const ship = new Ship();
scene.add(ship.root);

const asteroids = new AsteroidField();
scene.add(asteroids.mesh);

const laser = new Laser();
const explosions = new Explosions();
scene.add(laser.group, explosions.group);

const game = new Game(ship, asteroids, laser, explosions);
onPress('KeyR', () => game.restart());

const planet = new THREE.Mesh(
  new THREE.SphereGeometry(PLANET.radius, 96, 48),
  new THREE.MeshStandardNodeMaterial({ color: 0x3f74b5, roughness: 0.9 }),
);
planet.position.set(0, 0, -PLANET.distance);
scene.add(planet);

scene.add(makeDust(4000));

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

// ---- the game loop: update everything by dt, then draw
const hud = document.getElementById('hud');
const message = document.getElementById('message');
let last = performance.now();

renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);   // seconds since the last frame; at most 0.05
  last = now;

  game.update(dt);

  // Temporary camera, fixed behind the ship. The Bezier chase camera replaces it later.
  camera.position.copy(ship.root.position).add(new THREE.Vector3(0, 3, 11));

  const toWin = ship.root.position.distanceTo(planet.position) - PLANET.winFactor * PLANET.radius;
  const hearts = '♥'.repeat(game.lives) + '♡'.repeat(GAME.lives - game.lives);
  hud.textContent = `lives    ${hearts}\nscore    ${game.score}\nspeed    ${ship.speed.toFixed(0)} / ${SHIP.maxSpeed} m/s\ndistance ${Math.max(0, toWin).toFixed(0)} m`;
  message.textContent = game.state === 'gameover' ? `GAME OVER\nscore ${game.score}\npress R to restart` : '';

  renderer.render(scene, camera);
});

// For debugging in the browser console only.
if (import.meta.env.DEV) window.debug = { game, ship, asteroids, laser, explosions, camera, scene, renderer };
