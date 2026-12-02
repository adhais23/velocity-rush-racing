// Velocity Rush — car physics.
// One clear job: how a car moves. Arcade handling with a real feel:
// acceleration and braking, steering that bites harder at low speed,
// a drift that keeps speed through corners, grass that punishes, and
// soft walls plus car-to-car bumps instead of hard stops.

import { TUNING } from './config.js';

export class Car {
  constructor(spec, track) {
    this.spec = spec;
    this.track = track;
    this.x = 0;
    this.y = 0;
    this.heading = 0;
    this.speed = 0; // forward speed, world units per second
    this.slide = 0; // lateral velocity while drifting
    this.steer = 0; // smoothed steering angle, -1..1
    this.throttle = 0;
    this.braking = false;
    this.drifting = false;
    this.offTrack = false;
    this.wallHit = false;
    // Race state, kept here so the renderer and HUD read one object.
    this.lap = 1;
    this.progress = 0; // distance along the loop this lap
    this.totalProgress = 0; // laps * length + progress, for ranking
    this.checkpointsHit = new Set();
    this.finished = false;
    this.finishTime = null;
    this.lapStart = 0;
    this.lastLapMs = null;
    this.bestLapMs = null;
    this.skid = 0; // 0..1, how hard the tyres are sliding right now
  }

  placeAt(s, lateral, heading) {
    const p = this.track.pointAt(s);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    this.x = p.x + nx * lateral;
    this.y = p.y + ny * lateral;
    this.heading = heading === undefined ? p.angle : heading;
    this.speed = 0;
    this.slide = 0;
    this.progress = this.track.wrap(s);
    this.distance = s;
    this._lastS = this.progress;
    this.totalProgress = this.progress;
    this.lap = 1;
    this.checkpointsHit = new Set();
  }

  // input: { throttle: -1..1, steer: -1..1, handbrake: bool }
  update(dt, input, raceTimeMs) {
    const spec = this.spec;
    const track = this.track;
    const near = track.nearest(this.x, this.y);
    this.offTrack = Math.abs(near.lateral) > 62; // TRACK.halfWidth
    this.wallHit = false;

    // Steering: full lock at a standstill does nothing; the wheel bites
    // as speed builds, then eases off at the very top end.
    const steerTarget = Math.max(-1, Math.min(1, input.steer));
    this.steer += (steerTarget - this.steer) * Math.min(1, dt * 10);
    const speedFactor = Math.min(1, Math.abs(this.speed) / 140);
    const turnRate = spec.turn * speedFactor * (this.speed >= 0 ? 1 : -1);
    const grip = this.offTrack ? 0.55 : 1;
    this.heading += this.steer * turnRate * grip * dt;

    // Drift: handbrake, or hard steering at speed, slides the tail out.
    const wantDrift = input.handbrake || (Math.abs(this.steer) > 0.85 && Math.abs(this.speed) > 300);
    this.drifting = wantDrift && Math.abs(this.speed) > 60;
    const gripNow = spec.grip * (this.drifting ? TUNING.driftGripLoss : 1) * grip;
    this.skid = this.drifting ? 1 : Math.max(0, this.skid - dt * 4);

    // Longitudinal forces.
    if (input.throttle > 0) {
      this.speed += spec.accel * input.throttle * dt * (this.drifting ? TUNING.driftSpeedKeep : 1);
      this.braking = false;
    } else if (input.throttle < 0) {
      if (this.speed > 5) {
        this.speed += spec.brake * input.throttle * dt; // braking
        this.braking = true;
      } else {
        this.speed += spec.accel * 0.45 * input.throttle * dt; // reverse
        this.braking = false;
      }
    } else {
      this.braking = false;
    }
    // Drag grows with the square of speed; grass drags much harder.
    const drag = 0.00045 * this.speed * Math.abs(this.speed);
    this.speed -= drag * dt;
    if (this.offTrack) {
      this.speed -= TUNING.grassDrag * this.speed * dt * 0.35;
      if (this.speed > TUNING.grassTopSpeed) this.speed = Math.max(TUNING.grassTopSpeed, this.speed - 320 * dt);
    }
    const top = this.offTrack ? TUNING.grassTopSpeed : spec.topSpeed;
    if (this.speed > top) this.speed = top;
    if (this.speed < -120) this.speed = -120;

    // Integrate: forward motion plus the drift's lateral slide.
    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    const slideTarget = this.drifting ? -this.steer * this.speed * 0.28 : 0;
    this.slide += (slideTarget - this.slide) * Math.min(1, dt * (this.drifting ? 6 : 9));
    this.x += (fx * this.speed - fy * this.slide * gripNow) * dt;
    this.y += (fy * this.speed + fx * this.slide * gripNow) * dt;

    // Soft wall: beyond the runoff the car is pushed back and scrubbed.
    // Measured by straight-line gap to the racing line, not by lateral
    // offset: past a corner the nearest sample's heading turns, and a
    // lateral read there says the car is on the line when it is not.
    const after = track.nearest(this.x, this.y);
    if (after.gap > 62 + 150) {
      const p = track.pointAt(after.s);
      const dx = this.x - p.x;
      const dy = this.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const target = 62 + 148;
      this.x = p.x + (dx / d) * target;
      this.y = p.y + (dy / d) * target;
      this.speed *= 0.55;
      this.slide *= 0.3;
      this.wallHit = true;
    }

    this.updateRaceProgress(after, raceTimeMs);
  }

