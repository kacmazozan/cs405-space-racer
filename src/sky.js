import * as THREE from 'three/webgpu';
import { loadTexture } from './textures.js';

// The sky (T3): a panorama of the Milky Way on the inside of a big sphere.
// The picture is equirectangular: 360 degrees wide, 180 degrees high.
export async function makeSky() {
  const texture = await loadTexture('textures/milkyway.jpg', THREE.SRGBColorSpace);

  const geometry = new THREE.SphereGeometry(5000, 64, 32);
  geometry.scale(-1, 1, 1);             // turn it inside out: we look at it from the inside
  const material = new THREE.MeshBasicNodeMaterial({
    map: texture,
    color: 0x8c8c8c,                    // darken it a little, so that the game stands out
    depthWrite: false,                  // never hides anything ...
    depthTest: false,
  });
  const sky = new THREE.Mesh(geometry, material);
  sky.renderOrder = -1;                 // ... because it is drawn first
  sky.frustumCulled = false;
  sky.rotation.set(0.35, -0.6, 0.3);    // lets the bright band cross the view at an angle
  return sky;
}

// The stars are "infinitely far away": the sphere moves with the camera, so you never get closer.
export function followCamera(sky, camera) {
  sky.position.copy(camera.position);
}
