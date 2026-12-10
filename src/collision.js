// Collision tests, written by hand (no physics engine).

// Two spheres touch when the distance between their centres is smaller than r1 + r2.
export function spheresTouch(center1, radius1, center2, radius2) {
  return center1.distanceTo(center2) < radius1 + radius2;
}

// Does the straight path from start to end touch the sphere?
// A laser bolt moves several metres per frame, so testing only its new position could
// jump over an asteroid. We find the point of the path nearest to the sphere's centre:
//   point(t) = start + t * d,  d = end - start,  t = (centre - start) . d / (d . d)
// t is clamped to 0 ... 1 so that the point stays between start and end.
export function segmentHitsSphere(start, end, center, radius) {
  const d = end.clone().sub(start);
  const toCenter = center.clone().sub(start);
  const t = Math.min(1, Math.max(0, toCenter.dot(d) / d.lengthSq()));
  const nearest = start.clone().addScaledVector(d, t);
  return nearest.distanceTo(center) < radius;
}
