// Velocity Rush — the game itself.
// One clear job: own the loop and the race. Title screen, countdown,
// racing, pause and results; the player, five AI rivals, lap timing,
// skid marks and smoke; and the ?shot= scenes the screenshots come from.

import { CARS, AI_DRIVERS, RACE, TUNING } from './config.js';
import { Track } from './track.js';
import { Car, resolveCarCollision } from './car.js';
import { AiDriver } from './ai.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Renderer, formatTime } from './render.js';
import { poseStartScene, poseRaceScene, poseFinishScene } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = 1280;
canvas.height = 720;
const ctx = canvas.getContext('2d');

const track = new Track();
const renderer = new Renderer(track);
const input = new Input(canvas);
const sounds = new SoundBank();

const game = {
  track,
  state: 'title', // title | countdown | racing | paused | finished | shot
  cars: [],
  drivers: [],
  playerIndex: 0,
  selectedCar: 0,
  carChoices: CARS,
  raceTimeMs: 0,
  countdownT: 0,
  lastCountdownShown: 4,
  banner: null,
  bannerColor: '#fff',
  bannerTimer: 0,
  skids: [],
  smoke: [],
  titleButtons: [],
  startButton: null,
  restartButton: null,
  shotMode: null,
  playerPrevLap: 1,
  pausedFrom: null,
};

function playerCar() {
  return game.cars[game.playerIndex];
}
game.playerCar = playerCar;

function positionOf(car) {
  const order = [...game.cars].sort((a, b) => {
    const ka = a.rankKey();
    const kb = b.rankKey();
    if (ka[0] !== kb[0]) return kb[0] - ka[0];
    return kb[1] - ka[1];
  });
  return order.indexOf(car) + 1;
}
game.positionOf = positionOf;

function results() {
  const order = [...game.cars].sort((a, b) => {
    const ka = a.rankKey();
    const kb = b.rankKey();
    if (ka[0] !== kb[0]) return kb[0] - ka[0];
    return kb[1] - ka[1];
  });
  return order.map((car) => {
    let timeText;
    let name;
    if (car === playerCar()) {
      name = `You (${car.spec.name})`;
    } else {
      const driver = game.drivers.find((d) => d.car === car);
      name = `${driver ? driver.driver.name : 'Rival'} (${car.spec.name})`;
    }
    if (car.finished) {
      timeText = formatTime(car.finishTime);
    } else {
      // Projected finish from the pace so far, so the table is complete.
      // avg is units per millisecond, so remaining / avg is already ms.
      const avg = car.totalProgress / Math.max(1, game.raceTimeMs);
      const remain = Math.max(0, 3 * track.length - car.totalProgress);
      timeText = `+${formatTime(game.raceTimeMs + remain / Math.max(0.001, avg))} (proj.)`;
    }
    return { car, name, timeText };
  });
}
game.results = results;

function setBanner(text, color, seconds) {
  game.banner = text;
  game.bannerColor = color || '#fff';
  game.bannerTimer = seconds;
}

function setupRace() {
  game.cars = [];
  game.drivers = [];
  game.skids = [];
  game.smoke = [];
  game.raceTimeMs = 0;
  game.banner = null;
  game.bannerTimer = 0;
  game.playerPrevLap = 1;
  // The player picks a car; the AI field takes the other five seats.
  const playerSpec = CARS[game.selectedCar];
  const player = new Car(playerSpec, track);
  game.cars.push(player);
  game.playerIndex = 0;
  for (const driver of AI_DRIVERS) {
    const spec = CARS.find((c) => c.id === driver.car);
    const car = new Car({ ...spec, color: driver.color, number: driver.number }, track);
    game.cars.push(car);
    game.drivers.push(new AiDriver(car, driver, track));
  }
  // Grid: two columns, the player at the back so there is a race to win.
  // Rows sit 70 apart: a car's nose is 42 long, so nobody starts touching.
  const order = [5, 4, 3, 2, 1, 0]; // index in game.cars, back to front
  game.cars.forEach((car) => {
    const gridPos = order.indexOf(game.cars.indexOf(car));
    const row = Math.floor(gridPos / 2);
    const side = gridPos % 2 === 0 ? -30 : 30;
    car.placeAt(-60 - row * 70, side);
    car.lapStart = 0;
  });
}

function startCountdown() {
  setupRace();
  game.state = 'countdown';
  game.countdownT = 0;
  game.lastCountdownShown = 4;
}

function startRace() {
  game.state = 'racing';
  game.raceTimeMs = 0;
  setBanner('GO!', '#2ec4b6', 0.9);
  sounds.countdownTick(true);
  for (const car of game.cars) car.lapStart = 0;
}

function finishRace() {
  game.state = 'finished';
  sounds.stopEngine();
  sounds.finishFanfare();
}

function restartRace() {
  startCountdown();
}

function togglePause() {
  if (game.state === 'racing' || game.state === 'countdown') {
    game.pausedFrom = game.state;
    game.state = 'paused';
    sounds.stopEngine();
  } else if (game.state === 'paused') {
    game.state = game.pausedFrom || 'racing';
  }
}

function toggleMute() {
  sounds.setMuted(!sounds.muted);
}

function inBox(click, box) {
  return box && click.x >= box.x && click.x <= box.x + box.w && click.y >= box.y && click.y <= box.y + box.h;
}

