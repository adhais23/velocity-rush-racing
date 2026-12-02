// Velocity Rush — the AI drivers.
// One clear job: drive a car around the Ember Circuit like a rival, not
// a train. Each driver chases a point ahead on the racing line, brakes
// for the corner it can see coming, holds its own line through the
// S-curves, and rubber-bands gently so the field stays close.

import { TUNING } from './config.js';

export class AiDriver {
  constructor(car, driver, track) {
    this.car = car;
    this.driver = driver;
    this.track = track;
    // Each driver holds a different line: inside, middle or outside.
    this.lineOffset = [-34, -12, 8, 26, -24][Math.abs(driver.number) % 5];
    this.lookAhead = 150;
    this.stuckTimer = 0;
    this.lastProgress = 0;
  }

  // Returns the same input shape Car.update takes.
  drive(dt, raceTimeMs, playerCar) {
    const car = this.car;
    const track = this.track;
    const speed = Math.abs(car.speed);

    // Look ahead further the faster we go, and aim at our own line.
    // The lookahead stays short: a long one cuts every corner's chord
    // and puts the car on the grass.
    const ahead = car.progress + 90 + speed * 0.35;
    const target = track.pointAt(ahead);
    const nx = -Math.sin(target.angle);
    const ny = Math.cos(target.angle);
    const tx = target.x + nx * this.lineOffset;
    const ty = target.y + ny * this.lineOffset;

    const wantAngle = Math.atan2(ty - car.y, tx - car.x);
    let steerAngle = wantAngle - car.heading;
    while (steerAngle > Math.PI) steerAngle -= Math.PI * 2;
    while (steerAngle < -Math.PI) steerAngle += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, steerAngle * 2.2));

    // Brake for the corner ahead: the sharper it is, the earlier we lift.
    // Look ahead by roughly the stopping distance, and keep a margin
    // under the corner's fastest safe speed.
    const brakeLookahead = 60 + speed * 0.45;
    const cornerSpeed = track.cornerSpeedAt(car.progress + brakeLookahead, car.spec.grip) * 0.92;
    const skillTop = car.spec.topSpeed * this.driver.skill;
    let targetSpeed = Math.min(skillTop, cornerSpeed);

    // Rubber-band: a driver far behind the player finds a little extra,
    // one far ahead eases off, so the field stays close all race.
    if (playerCar && !playerCar.finished) {
      const gap = playerCar.totalProgress - car.totalProgress;
      if (gap > TUNING.rubberBandFar) targetSpeed *= 1 + TUNING.rubberBandBoost;
      else if (gap < -TUNING.rubberBandFar) targetSpeed *= 1 - TUNING.rubberBandBoost;
      else if (Math.abs(gap) < TUNING.rubberBandNear) targetSpeed *= 1.01;
    }

    let throttle = 1;
    if (speed > targetSpeed) throttle = speed > targetSpeed + 60 ? -0.9 : 0.1;
    // Ease off while turning hard at speed instead of ploughing wide.
    if (Math.abs(steer) > 0.7 && speed > 320) throttle = Math.min(throttle, 0.35);

    // Unstick: if progress stalls for two seconds, reverse briefly.
    if (car.totalProgress - this.lastProgress < 2 && speed < 25) this.stuckTimer += dt;
    else this.stuckTimer = 0;
    this.lastProgress = car.totalProgress;
    if (this.stuckTimer > 2) {
      this.stuckTimer = 0;
      return { throttle: -1, steer: -steer, handbrake: false };
    }

    return { throttle, steer, handbrake: false };
  }
}
