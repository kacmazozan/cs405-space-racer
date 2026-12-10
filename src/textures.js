import * as THREE from 'three/webgpu';

// Helpers for textures. The pictures of the ship are drawn in shipTextures.js, others are image files.

export function makeCanvas(width, height, color) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, width, height);
  return g;                             // g.canvas is the canvas itself
}

// A picture that holds COLOURS. Pictures are stored in sRGB; the lighting needs linear values,
// so the GPU has to convert them when it reads the texture (T1).
export function colorTexture(image) {
  return setUp(new THREE.CanvasTexture(image), THREE.SRGBColorSpace);
}

// A picture that holds NUMBERS (normals, roughness): they must be read exactly as they are stored.
export function dataTexture(image) {
  return setUp(new THREE.CanvasTexture(image), THREE.NoColorSpace);
}

// An image file from the public folder. Use SRGBColorSpace for colours, NoColorSpace for numbers.
export async function loadTexture(url, colorSpace) {
  return setUp(await new THREE.TextureLoader().loadAsync(url), colorSpace);
}

function setUp(texture, colorSpace) {
  texture.colorSpace = colorSpace;
  texture.generateMipmaps = true;                       // smaller copies for far-away surfaces (T5)
  texture.minFilter = THREE.LinearMipmapLinearFilter;   // blend between the two nearest mip levels
  texture.anisotropy = 8;                               // sharper on surfaces seen at a flat angle
  return texture;
}

// Turn a height picture (white = high, black = low) into a normal map (T4).
// Where the height changes, the normal leans away from the higher side.
export function normalMapFromHeight(g, strength) {
  const { width, height } = g.canvas;
  const source = g.getImageData(0, 0, width, height).data;
  const out = makeCanvas(width, height, '#8080ff');
  const image = out.createImageData(width, height);
  // the height at (x, y), 0 ... 1; beyond the edge we continue on the other side
  const h = (x, y) => source[4 * (((y + height) % height) * width + ((x + width) % width))] / 255;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = (h(x - 1, y) - h(x + 1, y)) * strength;
      const ny = (h(x, y + 1) - h(x, y - 1)) * strength;   // canvas y goes down, texture v goes up
      const length = Math.hypot(nx, ny, 1);
      const i = 4 * (y * width + x);
      image.data[i] = (nx / length * 0.5 + 0.5) * 255;     // -1 ... 1 is stored as 0 ... 255
      image.data[i + 1] = (ny / length * 0.5 + 0.5) * 255;
      image.data[i + 2] = (1 / length * 0.5 + 0.5) * 255;
      image.data[i + 3] = 255;
    }
  }
  out.putImageData(image, 0, 0);
  return out.canvas;
}

// Random numbers that are the same on every run (mulberry32, as in the Week 9 lib.js),
// so the ship always looks the same.
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
