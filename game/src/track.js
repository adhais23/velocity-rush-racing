// Velocity Rush — the Ember Circuit racing line.
// One clear job: turn the control points into a smooth closed loop and
// answer every geometric question the cars, the AI and the renderer ask:
// where is distance s, how far along is this spot, how sharp is the
// corner ahead, and where is the start/finish line.

import { TRACK_POINTS, TRACK } from './config.js';

// Catmull-Rom through one segment, t in [0, 1].
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor(points = TRACK_POINTS) {
    this.points = points;
    this.samples = [];
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n];
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const p3 = points[(i + 2) % n];
      for (let k = 0; k < TRACK.samplesPerSegment; k++) {
        this.samples.push(catmullRom(p0, p1, p2, p3, k / TRACK.samplesPerSegment));
      }
    }
    // Cumulative distance along the loop, plus a per-sample heading.
    this.cumulative = [0];
    for (let i = 1; i <= this.samples.length; i++) {
      const a = this.samples[i - 1];
      const b = this.samples[i % this.samples.length];
      this.cumulative.push(this.cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    this.length = this.cumulative[this.samples.length];
    this.headings = this.samples.map((_, i) => {
      const a = this.samples[(i - 1 + this.samples.length) % this.samples.length];
      const b = this.samples[(i + 1) % this.samples.length];
      return Math.atan2(b[1] - a[1], b[0] - a[0]);
    });
  }

  wrap(s) {
    return ((s % this.length) + this.length) % this.length;
  }

  // Position and heading at distance s along the loop.
  pointAt(s) {
    const d = this.wrap(s);
    let lo = 0;
    let hi = this.samples.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cumulative[mid + 1] < d) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.min(lo, this.samples.length - 1);
    const segLen = this.cumulative[i + 1] - this.cumulative[i] || 1;
    const t = (d - this.cumulative[i]) / segLen;
    const a = this.samples[i];
    const b = this.samples[(i + 1) % this.samples.length];
    return {
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      angle: this.headings[i],
      index: i,
    };
  }

  // Closest point on the loop to (x, y): distance along, lateral offset
  // (positive = left of the direction of travel) and straight-line gap.
  nearest(x, y) {
    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.samples.length; i++) {
      const p = this.samples[i];
      const dx = p[0] - x;
      const dy = p[1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    const p = this.samples[best];
    const heading = this.headings[best];
    // Lateral offset: cross product of heading with (point - sample).
    const lateral = (x - p[0]) * -Math.sin(heading) + (y - p[1]) * Math.cos(heading);
    return { s: this.cumulative[best], lateral, gap: Math.sqrt(bestDist), index: best };
  }

  // How sharp the corner is at distance s: radians of heading change per
  // unit of track, sampled over a short window ahead. 0 is a straight.
  curvatureAt(s, window = 90) {
    const a = this.pointAt(s).angle;
    const b = this.pointAt(s + window).angle;
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) / window;
  }

  // The racing line's fastest safe speed at distance s, from curvature.
  cornerSpeedAt(s, grip = 1) {
    const curve = this.curvatureAt(s, 70);
    if (curve < 0.0004) return Infinity;
    // Lateral grip budget: v^2 * curvature <= grip * 260.
    return Math.sqrt((260 * grip) / curve);
  }

  // Start/finish: distance 0, on the bottom straight.
  startPose() {
    return this.pointAt(0);
  }
}
