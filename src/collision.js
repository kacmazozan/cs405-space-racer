// Collision tests, written by hand (no physics engine).

// Two spheres touch when the distance between their centres is smaller than r1 + r2.
export function spheresTouch(center1, radius1, center2, radius2) {
  return center1.distanceTo(center2) < radius1 + radius2;
}
