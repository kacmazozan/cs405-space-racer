import * as THREE from 'three/webgpu';
import { colorTexture, dataTexture, makeCanvas, normalMapFromHeight, seededRandom } from './textures.js';

// The materials of the ship. Every picture is drawn here on a 2D canvas.
//
// A painted surface uses three pictures of the same size:
//   color      what colour it is                         -> map           (sRGB)
//   height     what is raised and what is engraved       -> normalMap     (linear)
//   roughness  white = dull, dark = shiny                -> roughnessMap  (linear)

const RED = '#8f2418';
const SIZE = 1024;

export function makeShipMaterials() {
  return {
    fuselage: surface(1, drawFuselage, { flatShading: true }),
    wing: surface(2, drawWing),
    engine: surface(3, drawEngine),
    backPlate: surface(4, drawBackPlate),
    canopy: canopyMaterial(),
    droidBody: new THREE.MeshStandardNodeMaterial({ map: colorTexture(drawDroidBody()), roughness: 0.4 }),
    droidHead: droidHeadMaterial(),
  };
}

// ---- painted metal: hull, wings, engines

function surface(seed, draw, options = {}) {
  const layers = {
    color: makeCanvas(SIZE, SIZE, '#b9b7b0'),
    height: makeCanvas(SIZE, SIZE, '#808080'),
    roughness: makeCanvas(SIZE, SIZE, '#8c8c8c'),
  };
  draw(layers, seededRandom(seed));
  return new THREE.MeshStandardNodeMaterial({
    map: colorTexture(layers.color.canvas),
    normalMap: dataTexture(normalMapFromHeight(layers.height, 2.5)),
    roughnessMap: dataTexture(layers.roughness.canvas),
    metalness: 0.25,
    ...options,
  });
}

// Cut the rectangle into smaller and smaller panels; each gets its own grey and an engraved edge.
function drawPanels(layers, random, x, y, w, h, smallest) {
  const longSide = Math.max(w, h);
  if (longSide > smallest * 2 || (longSide > smallest && random() < 0.6)) {
    const cut = 0.35 + 0.3 * random();
    if (w > h) {
      drawPanels(layers, random, x, y, w * cut, h, smallest);
      drawPanels(layers, random, x + w * cut, y, w * (1 - cut), h, smallest);
    } else {
      drawPanels(layers, random, x, y, w, h * cut, smallest);
      drawPanels(layers, random, x, y + h * cut, w, h * (1 - cut), smallest);
    }
    return;
  }
  const { color, height, roughness } = layers;
  color.fillStyle = `rgba(${random() < 0.5 ? '255,252,240' : '60,64,72'}, ${0.16 * random()})`;
  color.fillRect(x, y, w, h);
  roughness.fillStyle = `rgba(255,255,255,${0.3 * random()})`;
  roughness.fillRect(x, y, w, h);
  outline(color, x, y, w, h, 'rgba(45,45,48,0.75)', 2);
  outline(height, x, y, w, h, '#202020', 4);
}

function outline(g, x, y, w, h, style, lineWidth) {
  g.strokeStyle = style;
  g.lineWidth = lineWidth;
  g.strokeRect(x, y, w, h);
}

// Red paint with chipped spots. It goes over the panels, so their lines still show through.
function drawRed(layers, random, x, y, w, h) {
  const { color, roughness } = layers;
  color.globalAlpha = 0.88;
  color.fillStyle = RED;
  color.fillRect(x, y, w, h);
  color.globalAlpha = 1;
  roughness.fillStyle = 'rgba(255,255,255,0.25)';
  roughness.fillRect(x, y, w, h);
  for (let i = 0; i < w * h / 900; i++) {
    const edge = random() < 0.6 ? Math.round(random()) : random();   // most chips are at the edges
    color.fillStyle = '#b9b7b0';
    color.fillRect(x + edge * w - 3, y + random() * h, 2 + 6 * random(), 2 + 8 * random());
  }
}

