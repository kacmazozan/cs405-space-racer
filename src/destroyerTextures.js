import * as THREE from 'three/webgpu';
import { colorTexture, dataTexture, makeCanvas, normalMapFromHeight, seededRandom } from './textures.js';

// The pictures of the Star Destroyers, drawn on canvases: one set for the armour of the hull and
// one for the walls of the superstructure. Each set has four maps:
//   map (colours) · emissiveMap (lit windows) · normalMap (relief) · roughnessMap (how shiny)
// The left edge fits the right edge and the top fits the bottom, so a picture can repeat.

const SIZE = 2048;
const grey = (value) => `rgb(${value},${value},${value})`;

export function makeDestroyerMaterials() {
  return { hull: makeMaterial(drawArmour(), 4), wall: makeMaterial(drawWalls(), 4) };
}

function makeMaterial({ color, lights, height, roughness }, relief) {
  const repeat = (texture) => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;   // go on with the same picture outside 0 ... 1
    return texture;
  };
  return new THREE.MeshStandardNodeMaterial({
    map: repeat(colorTexture(color.canvas)),
    emissiveMap: repeat(colorTexture(lights.canvas)), emissive: 0xffffff, emissiveIntensity: 2,
    normalMap: repeat(dataTexture(normalMapFromHeight(height, relief))),
    roughnessMap: repeat(dataTexture(roughness.canvas)), roughness: 1, metalness: 0.25,
  });
}

function makeLayers(color, height) {
  return {
    color: makeCanvas(SIZE, SIZE, color),
    lights: makeCanvas(SIZE, SIZE, '#000000'),
    height: makeCanvas(SIZE, SIZE, height),
    roughness: makeCanvas(SIZE, SIZE, '#b0b0b0'),
  };
}

// Armour plates: cut the square in two, cut the parts again, and so on. Every last part is one plate.
function drawArmour() {
  const layers = makeLayers('#3c4046', '#000000');
  const random = seededRandom(21);

  const cut = (x, y, w, h) => {
    const long = Math.max(w, h);
    if (long > 420 || (long > 70 && random() < 0.8)) {
      const at = 0.3 + 0.4 * random();
      if (w > h) {
        const first = Math.round(w * at);
        cut(x, y, first, h);
        cut(x + first, y, w - first, h);
      } else {
        const first = Math.round(h * at);
        cut(x, y, w, first);
        cut(x, y + first, w, h - first);
      }
    } else drawPlate(layers, random, x, y, w, h);
  };
  cut(0, 0, SIZE, SIZE);
  return layers;
}

function drawPlate({ color, lights, height, roughness }, random, x, y, w, h) {
  const gap = 1;                              // the dark background stays visible between the plates
  const tone = 150 + 50 * random();
  const level = 110 + 110 * random();         // some plates stand out more than others
  fill(color, `rgb(${tone},${tone + 3},${tone + 8})`, x + gap, y + gap, w - 2 * gap, h - 2 * gap);
  fill(height, grey(level), x + gap, y + gap, w - 2 * gap, h - 2 * gap);
  fill(roughness, grey(120 + 110 * random()), x, y, w, h);

  if (w < 24 || h < 24) return;
  const kind = random();
  if (kind < 0.22) {                          // small machine parts
    for (let i = 0; i < w * h / 260; i++) {
      const pw = 4 + 10 * random(), ph = 4 + 10 * random();
      const px = x + 3 + (w - pw - 6) * random(), py = y + 3 + (h - ph - 6) * random();
      const t = 85 + 110 * random();
      fill(color, `rgb(${t},${t + 3},${t + 7})`, px, py, pw, ph);
      fill(height, grey(60 + 195 * random()), px, py, pw, ph);
    }
  } else if (kind < 0.34) {                   // a cooling grille
    for (let gy = y + 5; gy < y + h - 6; gy += 6) {
      fill(color, '#565b62', x + 5, gy, w - 10, 3);
      fill(height, grey(level * 0.45), x + 5, gy, w - 10, 3);
    }
  } else if (kind < 0.6) {                    // rows of windows
    for (let wy = y + 8; wy < y + h - 8; wy += 12) {
      if (random() < 0.5) windowRow(lights, random, x + 6, x + w - 8, wy, 0.6);
    }
  }
}

// Walls: horizontal decks on top of each other, with many windows.
function drawWalls() {
  const layers = makeLayers('#9a9ea4', '#808080');
  const { color, lights, height, roughness } = layers;
  const random = seededRandom(34);
  for (let y = 0; y < SIZE; y += 16) {
    const back = random() < 0.3;              // this deck lies a little further back
    for (let x = 0; x < SIZE;) {
      const w = Math.min(SIZE - x, 20 + 120 * random());
      const tone = (back ? 80 : 135) + 45 * random();
      fill(color, `rgb(${tone},${tone + 3},${tone + 8})`, x, y, w, 15);
      fill(height, grey((back ? 40 : 130) + 70 * random()), x, y, w, 14);
      fill(roughness, grey(130 + 90 * random()), x, y, w, 16);
      x += w;
    }
    fill(color, '#4a4e55', 0, y + 14, SIZE, 2);
    fill(height, '#101010', 0, y + 14, SIZE, 2);
    for (let x = 0; x < SIZE - 220; x += 220) {
      if (random() < 0.6) windowRow(lights, random, x + 60 * random(), x + 200, y + 6, 0.65);
    }
  }
  return layers;
}

function windowRow(lights, random, from, to, y, litPart) {
  for (let x = from; x < to; x += 7) {
    if (random() < litPart) fill(lights, random() < 0.8 ? '#ffe2a6' : '#cfe4ff', x, y, 3, 3);
  }
}

function fill(g, style, x, y, w, h) {
  g.fillStyle = style;
  g.fillRect(x, y, w, h);
}
