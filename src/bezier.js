// Cubic Bezier curves, adapted from my Project 1 (src/math/curves.js). Points are THREE.Vector3.
//
// P0 = start, P3 = end. P1 and P2 are handles: the curve leaves P0 towards P1 and
// arrives at P3 coming from P2.

// de Casteljau: mix neighbouring points with lerp, again and again, until one point is left.
export function bezierPoint([p0, p1, p2, p3], t) {
  const a = p0.clone().lerp(p1, t), b = p1.clone().lerp(p2, t), c = p2.clone().lerp(p3, t);
  a.lerp(b, t);
  b.lerp(c, t);
  return a.lerp(b, t);
}

// The derivative with respect to t:
//   B'(t) = 3 [ (1-t)^2 (P1 - P0) + 2 (1-t) t (P2 - P1) + t^2 (P3 - P2) ]
export function bezierDerivative([p0, p1, p2, p3], t) {
  const s = 1 - t;
  return p1.clone().sub(p0).multiplyScalar(3 * s * s)
    .addScaledVector(p2.clone().sub(p1), 6 * s * t)
    .addScaledVector(p3.clone().sub(p2), 3 * t * t);
}

// A point that moves along one or more joined Bezier segments; each segment takes `duration` seconds.
export class BezierMove {
  constructor(segments, duration) {
    this.segments = segments;
    this.duration = duration;
    this.index = 0;                     // the current segment ...
    this.t = 0;                         // ... and the place on it, 0 ... 1
  }

  advance(dt) {
    this.t += dt / this.duration;       // by time, not by a fixed step: the same at 60 and 144 Hz
    while (this.t >= 1 && this.index < this.segments.length - 1) {
      this.t -= 1;                      // the rest of the step belongs to the next segment
      this.index += 1;
    }
    this.t = Math.min(1, this.t);
  }

  get segment() { return this.segments[this.index]; }
  get end() { return this.segments[this.segments.length - 1][3]; }
  get finished() { return this.index === this.segments.length - 1 && this.t === 1; }

  position() { return bezierPoint(this.segment, this.t); }

  // Metres per second: dB/dt(seconds) = B'(t) / duration, because t = seconds / duration.
  velocity() { return bezierDerivative(this.segment, this.t).divideScalar(this.duration); }
}

// The first handle of a curve that starts while the point is already moving with velocity v.
// The start velocity of the curve is 3 (P1 - P0) / T. Setting this equal to v gives P1 = P0 + v T / 3.
export function startHandle(p0, velocity, duration) {
  return p0.clone().addScaledVector(velocity, duration / 3);
}

// A piecewise curve through joints [point, tangent]. Both segments at a joint use the same tangent:
// one arrives with it, the next one leaves with it. That makes the curve C1 (no jump in velocity).
export function piecewise(joints) {
  const segments = [];
  for (let i = 0; i < joints.length - 1; i++) {
    const [p0, tangent0] = joints[i], [p3, tangent3] = joints[i + 1];
    segments.push([
      p0,
      p0.clone().addScaledVector(tangent0, 1 / 3),
      p3.clone().addScaledVector(tangent3, -1 / 3),
      p3,
    ]);
  }
  return segments;
}
