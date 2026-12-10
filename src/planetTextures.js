import * as THREE from 'three/webgpu';
import { PLANET } from './config.js';
import { makeCanvas, seededRandom } from './textures.js';

const WIDTH = 4096, HEIGHT = 2048;      // equirectangular: 360 x 180 degrees

// Draws the surface of the Death Star: color (grey plates, trench, dish) and lights (windows).
export function drawDeathStar() {
  const random = seededRandom(11);
  const color = makeCanvas(WIDTH, HEIGHT, '#85888c');
  const lights = makeCanvas(WIDTH, HEIGHT, '#000000');

  drawPlates(color, random, 40, 0.9);   // big plates first, smaller ones over them
  drawPlates(color, random, 110, 0.55);
  drawWindows(lights, random);
  drawTrench(color, lights, random);
  drawDish(color, lights);
  return { color: color.canvas, lights: lights.canvas };
}

// Rows of plates. Near the poles one row is a much smaller circle on the sphere, so it gets fewer
// plates: cos(latitude) times as many. Otherwise they would be squeezed together at the poles.
function drawPlates(g, random, rows, coverage) {
  const rowHeight = HEIGHT / rows;
  for (let row = 0; row < rows; row++) {
    const latitude = (0.5 - (row + 0.5) / rows) * Math.PI;
    const count = Math.max(3, Math.round(rows * 1.3 * Math.cos(latitude)));
    const offset = random();
    for (let i = 0; i < count; i++) {
      if (random() > coverage) continue;
      const x = (i + offset) * WIDTH / count, w = WIDTH / count * (0.5 + 0.5 * random());
      const dark = random() < 0.55;
      g.fillStyle = dark ? `rgba(40,43,48,${0.35 * random()})` : `rgba(205,208,212,${0.3 * random()})`;
      fillWrapped(g, x, row * rowHeight, w, rowHeight);
      g.fillStyle = 'rgba(25,27,31,0.4)';
      fillWrapped(g, x, row * rowHeight, w, 2);
      fillWrapped(g, x, row * rowHeight, 2 / Math.max(0.05, Math.cos(latitude)), rowHeight);
    }
  }
}

// What sticks out on the right continues on the left: the picture has no visible edge.
function fillWrapped(g, x, y, w, h) {
  g.fillRect(x, y, w, h);
  if (x + w > WIDTH) g.fillRect(x - WIDTH, y, w, h);
}

function drawWindows(lights, random) {
  for (let i = 0; i < 5200; i++) {
    const y = (Math.asin(2 * random() - 1) / Math.PI + 0.5) * HEIGHT;   // even on the sphere, not on the picture
    const x = random() * WIDTH;
    lights.fillStyle = random() < 0.8 ? '#ffe2a8' : '#bcd8ff';
    lights.globalAlpha = 0.3 + 0.7 * random();
    for (let k = 0; k < 1 + 4 * random(); k++) lights.fillRect(x + 6 * k, y, 2, 2);
  }
  lights.globalAlpha = 1;
}

// The trench around the equator, and two thin lines north and south of it.
function drawTrench(color, lights, random) {
  const y = HEIGHT / 2;
  color.fillStyle = '#1d1f23';
  color.fillRect(0, y - 17, WIDTH, 34);
  color.fillStyle = '#b4b7bb';
  color.fillRect(0, y - 21, WIDTH, 4);
  color.fillRect(0, y + 17, WIDTH, 4);
  for (let i = 0; i < 500; i++) {       // machinery inside the trench
    const grey = 45 + Math.floor(70 * random());
    color.fillStyle = `rgb(${grey},${grey},${grey + 5})`;
    color.fillRect(random() * WIDTH, y - 14 + 20 * random(), 6 + 22 * random(), 3 + 6 * random());
  }
  for (let i = 0; i < 700; i++) {
    lights.fillStyle = random() < 0.7 ? '#ffd58a' : '#ffffff';
    lights.fillRect(random() * WIDTH, y - 12 + 24 * random(), 4, 2);
  }
  color.fillStyle = 'rgba(30,32,36,0.8)';
  for (const offset of [-0.21, 0.21]) color.fillRect(0, y + offset * HEIGHT, WIDTH, 5);
}

// The dish is a circle on the sphere, but not on the picture. So we go the other way round than the
// shader: for each texel compute its direction, and from that its angle to the middle of the dish.
function drawDish(color, lights) {
  const middle = new THREE.Vector3(...PLANET.dish.direction).normalize();
  const image = color.getImageData(0, 0, WIDTH, HEIGHT);
  const lightImage = lights.getImageData(0, 0, WIDTH, HEIGHT);
  const direction = new THREE.Vector3();
  for (let y = 0; y < HEIGHT; y++) {
    const latitude = (0.5 - (y + 0.5) / HEIGHT) * Math.PI;
    if (Math.abs(latitude - Math.asin(middle.y)) > PLANET.dish.angle * 1.1) continue;
    for (let x = 0; x < WIDTH; x++) {
      const longitude = (0.5 - (x + 0.5) / WIDTH) * 2 * Math.PI;         // the inverse of sphericalUV
      direction.set(Math.cos(latitude) * Math.cos(longitude), Math.sin(latitude), Math.cos(latitude) * Math.sin(longitude));
      const d = direction.angleTo(middle) / PLANET.dish.angle;          // 0 = middle, 1 = edge
      if (d > 1.06) continue;

      const i = 4 * (y * WIDTH + x);
      let shade = 0.72;                                                 // inside: a bit darker than the hull
      if (d > 1) shade = 1.35;                                          // bright rim
      else if (d > 0.96 || Math.abs(d - 0.62) < 0.012 || Math.abs(d - 0.34) < 0.012) shade = 0.4;   // rings
      else if (d < 0.1) shade = 0.22;                                   // the hole in the middle
      const smooth = d < 1 ? 0.65 : 0;                                  // fewer plates inside the dish
      for (let c = 0; c < 3; c++) {
        image.data[i + c] = (image.data[i + c] * (1 - smooth) + 136 * smooth) * shade;
        lightImage.data[i + c] *= d < 1 ? 0 : 1;                        // no windows in the dish
      }
    }
  }
  color.putImageData(image, 0, 0);
  lights.putImageData(lightImage, 0, 0);
}
