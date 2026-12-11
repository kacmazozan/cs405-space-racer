import * as THREE from 'three/webgpu';
import { color, normalView, positionViewDirection } from 'three/tsl';
import { ALDERAAN } from './config.js';
import { colorTexture, makeCanvas, seededRandom } from './textures.js';

// The peaceful planet that the Death Star destroys when the player loses. Only visible in that cutscene.
export function makeAlderaan() {
  const material = new THREE.MeshStandardNodeMaterial({ map: colorTexture(drawPlanet(1024, 512)), roughness: 0.85 });
  // The air: at the edge the surface turns away from the camera (the dot product gets 0) and looks blue.
  material.emissiveNode = color(0x3f86ff).mul(normalView.dot(positionViewDirection).clamp(0, 1).oneMinus().pow(3)).mul(0.7);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(ALDERAAN.radius, 96, 48), material);
  mesh.visible = false;
  return mesh;
}

// Oceans, land, ice and clouds from noise. The noise is read at the 3D direction of every texel,
// so the picture has no seam and is not squeezed at the poles.
function drawPlanet(width, height) {
  const land = makeNoise(7), clouds = makeNoise(23);
  const g = makeCanvas(width, height, '#000');
  const image = g.createImageData(width, height);
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const step = THREE.MathUtils.smoothstep;

  for (let y = 0; y < height; y++) {
    const latitude = Math.PI * (0.5 - (y + 0.5) / height);
    for (let x = 0; x < width; x++) {
      const longitude = 2 * Math.PI * x / width;
      const dx = Math.cos(latitude) * Math.cos(longitude), dy = Math.sin(latitude), dz = Math.cos(latitude) * Math.sin(longitude);

      const h = land(dx * 2, dy * 2, dz * 2);
      let c = mix([10, 40, 96], [34, 104, 150], step(h, 0.3, 0.52));                       // deep to shallow water
      if (h > 0.52) c = mix([66, 104, 52], [128, 112, 78], step(h, 0.54, 0.68));           // green land, brown mountains
      c = mix(c, [236, 242, 248], step(Math.abs(dy) + 0.15 * h, 0.9, 0.97));               // ice at the poles
      c = mix(c, [255, 255, 255], 0.9 * step(clouds(dx * 3, dy * 5, dz * 3), 0.52, 0.7));
      const i = 4 * (y * width + x);
      image.data.set([...c, 255], i);
    }
  }
  g.putImageData(image, 0, 0);
  return g.canvas;
}

// Value noise: random numbers on a grid, blended smoothly in between; five layers, each finer and weaker.
function makeNoise(seed) {
  const random = seededRandom(seed);
  const values = Float32Array.from({ length: 4096 }, random);
  const at = (x, y, z) => values[((x & 15) << 8) | ((y & 15) << 4) | (z & 15)];            // a grid of 16 x 16 x 16
  const smooth = (t) => t * t * (3 - 2 * t);
  const lerp = THREE.MathUtils.lerp;

  const layer = (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const u = smooth(x - i), v = smooth(y - j), w = smooth(z - k);
    const side = (kk) => lerp(
      lerp(at(i, j, kk), at(i + 1, j, kk), u),
      lerp(at(i, j + 1, kk), at(i + 1, j + 1, kk), u), v);
    return lerp(side(k), side(k + 1), w);
  };
  return (x, y, z) => {
    let sum = 0;
    for (let n = 0; n < 5; n++) sum += layer(x * 2 ** n + 5.3 * n, y * 2 ** n, z * 2 ** n) / 2 ** (n + 1);
    return sum / 0.96875;               // 1/2 + 1/4 + ... + 1/32
  };
}
