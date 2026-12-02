// Velocity Rush — game configuration.
// One clear job: every tunable number, the Ember Circuit layout, and the
// cars. Nothing here reads the DOM or runs the loop.

export const WORLD = { width: 2000, height: 1400 };

// Ember Circuit: a closed loop of control points, smoothed into a racing
// line by track.js. Start/finish sits on the long bottom straight, heading
// east; the top of the lap is a set of S-curves, the right side a hairpin.
export const TRACK_POINTS = [
  [320, 1060], [680, 1110], [1020, 1090], [1300, 990], [1520, 820],
  [1600, 600], [1500, 390], [1280, 280], [1010, 300], [830, 430],
  [650, 390], [480, 260], [300, 300], [180, 490], [170, 730], [210, 930],
];

export const TRACK = {
  halfWidth: 62, // asphalt half-width in world units
  runoff: 150, // grass beyond the edge before the soft wall pushes back
  samplesPerSegment: 24,
  curbEvery: 1, // curb stripes drawn on corners
};

export const RACE = {
  laps: 3,
  cars: 6,
  countdownSeconds: 3,
  // A lap only counts after the car has passed each of these fractions.
  checkpoints: [0.25, 0.5, 0.75],
};

// The three cars the player can pick. Same engine, three characters:
// the Falcon is fastest on the straights, the Badger grips the corners,
// the Comet sits in the middle.
export const CARS = [
  {
    id: 'comet', name: 'Astra Comet', color: '#ffd23f', number: 7,
    topSpeed: 470, accel: 265, brake: 520, grip: 1.0, turn: 2.9,
    blurb: 'Balanced all-rounder.',
  },
  {
    id: 'falcon', name: 'Vortex Falcon', color: '#e63946', number: 11,
    topSpeed: 525, accel: 235, brake: 480, grip: 0.88, turn: 2.6,
    blurb: 'Fastest on the straights.',
  },
  {
    id: 'badger', name: 'Terra Badger', color: '#2ec4b6', number: 23,
    topSpeed: 430, accel: 305, brake: 560, grip: 1.16, turn: 3.3,
    blurb: 'Grips the S-curves.',
  },
];

// The AI field: same three chassis, five different drivers.
export const AI_DRIVERS = [
  { name: 'Mira', car: 'falcon', color: '#4361ee', number: 4, skill: 0.97 },
  { name: 'Juno', car: 'comet', color: '#f3722c', number: 19, skill: 0.94 },
  { name: 'Kito', car: 'badger', color: '#9b5de5', number: 31, skill: 0.92 },
  { name: 'Sana', car: 'falcon', color: '#06d6a0', number: 55, skill: 0.89 },
  { name: 'Rook', car: 'comet', color: '#ef476f', number: 88, skill: 0.86 },
];

export const TUNING = {
  // How hard the grass punishes a car that leaves the asphalt.
  grassDrag: 1.9,
  grassTopSpeed: 210,
  // Drift: handbrake (Space) or hard steering at speed slides the tail.
  driftGripLoss: 0.45,
  driftSpeedKeep: 0.985,
  // Rubber-banding keeps the field close for a whole race.
  rubberBandNear: 260,
  rubberBandFar: 520,
  rubberBandBoost: 0.07,
  // Camera and feel.
  cameraZoom: 0.62,
  cameraZoomSpeed: 0.12,
  shakeOnHit: 7,
};
