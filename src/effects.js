import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { EFFECTS } from './config.js';

// Environment mapping: the metal and the glass of the ship reflect the Milky Way.
// For every pixel the GPU mirrors the direction from the camera at the surface and looks up
// the sky picture in that mirrored direction. Rough surfaces use a blurred copy of the sky.
export function reflectSky(object, sky) {
  // The same picture as on the sky, but marked as "look up by direction" instead of by u and v.
  const environment = sky.material.map.clone();
  environment.mapping = THREE.EquirectangularReflectionMapping;

  // The reflection has to be turned like the visible sky. The extra half turn is there because
  // the u of a sphere geometry starts on the other side than the u of an environment map.
  const halfTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const rotation = new THREE.Euler().setFromQuaternion(sky.quaternion.clone().multiply(halfTurn));

  object.traverse((part) => {
    for (const material of [part.material].flat()) {
      if (!material?.isMeshStandardNodeMaterial) continue;       // things that glow reflect nothing
      material.envMap = environment;
      material.envMapRotation.copy(rotation);
      material.envMapIntensity = EFFECTS.reflection;             // the sky is dark, so make it stronger
    }
  });
}

// Bloom: very bright things spread light around them, as in a real camera. Three steps:
//   1. pass:  draw the scene into a texture instead of on the screen
//   2. bloom: take only the pixels brighter than the threshold and blur them
//   3. add the blurred picture to the first one and show it
// The texture can hold values above 1. Lasers, engines and windows have such colours, lit surfaces do not.
export function makePipeline(renderer, scene, camera) {
  const picture = pass(scene, camera).getTextureNode('output');
  const glow = bloom(picture, EFFECTS.glowStrength, EFFECTS.glowRadius, EFFECTS.glowThreshold);
  return new THREE.RenderPipeline(renderer, picture.add(glow));
}

// A colour brighter than 1, for things that glow.
export const glowing = (color, strength) => new THREE.Color(color).multiplyScalar(strength);