  updateRaceProgress(near, raceTimeMs) {
    // Progress is accumulated from frame-to-frame deltas, never read raw:
    // the loop closes at the start line, so the nearest sample flickers
    // between the end and the start of the loop there, and a raw read
    // would count phantom laps. A delta is wrapped to (-L/2, L/2], so a
    // flicker of almost a whole lap counts as the few units it really is.
    const L = this.track.length;
    if (this._lastS === undefined) this._lastS = near.s;
    let delta = near.s - this._lastS;
    if (delta > L / 2) delta -= L;
    if (delta < -L / 2) delta += L;
    this._lastS = near.s;
    // A car at full speed covers ~9 units a frame; anything larger is a
    // teleport or a flicker, never real travel.
    if (Math.abs(delta) > 60) delta = Math.sign(delta) * 60;
    this.distance = (this.distance ?? 0) + delta;
    this.progress = ((this.distance % L) + L) % L;
    for (const f of [0.25, 0.5, 0.75]) {
      if (this.progress > L * f) this.checkpointsHit.add(f);
    }
    const lapNow = Math.min(4, Math.floor(this.distance / L) + 1);
    if (lapNow > this.lap && !this.finished) {
      // Distance is honest travel along the loop — a car cannot gain a
      // lap without driving it — so the lap counts as soon as the line
      // is crossed. The checkpoints above are kept as a sanity record.
      this.lap = lapNow;
      if (this.lapStart > 0) {
        this.lastLapMs = raceTimeMs - this.lapStart;
        if (this.bestLapMs === null || this.lastLapMs < this.bestLapMs) this.bestLapMs = this.lastLapMs;
      }
      this.lapStart = raceTimeMs;
      this.checkpointsHit = new Set();
      if (this.lap > 3) {
        this.finished = true;
        this.finishTime = raceTimeMs;
      }
    }
    // Distance may be negative (a car sitting behind the start line on
    // the grid): it ranks below the cars ahead of it, as it should.
    this.totalProgress = this.finished ? 3 * L : this.distance;
  }

  // Ranking key: finished cars first (by time), then by total progress.
  rankKey() {
    if (this.finished) return [1, -(this.finishTime ?? 0)];
    return [0, this.totalProgress];
  }
}

// Resolve a bumper-to-bumper touch between two cars: push them apart, and
// only a real impact costs speed. A resting touch — two cars alongside
// each other at the same speed — must not drain energy every frame, or a
// bunched grid crawls at 45 units a second for a whole lap.
export function resolveCarCollision(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = 34;
  if (dist === 0 || dist >= minDist) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  // Closing speed along the line between the cars: negative means they
  // are moving into each other — a shunt. Side-by-side at equal speed
  // reads near zero and costs nothing.
  const avx = Math.cos(a.heading) * a.speed;
  const avy = Math.sin(a.heading) * a.speed;
  const bvx = Math.cos(b.heading) * b.speed;
  const bvy = Math.sin(b.heading) * b.speed;
  const closing = (bvx - avx) * nx + (bvy - avy) * ny;
  if (closing < -20) {
    const avg = (a.speed + b.speed) / 2;
    a.speed = avg * 0.96;
    b.speed = avg * 0.96;
  }
  return true;
}