function handleClicks() {
  for (const click of input.takeClicks()) {
    if (game.state === 'title') {
      for (const button of game.titleButtons) {
        if (inBox(click, button)) {
          game.selectedCar = button.car;
          sounds.beep(520, 0.08, 0, 'sine', 0.1);
        }
      }
      if (inBox(click, game.startButton)) startCountdown();
    } else if (game.state === 'finished') {
      if (inBox(click, game.restartButton)) restartRace();
    }
  }
}

function recordSkids(dt) {
  for (const car of game.cars) {
    if (!car.drifting || Math.abs(car.speed) < 100) continue;
    // Rear wheel positions, in world space.
    const bx = Math.cos(car.heading);
    const by = Math.sin(car.heading);
    const px = -Math.sin(car.heading);
    const py = Math.cos(car.heading);
    for (const side of [-1, 1]) {
      const wx = car.x - bx * 14 + px * side * 11;
      const wy = car.y - by * 14 + py * side * 11;
      const prev = car._skidPrev?.[side];
      if (prev) {
        game.skids.push({ x1: prev.x, y1: prev.y, x2: wx, y2: wy, life: 1 });
        if (game.skids.length > 700) game.skids.splice(0, game.skids.length - 700);
      }
      car._skidPrev = car._skidPrev || {};
      car._skidPrev[side] = { x: wx, y: wy };
      // Tyre smoke puffs while the tail slides.
      if (Math.random() < 0.5) {
        game.smoke.push({ x: wx, y: wy, r: 6 + Math.random() * 5, life: 1 });
      }
    }
  }
  for (const s of game.skids) s.life -= dt / 7;
  game.skids = game.skids.filter((s) => s.life > 0);
  for (const p of game.smoke) {
    p.life -= dt / 0.9;
    p.r += dt * 22;
  }
  game.smoke = game.smoke.filter((p) => p.life > 0);
}

function update(dt) {
  if (game.bannerTimer > 0) {
    game.bannerTimer -= dt;
    if (game.bannerTimer <= 0) game.banner = null;
  }
  if (game.state === 'countdown') {
    game.countdownT += dt;
    const shown = RACE.countdownSeconds - Math.floor(game.countdownT);
    if (shown !== game.lastCountdownShown && shown > 0) {
      game.lastCountdownShown = shown;
      setBanner(String(shown), '#ffd23f', 0.9);
      sounds.countdownTick(false);
    }
    if (game.countdownT >= RACE.countdownSeconds) startRace();
    return;
  }
  if (game.state !== 'racing') return;

  game.raceTimeMs += dt * 1000;
  const player = playerCar();
  player.update(dt, input.driving(), game.raceTimeMs);
  for (const driver of game.drivers) {
    driver.car.update(dt, driver.drive(dt, game.raceTimeMs, player), game.raceTimeMs);
  }
  // Car-to-car contact.
  for (let i = 0; i < game.cars.length; i++) {
    for (let j = i + 1; j < game.cars.length; j++) {
      if (resolveCarCollision(game.cars[i], game.cars[j])) {
        if (game.cars[i] === player || game.cars[j] === player) {
          renderer.addShake(TUNING.shakeOnHit);
          sounds.bump();
        }
      }
    }
  }
  recordSkids(dt);
  sounds.engine(player.speed, player.skid);

  // Lap calls for the player.
  if (player.lap !== game.playerPrevLap) {
    game.playerPrevLap = player.lap;
    if (player.lap === 2) {
      setBanner('LAP 2', '#fff', 1.4);
      sounds.lapChime();
    } else if (player.lap === 3) {
      setBanner('FINAL LAP', '#ffd23f', 1.6);
      sounds.lapChime();
    }
  }
  if (player.finished && game.state === 'racing') {
    setBanner('FINISH', '#2ec4b6', 1.6);
    finishRace();
  }
}

input.onKey = (code) => {
  if (game.shotMode) return;
  if (code === 'Enter' && game.state === 'title') startCountdown();
  else if (code === 'KeyP') togglePause();
  else if (code === 'KeyM') toggleMute();
  else if (code === 'KeyR' && (game.state === 'racing' || game.state === 'finished' || game.state === 'paused')) restartRace();
  else if (code === 'ArrowLeft' && game.state === 'title') game.selectedCar = (game.selectedCar + CARS.length - 1) % CARS.length;
  else if (code === 'ArrowRight' && game.state === 'title') game.selectedCar = (game.selectedCar + 1) % CARS.length;
};
input.onFirstGesture = () => sounds.unlock();

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  handleClicks();
  if (!game.shotMode) update(dt);
  renderer.render(ctx, game);
  requestAnimationFrame(frame);
}

// Screenshot scenes: ?shot=start | race | finish (frozen, deterministic).
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot === 'start' || shot === 'race' || shot === 'finish') {
  game.shotMode = shot;
  setupRace();
  if (shot === 'start') poseStartScene(game);
  else if (shot === 'race') poseRaceScene(game);
  else poseFinishScene(game);
} else {
  setupRace();
}

document.getElementById('status').textContent =
  'Velocity Rush: a six-car, three-lap race around the Ember Circuit.';

// For play-testing from the console or a script.
window.__game = game;
window.__velocityRush = { track, formatTime };

requestAnimationFrame(frame);
