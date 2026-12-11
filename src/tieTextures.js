import * as THREE from 'three/webgpu';
import { colorTexture, dataTexture, makeCanvas, normalMapFromHeight, seededRandom } from './textures.js';

// The pictures of the TIE fighters, drawn on canvases. Each part has a colour map (sRGB)
// and a normal map and a roughness map (numbers, not converted), see textures.js.

export function makeTieMaterials() {
  return { panel: makeMaterial(drawPanel(), 0.3), ball: makeMaterial(drawBall(), 0.4) };
}

function makeMaterial({ color, height, roughness }, metalness) {
  return new THREE.MeshStandardNodeMaterial({
    map: colorTexture(color.canvas),
    normalMap: dataTexture(normalMapFromHeight(height, 3)),
    roughnessMap: dataTexture(roughness.canvas),
    metalness,
  });
}

// The big hexagonal wing: dark solar cells, a grey frame and six grey spokes.
// The round side of a three.js cylinder is cut out of the middle of the picture (planar mapping).
function drawPanel() {
  const size = 1024, middle = size / 2;
  const color = makeCanvas(size, size, '#1d232e');
  const height = makeCanvas(size, size, '#404040');
  const roughness = makeCanvas(size, size, '#505050');      // solar cells are smooth ...

  for (let y = 0; y < size; y += 16) {                      // rows of cells
    fill(color, '#39435a', 0, y, size, 3);
    fill(height, '#707070', 0, y, size, 3);
  }
  const corner = (i, radius) => {                           // the same corners as the 6-sided cylinder
    const angle = i * Math.PI / 3;
    return [middle + radius * Math.cos(angle), middle + radius * Math.sin(angle)];
  };
  for (const [g, style] of [[color, '#a9afb8'], [height, '#ffffff'], [roughness, '#b0b0b0']]) {   // ... the frame is dull
    g.strokeStyle = g.fillStyle = style;
    g.lineWidth = 26;
    for (let i = 0; i < 6; i++) line(g, [middle, middle], corner(i, middle));
    g.lineWidth = 60;
    for (let i = 0; i < 6; i++) line(g, corner(i, middle), corner(i + 1, middle));
    g.beginPath();
    g.arc(middle, middle, 110, 0, 2 * Math.PI);
    g.fill();
  }
  return { color, height, roughness };
}

// The round cabin. The pole of the sphere points forward, so a row of the picture is a ring
// around the window: the top rows are the window, the lines from top to bottom are its spokes.
function drawBall() {
  const width = 1024, rows = 512;
  const random = seededRandom(77);
  const color = makeCanvas(width, rows, '#8d949d');
  const height = makeCanvas(width, rows, '#808080');
  const roughness = makeCanvas(width, rows, '#909090');

  for (let y = 130; y < rows; y += 64) {                    // hull plates
    for (let x = 0; x < width; x += 128) {
      const tone = 125 + 45 * random();
      fill(color, `rgb(${tone},${tone + 4},${tone + 10})`, x + 2, y + 2, 124, 60);
      fill(height, `rgb(${tone},${tone},${tone})`, x + 3, y + 3, 122, 58);
    }
  }
  fill(color, '#0b1018', 0, 0, width, 112);                 // window glass: dark and smooth
  fill(roughness, '#202020', 0, 0, width, 112);
  fill(height, '#303030', 0, 0, width, 112);
  for (const [g, style] of [[color, '#9aa1aa'], [height, '#ffffff'], [roughness, '#a0a0a0']]) {
    fill(g, style, 0, 36, width, 8);                        // inner ring
    fill(g, style, 0, 108, width, 20);                      // outer ring
    for (let i = 0; i < 8; i++) fill(g, style, i * 128 - 8, 36, 16, 76);   // eight spokes
    fill(g, style, width - 8, 36, 8, 76);
  }
  return { color, height, roughness };
}

function line(g, from, to) {
  g.beginPath();
  g.moveTo(...from);
  g.lineTo(...to);
  g.stroke();
}

function fill(g, style, x, y, w, h) {
  g.fillStyle = style;
  g.fillRect(x, y, w, h);
}