// Dirt: thin dark streaks in flight direction (vertical in every picture) and burn marks.
function drawWear(layers, random, burns) {
  const { color, roughness } = layers;
  for (let i = 0; i < 260; i++) {
    const x = random() * SIZE, y = random() * SIZE, length = 40 + 220 * random();
    const fade = color.createLinearGradient(0, y, 0, y + length);
    fade.addColorStop(0, `rgba(40,34,28,${0.05 + 0.2 * random()})`);
    fade.addColorStop(1, 'rgba(40,34,28,0)');
    color.fillStyle = fade;
    color.fillRect(x, y, 1 + 5 * random(), length);
  }
  for (let i = 0; i < burns; i++) {
    const x = random() * SIZE, y = random() * SIZE, r = 14 + 34 * random();
    for (const [g, dark] of [[color, 'rgba(18,15,13,0.75)'], [roughness, 'rgba(255,255,255,0.9)']]) {
      const spot = g.createRadialGradient(x, y, 0, x, y, r);
      spot.addColorStop(0, dark);
      spot.addColorStop(1, dark.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = spot;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  }
}

// Wrapped around the fuselage: left and right edge of the picture = top of the ship,
// 1/4 and 3/4 = its sides, top of the picture = the nose.
function drawFuselage(layers, random) {
  for (let i = 0; i < 8; i++) drawPanels(layers, random, i * SIZE / 8, 0, SIZE / 8, SIZE, 150);
  for (const side of [0.25, 0.75]) drawRed(layers, random, (side - 0.035) * SIZE, 0.1 * SIZE, 0.07 * SIZE, 0.62 * SIZE);
  drawRed(layers, random, 0, 0.1 * SIZE, SIZE, 0.035 * SIZE);       // a ring behind the nose
  drawWear(layers, random, 7);
}

// Left edge = the hinge, right edge = the wing tip, top = front of the wing.
function drawWing(layers, random) {
  drawPanels(layers, random, 0, 0, SIZE, SIZE, 190);
  drawRed(layers, random, 0.6 * SIZE, 0, 0.11 * SIZE, SIZE);
  for (let i = 0; i < 5; i++) drawRed(layers, random, (0.76 + 0.035 * i) * SIZE, 0.12 * SIZE, 0.018 * SIZE, 0.3 * SIZE);
  drawWear(layers, random, 9);
}

function drawEngine(layers, random) {
  drawPanels(layers, random, 0, 0, SIZE, SIZE, 200);
  drawRed(layers, random, 0, 0.06 * SIZE, SIZE, 0.09 * SIZE);
  const { color, height } = layers;
  for (let i = 0; i < 40; i++) {                                    // cooling slots near the back
    color.fillStyle = '#2a2b2e';
    color.fillRect((i + 0.2) * SIZE / 40, 0.72 * SIZE, 0.5 * SIZE / 40, 0.16 * SIZE);
    height.fillStyle = '#000';
    height.fillRect((i + 0.2) * SIZE / 40, 0.72 * SIZE, 0.5 * SIZE / 40, 0.16 * SIZE);
  }
  drawWear(layers, random, 5);
}

// The back of the fuselage, the part you see most: machinery around a round hatch.
function drawBackPlate(layers, random) {
  const { color, height, roughness } = layers;
  color.fillStyle = '#4a4c50';
  color.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 130; i++) {                                   // small boxes of different heights
    const x = random() * SIZE, y = random() * SIZE, w = 30 + 130 * random(), h = 20 + 80 * random();
    const grey = Math.floor(45 + 75 * random());
    color.fillStyle = `rgb(${grey},${grey},${grey + 4})`;
    color.fillRect(x, y, w, h);
    const level = Math.floor(60 + 190 * random());
    height.fillStyle = `rgb(${level},${level},${level})`;
    height.fillRect(x, y, w, h);
    outline(color, x, y, w, h, 'rgba(15,15,18,0.8)', 3);
  }
  const ring = (g, radius, style, lineWidth) => {
    g.strokeStyle = style;
    g.lineWidth = lineWidth;
    g.beginPath();
    g.arc(SIZE / 2, SIZE / 2, radius, 0, 2 * Math.PI);
    g.stroke();
  };
  color.fillStyle = '#2b2d31';
  color.beginPath();
  color.arc(SIZE / 2, SIZE / 2, 190, 0, 2 * Math.PI);
  color.fill();
  ring(color, 200, '#8d8f92', 26);
  ring(height, 200, '#fff', 26);
  ring(color, 110, RED, 14);
  ring(height, 110, '#d0d0d0', 14);
  for (let i = 0; i < 12; i++) {                                    // bolts
    const a = i * Math.PI / 6;
    color.fillStyle = '#1b1c1f';
    color.beginPath();
    color.arc(SIZE / 2 + 200 * Math.cos(a), SIZE / 2 + 200 * Math.sin(a), 7, 0, 2 * Math.PI);
    color.fill();
  }
  roughness.fillStyle = '#a0a0a0';
  roughness.fillRect(0, 0, SIZE, SIZE);
}

// ---- canopy: dark glass with a frame. The glass is smooth, the frame is dull (T6: roughness map).

function canopyMaterial() {
  const color = makeCanvas(512, 512, '#8ba3c0');
  const roughness = makeCanvas(512, 512, '#141414');
  for (const [g, style] of [[color, '#77777a'], [roughness, '#b0b0b0']]) {
    g.fillStyle = style;
    for (const u of [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1]) g.fillRect(u * 512 - 5, 0, 10, 512);  // front to back
    for (const v of [0.2, 0.42, 0.66]) g.fillRect(0, v * 512 - 5, 512, 10);                                    // across
    g.fillRect(0, 0, 512, 40);
    g.fillRect(0, 472, 512, 40);
  }
  return new THREE.MeshStandardNodeMaterial({
    map: colorTexture(color.canvas), roughnessMap: dataTexture(roughness.canvas),
    metalness: 0.95,                    // like mirrored glass: its colour comes from what it reflects
  });
}

// ---- the droid

const DROID_BLUE = '#1c45a0';

// Around the body: the middle of the picture = front, left and right edge = back.
function drawDroidBody() {
  const g = makeCanvas(1024, 256, '#e4e6e8');
  g.fillStyle = DROID_BLUE;
  g.fillRect(0, 0, 1024, 26);
  for (let i = 0; i < 8; i++) {
    const x = i * 128;
    g.fillStyle = i % 2 ? DROID_BLUE : '#c3c8cd';
    g.fillRect(x + 30, 60, 68, 60);
    g.fillStyle = i % 2 ? '#c3c8cd' : DROID_BLUE;
    g.fillRect(x + 30, 140, 68, 34);
    outline(g, x + 30, 60, 68, 60, '#6b7076', 3);
    outline(g, x + 30, 140, 68, 34, '#6b7076', 3);
    g.fillStyle = '#8d9399';
    g.fillRect(x - 2, 26, 4, 230);
  }
  return g.canvas;
}

// Around the dome: 3/4 of the width = front, 1/4 = back; top of the picture = top of the head.
function droidHeadMaterial() {
  const color = makeCanvas(1024, 512, '#b4bac1');
  const emissive = makeCanvas(1024, 512, '#000000');     // what shines by itself (T6: emissive map)
  const roughness = makeCanvas(1024, 512, '#505050');

  color.fillStyle = DROID_BLUE;
  color.fillRect(0, 462, 1024, 34);                      // the band at the bottom
  color.fillRect(0, 60, 1024, 22);                       // a ring near the top
  for (let i = 0; i < 12; i++) {                         // panels all the way round
    const x = i * 1024 / 12 + 10;
    color.fillStyle = i % 3 === 2 ? '#d9dde1' : DROID_BLUE;
    color.fillRect(x, 130, 62, 150);
    outline(color, x, 130, 62, 150, '#5d636a', 4);
    color.fillStyle = i % 2 ? DROID_BLUE : '#8f959c';
    color.fillRect(x, 330, 62, 80);
    outline(color, x, 330, 62, 80, '#5d636a', 4);
  }
  const disc = (g, u, y, radius, style) => {
    g.fillStyle = style;
    g.beginPath();
    g.ellipse(u * 1024, y, radius, radius * 1.1, 0, 0, 2 * Math.PI);
    g.fill();
  };
  color.fillStyle = DROID_BLUE;
  color.fillRect(0.75 * 1024 - 62, 120, 124, 300);       // the face: a blue plate with the black eye
  disc(color, 0.75, 250, 44, '#c9ced4');
  disc(color, 0.75, 250, 34, '#05070a');
  disc(roughness, 0.75, 250, 34, '#0c0c0c');
  for (const [u, y, style] of [[0.75, 375, '#ff2a1a'], [0.25, 370, '#39a0ff'], [0.31, 370, '#ffd23a'], [0.19, 370, '#ff2a1a']]) {
    disc(color, u, y, 17, '#101010');
    disc(color, u, y, 12, style);
    disc(emissive, u, y, 12, style);
  }
  return new THREE.MeshStandardNodeMaterial({
    map: colorTexture(color.canvas),
    roughnessMap: dataTexture(roughness.canvas),
    emissiveMap: colorTexture(emissive.canvas), emissive: 0xffffff, emissiveIntensity: 2.5,
    metalness: 0.85,
  });
}
