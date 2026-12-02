// Velocity Rush — deterministic screenshot scenes.
// One clear job: pose the game for its three screenshots. Each scene is
// a real render of the game's own code in a browser (?shot=start, race
// or finish), frozen so the capture is the same every time: the grid at
// the start line, a mid-race fight through the S-curves, and the finish.

import { mulberry32 } from './random.js';

function gridSlot(game, row, side) {
  // Two cars a row, a little behind the start/finish line. Rows sit 70
  // apart: a car's nose is 42 long, so nobody starts touching.
  return { s: -60 - row * 70, lateral: side === 0 ? -30 : 30 };
}

function poseCar(game, car, s, lateral, speed) {
  car.placeAt(s, lateral);
  car.speed = speed;
  car.slide = 0;
  car.steering = 0;
}

export function poseStartScene(game) {
  game.state = 'shot';
  game.banner = '3';
  game.bannerColor = '#ffd23f';
  game.raceTimeMs = 0;
  // A wider shot than the race camera: the whole grid in one frame.
  game.shotZoom = 0.5;
  // The grid mirrors a real start: the player sits at the back, so the
  // shot tells the story of a race to win, not one already won.
  const gridOrder = [5, 4, 3, 2, 1, 0]; // index in game.cars, back to front
  gridOrder.forEach((carIndex, gridPos) => {
    const car = game.cars[carIndex];
    const row = Math.floor(gridPos / 2);
    const side = gridPos % 2;
    const slot = gridSlot(game, row, side);
    // The player sits a nose behind the car beside them: last on the
    // grid, not tied for it.
    const s = slot.s - (carIndex === 0 ? 5 : 0);
    poseCar(game, car, s, slot.lateral, 0);
  });
  game.skids = [];
  game.smoke = [];
}

export function poseRaceScene(game) {
  game.state = 'shot';
  game.banner = null;
  game.raceTimeMs = 87240;
  // The player fights for 3rd through the top S-curves, lap 2.
  const spots = [
    { lap: 2, s: 0.565, lateral: -18, speed: 372 },
    { lap: 2, s: 0.578, lateral: 22, speed: 388 },
    { lap: 2, s: 0.553, lateral: 4, speed: 361 },
    { lap: 2, s: 0.541, lateral: -30, speed: 350 },
    { lap: 2, s: 0.589, lateral: -8, speed: 396 },
    { lap: 2, s: 0.530, lateral: 26, speed: 344 },
  ];
  const length = game.track.length;
  game.cars.forEach((car, i) => {
    const spot = spots[i];
    poseCar(game, car, spot.s * length, spot.lateral, spot.speed);
    car.lap = spot.lap;
    car.lapStart = 0;
    car.totalProgress = (spot.lap - 1) * length + spot.s * length;
    car.checkpointsHit = new Set([0.25, 0.5]);
    car.drifting = i === 0;
    car.skid = i === 0 ? 1 : 0;
    car.steer = i === 0 ? -0.9 : 0.2;
    car.braking = false;
  });
  // Skid marks and tyre smoke behind the player's drift.
  const random = mulberry32(7);
  game.skids = [];
  const player = game.playerCar();
  player.bestLapMs = 48210;
  player.lastLapMs = 49100;
  let x = player.x - Math.cos(player.heading) * 20;
  let y = player.y - Math.sin(player.heading) * 20;
  for (let i = 0; i < 26; i++) {
    const nx = x - Math.cos(player.heading + 0.35) * 14;
    const ny = y - Math.sin(player.heading + 0.35) * 14;
    game.skids.push({ x1: x - 8, y1: y + 10, x2: nx - 8, y2: ny + 10, life: 0.9 - i * 0.02 });
    game.skids.push({ x1: x + 8, y1: y - 10, x2: nx + 8, y2: ny - 10, life: 0.9 - i * 0.02 });
    x = nx;
    y = ny;
  }
  game.smoke = [];
  for (let i = 0; i < 10; i++) {
    game.smoke.push({
      x: player.x - Math.cos(player.heading) * (30 + i * 9) + (random() - 0.5) * 24,
      y: player.y - Math.sin(player.heading) * (30 + i * 9) + (random() - 0.5) * 24,
      r: 8 + i * 1.6,
      life: 0.85 - i * 0.06,
    });
  }
}

export function poseFinishScene(game) {
  game.state = 'shot';
  game.banner = 'FINISH';
  game.bannerColor = '#2ec4b6';
  game.raceTimeMs = 154320;
  const length = game.track.length;
  const spots = [
    { lap: 3, s: 0.998, lateral: -6, speed: 448 },
    { lap: 3, s: 0.981, lateral: 24, speed: 430 },
    { lap: 3, s: 0.972, lateral: -28, speed: 421 },
    { lap: 2, s: 0.995, lateral: 10, speed: 402 },
    { lap: 2, s: 0.988, lateral: -16, speed: 395 },
    { lap: 2, s: 0.979, lateral: 30, speed: 388 },
  ];
  game.cars.forEach((car, i) => {
    const spot = spots[i];
    poseCar(game, car, spot.s * length, spot.lateral, spot.speed);
    car.lap = spot.lap;
    car.totalProgress = (spot.lap - 1) * length + spot.s * length;
    car.checkpointsHit = new Set([0.25, 0.5, 0.75]);
    car.steer = 0;
    car.drifting = false;
    car.skid = 0;
  });
  const player = game.playerCar();
  player.finished = true;
  player.finishTime = 154320;
  player.bestLapMs = 48210;
  player.lastLapMs = 49100;
  game.skids = [];
  game.smoke = [];
}
