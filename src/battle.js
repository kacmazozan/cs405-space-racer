import * as THREE from 'three/webgpu';
import { BATTLE } from './config.js';
import { glowing } from './effects.js';
import { Ship } from './ship.js';
import { makeTie } from './tieFighters.js';

// The battle around the Star Destroyers. Decoration only: nothing here can hit the player or be hit,
// and no shot may come near the corridor, so that it is never mistaken for a real danger.
//
// Around every destroyer fly some duels: an X-wing on a tilted ellipse with a TIE fighter behind it.
//   the destroyer and the TIE fighter shoot at the X-wing (green) and miss
//   the X-wing shoots at the destroyer (red): a flash where it hits the hull

// Places on a destroyer, in the coordinates of its model (100 units long, see destroyers.js).
const GUNS = [[-5, 8.2, 12], [5, 8.2, 12], [-8, 8.2, 34], [8, 8.2, 34], [-16, 2.2, 30], [16, 2.2, 30], [-7, 1.6, -12], [7, 1.6, -12]];

const green = glowing(0x2bff4a, 4);
const red = glowing(0xff2b2b, 5);
const yellow = glowing(0xffb050, 5);

const random = THREE.MathUtils.randFloat;
const spread = (size) => new THREE.Vector3().randomDirection().multiplyScalar(size);

export class Battle {
  constructor(destroyers) {
    this.group = new THREE.Group();
    this.duels = destroyers.ships.flatMap(({ ship: destroyer }) => BATTLE.orbits.map((orbit) => {
      const xwing = new Ship();
      xwing.aimMark.visible = false;
      const tie = makeTie();
      for (const fighter of [xwing.root, tie]) {
        fighter.scale.setScalar(BATTLE.fighterScale);
        this.group.add(fighter);
      }
      return { destroyer, orbit, xwing, tie };
    }));

    // All bolts are one InstancedMesh, all flashes another one: two draw calls, like the asteroids.
    this.boltMesh = makeInstances(new THREE.BoxGeometry(1, 1, 1));
    this.flashMesh = makeInstances(new THREE.IcosahedronGeometry(1, 2));
    this.group.add(this.boltMesh, this.flashMesh);
    this.reset();
  }

  reset() {
    this.bolts = [];
    this.flashes = [];
    for (const duel of this.duels) {
      duel.angle = random(0, 2 * Math.PI);          // where the X-wing is on its ellipse
      duel.wait = { destroyer: random(0, 1), tie: random(0, 1), xwing: random(0, 1) };   // seconds until the next shot
    }
    this.update(0);
  }

  update(dt) {
    for (const duel of this.duels) {
      const { destroyer, xwing, tie } = duel;
      destroyer.updateMatrixWorld();                // it has moved in this frame: localToWorld needs the new matrix
      duel.angle += BATTLE.turnSpeed * dt;
      xwing.idle(dt);
      place(xwing.root, duel, duel.angle, -1);                         // the nose of the X-wing is at -z
      place(tie, duel, duel.angle - BATTLE.tieBehind, +1);             // the front of the TIE fighter at +z
      this.shoot(duel, dt);
    }
    this.move(dt);
    this.draw();
  }

  shoot({ destroyer, xwing, tie, wait }, dt) {
    const target = xwing.root.position;
    const gun = () => destroyer.localToWorld(new THREE.Vector3(...GUNS[THREE.MathUtils.randInt(0, GUNS.length - 1)]));

    for (const who of Object.keys(wait)) wait[who] -= dt;
    if (wait.destroyer <= 0) {
      this.add(gun(), target.clone().add(spread(random(15, 40))), green, BATTLE.bigBolt);
      wait.destroyer = random(0.15, 0.9);
    }
    if (wait.tie <= 0) {
      this.add(tie.position, target.clone().add(spread(random(8, 18))), green, BATTLE.smallBolt);
      wait.tie = random(0.4, 1.6);
    }
    if (wait.xwing <= 0) {
      this.add(target, gun(), red, BATTLE.smallBolt, true);
      wait.xwing = random(0.4, 1.6);
    }
  }

  // hits: the bolt ends at "to" with a flash. Otherwise it flies past it until the end of its range.
  add(from, to, color, size, hits = false) {
    const direction = to.clone().sub(from).normalize();
    const range = hits ? from.distanceTo(to) : BATTLE.range;
    const end = from.clone().addScaledVector(direction, range);
    if (end.x * Math.sign(from.x) < BATTLE.keepOut) return;            // too close to the corridor: no shot
    if (this.bolts.length === BATTLE.maxInstances) return;
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
    this.bolts.push({ position: from.clone(), direction, rotation, range, flown: 0, color, size: new THREE.Vector3(...size), hits });
  }

  move(dt) {
    for (const bolt of this.bolts) {
      bolt.position.addScaledVector(bolt.direction, BATTLE.boltSpeed * dt);
      bolt.flown += BATTLE.boltSpeed * dt;
      if (bolt.hits && bolt.flown >= bolt.range) this.flashes.push({ position: bolt.position, age: 0 });
    }
    this.bolts = this.bolts.filter((bolt) => bolt.flown < bolt.range);
    for (const flash of this.flashes) flash.age += dt / BATTLE.flashSeconds;
    this.flashes = this.flashes.filter((flash) => flash.age < 1);
  }

  // Write the matrix and the colour of every bolt and flash into the two instanced meshes.
  draw() {
    const still = new THREE.Quaternion();
    write(this.boltMesh, this.bolts, (bolt) => [bolt.position, bolt.rotation, bolt.size, bolt.color]);
    write(this.flashMesh, this.flashes, ({ position, age }) => {
      const size = BATTLE.flashSize * Math.sin(Math.PI * Math.sqrt(age));                // quickly big, slowly small
      return [position, still, new THREE.Vector3(size, size, size), yellow];
    });
  }
}

// A point of the ellipse around the destroyer, in world coordinates.
function orbitPoint({ destroyer, orbit }, angle) {
  return destroyer.localToWorld(new THREE.Vector3(
    orbit.x * Math.cos(angle),
    orbit.y + orbit.tilt * Math.sin(angle),
    orbit.z * Math.sin(angle) * orbit.direction,
  ));
}

// Put a fighter on the ellipse and turn it in its flying direction: towards a point a little further on.
// front: the side of the model that is its front, +1 = +z (what lookAt expects), -1 = -z.
function place(fighter, duel, angle, front) {
  const here = orbitPoint(duel, angle);
  const ahead = orbitPoint(duel, angle + 0.01);
  fighter.position.copy(here);
  fighter.lookAt(front > 0 ? ahead : here.clone().multiplyScalar(2).sub(ahead));
  fighter.rotateZ(BATTLE.bank * duel.orbit.direction);
}

function makeInstances(geometry) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicNodeMaterial(), BATTLE.maxInstances);
  mesh.frustumCulled = false;                       // the instances are everywhere
  for (let i = 0; i < BATTLE.maxInstances; i++) mesh.setColorAt(i, green);
  return mesh;
}

function write(mesh, items, read) {
  const matrix = new THREE.Matrix4();
  items.slice(0, BATTLE.maxInstances).forEach((item, i) => {
    const [position, rotation, size, color] = read(item);
    mesh.setMatrixAt(i, matrix.compose(position, rotation, size));
    mesh.setColorAt(i, color);
  });
  mesh.count = Math.min(items.length, BATTLE.maxInstances);
  mesh.visible = mesh.count > 0;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
}
