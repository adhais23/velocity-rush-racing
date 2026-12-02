// Velocity Rush — everything the player sees.
// One clear job: draw the world, the cars and the interface on one canvas.
// The camera follows the player's car, north-up, so the Ember Circuit's
// shape reads in a single screenshot; the HUD sits off the road.

import { TRACK, TUNING, WORLD } from './config.js';
import { mulberry32, range, hashString } from './random.js';

const VIEW_W = 1280;
const VIEW_H = 720;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  return `${m}:${String(s).padStart(2, '0')}.${tenths}`;
}

export class Renderer {
  constructor(track) {
    this.track = track;
    this.shake = 0;
    this.scenery = this.buildScenery();
  }

  buildScenery() {
    const random = mulberry32(hashString('ember-circuit'));
    const trees = [];
    const stacks = [];
    const stands = [];
    // Trees: scattered on the grass, never on the asphalt.
    for (let i = 0; i < 260; i++) {
      const x = range(random, 40, WORLD.width - 40);
      const y = range(random, 40, WORLD.height - 40);
      const near = this.track.nearest(x, y);
      if (Math.abs(near.lateral) < TRACK.halfWidth + 95) continue;
      trees.push({ x, y, r: range(random, 14, 26), shade: random() });
    }
    // Tyre stacks guard the outside of the sharpest corners.
    for (let s = 0; s < this.track.length; s += 90) {
      if (this.track.curvatureAt(s, 70) > 0.0016) {
        const p = this.track.pointAt(s + 40);
        const side = this.track.curvatureAt(s, 70) > 0 ? 1 : -1;
        const nx = -Math.sin(p.angle) * side;
        const ny = Math.cos(p.angle) * side;
        stacks.push({ x: p.x + nx * (TRACK.halfWidth + 42), y: p.y + ny * (TRACK.halfWidth + 42) });
      }
    }
    // Grandstands along the main straight, outside the track.
    for (let i = 0; i < 5; i++) {
      const p = this.track.pointAt(120 + i * 160);
      stands.push({ x: p.x, y: p.y - (TRACK.halfWidth + 120), w: 120, h: 46 });
    }
    return { trees, stacks, stands };
  }

  addShake(amount) {
    this.shake = Math.min(14, this.shake + amount);
  }

  render(ctx, game) {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    // The whole screen is grass first: a car that leaves the world still
    // shows grass, never the page behind the canvas.
    ctx.fillStyle = '#3d8b40';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const player = game.playerCar();
    const speed = Math.abs(player.speed);
    // A posed screenshot may widen the shot; otherwise the camera eases
    // out a little as speed builds.
    const zoom = game.shotZoom ?? (TUNING.cameraZoom - (speed / 530) * TUNING.cameraZoomSpeed);
    this.shake = Math.max(0, this.shake - 0.9);
    const shX = (Math.random() - 0.5) * this.shake;
    const shY = (Math.random() - 0.5) * this.shake;

    ctx.save();
    ctx.translate(VIEW_W / 2 + shX, VIEW_H / 2 + shY);
    ctx.scale(zoom, zoom);
    ctx.translate(-player.x, -player.y);
    this.drawGrass(ctx);
    this.drawTrack(ctx);
    this.drawScenery(ctx);
    this.drawSkids(ctx, game.skids);
    this.drawSmoke(ctx, game.smoke);
    // Slowest car first so the leaders draw on top in a pack.
    const order = [...game.cars].sort((a, b) => a.totalProgress - b.totalProgress);
    for (const car of order) this.drawCar(ctx, car, car === player);
    ctx.restore();

    this.drawHud(ctx, game);
    if (game.state === 'title') this.drawTitleScreen(ctx, game);
    if (game.state === 'paused') this.drawPausedScreen(ctx, game);
    if (game.state === 'finished') this.drawResultsScreen(ctx, game);
  }

  drawGrass(ctx) {
    ctx.fillStyle = '#3d8b40';
    ctx.fillRect(-400, -400, WORLD.width + 800, WORLD.height + 800);
    // Mown stripes across the infield, for depth at a glance.
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (let y = -200; y < WORLD.height + 200; y += 160) {
      ctx.fillRect(-400, y, WORLD.width + 800, 80);
    }
    // A darker apron just outside the asphalt.
    ctx.strokeStyle = '#357c38';
    ctx.lineWidth = TRACK.halfWidth * 2 + 90;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    this.traceCenterline(ctx);
    ctx.stroke();
  }

  traceCenterline(ctx) {
    const pts = this.track.samples;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  drawTrack(ctx) {
    // Asphalt.
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = TRACK.halfWidth * 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    this.traceCenterline(ctx);
    ctx.stroke();
    // Inner asphalt tone.
    ctx.strokeStyle = '#434956';
    ctx.lineWidth = TRACK.halfWidth * 2 - 16;
    ctx.beginPath();
    this.traceCenterline(ctx);
    ctx.stroke();
    // White edge lines.
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      const pts = this.track.samples;
      for (let i = 0; i <= pts.length; i++) {
        const p = this.track.pointAt((i / pts.length) * this.track.length);
        const nx = -Math.sin(p.angle) * side * (TRACK.halfWidth - 6);
        const ny = Math.cos(p.angle) * side * (TRACK.halfWidth - 6);
        if (i === 0) ctx.moveTo(p.x + nx, p.y + ny);
        else ctx.lineTo(p.x + nx, p.y + ny);
      }
      ctx.stroke();
    }
    // Dashed centre line.
    ctx.strokeStyle = 'rgba(232,232,232,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    ctx.beginPath();
    this.traceCenterline(ctx);
    ctx.stroke();
    ctx.setLineDash([]);
    this.drawCurbs(ctx);
    this.drawStartLine(ctx);
    this.drawDirectionArrows(ctx);
  }

  drawCurbs(ctx) {
    // Red/white curbs on the outside of corners: they say "brake here".
    for (let s = 0; s < this.track.length; s += 46) {
      if (this.track.curvatureAt(s, 70) < 0.0012) continue;
      const p = this.track.pointAt(s);
      const q = this.track.pointAt(s + 46);
      const side = this.track.curvatureAt(s, 70) > 0 ? 1 : -1;
      const seg = Math.floor(s / 46) % 2 === 0;
      ctx.strokeStyle = seg ? '#d33' : '#f2f2f2';
      ctx.lineWidth = 12;
      ctx.beginPath();
      const nx = -Math.sin(p.angle) * side * (TRACK.halfWidth + 2);
      const ny = Math.cos(p.angle) * side * (TRACK.halfWidth + 2);
      const mx = -Math.sin(q.angle) * side * (TRACK.halfWidth + 2);
      const my = Math.cos(q.angle) * side * (TRACK.halfWidth + 2);
      ctx.moveTo(p.x + nx, p.y + ny);
      ctx.lineTo(q.x + mx, q.y + my);
      ctx.stroke();
    }
  }

  drawStartLine(ctx) {
    const p = this.track.pointAt(0);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const cols = 8;
    const rows = 2;
    const w = (TRACK.halfWidth * 2) / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const across = -TRACK.halfWidth + c * w;
        const along = r * 9 - 9;
        const x = p.x + Math.cos(p.angle) * along + nx * across;
        const y = p.y + Math.sin(p.angle) * along + ny * across;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.angle);
        ctx.fillRect(0, 0, 9, w);
        ctx.restore();
      }
    }
  }

  drawDirectionArrows(ctx) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let s = 220; s < this.track.length; s += 460) {
      const p = this.track.pointAt(s);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -11);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawScenery(ctx) {
    for (const stand of this.scenery.stands) {
      ctx.fillStyle = '#7a4a21';
      ctx.fillRect(stand.x - stand.w / 2, stand.y - stand.h / 2, stand.w, stand.h);
      ctx.fillStyle = '#e8dcc0';
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(stand.x - stand.w / 2 + 8 + i * 19, stand.y - stand.h / 2 + 8, 10, 12);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(stand.x - stand.w / 2, stand.y + stand.h / 2 - 8, stand.w, 8);
    }
    for (const tree of this.scenery.trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(tree.x + 5, tree.y + 6, tree.r, tree.r * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tree.shade > 0.5 ? '#2c6e31' : '#35853a';
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4caf50';
      ctx.beginPath();
      ctx.arc(tree.x - tree.r * 0.25, tree.y - tree.r * 0.25, tree.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const stack of this.scenery.stacks) {
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.arc(stack.x, stack.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.arc(stack.x, stack.y, 13, 0, Math.PI * 2);
      ctx.strokeStyle = '#e63946';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#f2f2f2';
      ctx.beginPath();
      ctx.arc(stack.x, stack.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawSkids(ctx, skids) {
    ctx.strokeStyle = 'rgba(20,20,20,0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const s of skids) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawSmoke(ctx, smoke) {
    for (const p of smoke) {
      ctx.globalAlpha = Math.max(0, p.life * 0.4);
      ctx.fillStyle = '#dddddd';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawCar(ctx, car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 21, 13, car.heading, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.heading);
    // Wheels: the front pair angles with the steering.
    ctx.fillStyle = '#141414';
    const steerAngle = car.steer * 0.42;
    for (const [wx, wy, front] of [[-11, -13, true], [11, -13, true], [-11, 13, false], [11, 13, false]]) {
      ctx.save();
      ctx.translate(wx, wy);
      if (front) ctx.rotate(steerAngle);
      roundRect(ctx, -6, -4, 12, 8, 2);
      ctx.fill();
      ctx.restore();
    }
    // Body.
    const grad = ctx.createLinearGradient(-20, 0, 20, 0);
    grad.addColorStop(0, car.spec.color);
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = car.spec.color;
    roundRect(ctx, -21, -11, 42, 22, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Nose stripe and cockpit.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(8, -3, 11, 6);
    ctx.fillStyle = '#18202e';
    roundRect(ctx, -6, -8, 13, 16, 4);
    ctx.fill();
    // Rear spoiler.
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-22, -12, 4, 24);
    // Race number on the roof.
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-1, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.spec.number), -1, 0.5);
    // Brake lights.
    if (car.braking) {
      ctx.fillStyle = '#ff2d2d';
      ctx.fillRect(-22, -10, 3, 5);
      ctx.fillRect(-22, 5, 3, 5);
    }
    ctx.restore();
    // Player marker: a small chevron above the car, so the eye finds it.
    if (isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y - 34);
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-8, -4);
      ctx.lineTo(8, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawHud(ctx, game) {
    const player = game.playerCar();
    const pos = game.positionOf(player);
    const kmh = Math.round(Math.abs(player.speed) * 0.62);
    ctx.textBaseline = 'alphabetic';

    // Top-left: position and lap.
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    roundRect(ctx, 16, 14, 250, 86, 12);
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(ordinal(pos), 30, 58);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, 3)}/3`, 30, 86);
    ctx.fillStyle = '#aeb8c4';
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatTime(game.raceTimeMs), 252, 46);
    ctx.fillText(`BEST ${formatTime(player.bestLapMs)}`, 252, 70);

    // Top-right: speed.
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    roundRect(ctx, VIEW_W - 216, 14, 200, 86, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh), VIEW_W - 66, 60);
    ctx.fillStyle = '#aeb8c4';
    ctx.font = '16px sans-serif';
    ctx.fillText('km/h', VIEW_W - 30, 58);
    // Speed bar.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(VIEW_W - 200, 74, 168, 8);
    ctx.fillStyle = kmh > 200 ? '#e63946' : '#2ec4b6';
    ctx.fillRect(VIEW_W - 200, 74, 168 * Math.min(1, kmh / 320), 8);

    // Centre banner: countdown, lap calls, finish. Not over the results:
    // the table needs the middle of the screen to itself.
    if (game.banner && game.state !== 'finished') {
      ctx.font = 'bold 64px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,14,20,0.55)';
      const w = ctx.measureText(game.banner).width + 60;
      roundRect(ctx, VIEW_W / 2 - w / 2, 150, w, 92, 16);
      ctx.fill();
      ctx.fillStyle = game.bannerColor || '#fff';
      ctx.fillText(game.banner, VIEW_W / 2, 216);
    }

    this.drawMinimap(ctx, game);
    // Controls hint, early in the race only.
    if (game.state === 'racing' && game.raceTimeMs < 9000) {
      ctx.fillStyle = 'rgba(10,14,20,0.6)';
      ctx.font = '15px sans-serif';
      ctx.textAlign = 'center';
      const hint = '↑ accelerate · ↓ brake · ← → steer · SPACE drift · P pause';
      const w = ctx.measureText(hint).width + 28;
      roundRect(ctx, VIEW_W / 2 - w / 2, VIEW_H - 40, w, 28, 14);
      ctx.fill();
      ctx.fillStyle = '#dfe6ee';
      ctx.fillText(hint, VIEW_W / 2, VIEW_H - 21);
    }
    // Off-track warning.
    if (player.offTrack && game.state === 'racing') {
      ctx.fillStyle = '#ffb703';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — get back on the asphalt!', VIEW_W / 2, 120);
    }
  }

  drawMinimap(ctx, game) {
    const w = 190;
    const h = 132;
    const x0 = VIEW_W - w - 16;
    const y0 = VIEW_H - h - 16;
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    roundRect(ctx, x0, y0, w, h, 12);
    ctx.fill();
    const sx = (w - 24) / WORLD.width;
    const sy = (h - 24) / WORLD.height;
    const s = Math.min(sx, sy);
    const ox = x0 + 12 + ((w - 24) - WORLD.width * s) / 2;
    const oy = y0 + 12 + ((h - 24) - WORLD.height * s) / 2;
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const pts = this.track.samples;
    pts.forEach(([px, py], i) => {
      const X = ox + px * s;
      const Y = oy + py * s;
      if (i === 0) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
    });
    ctx.closePath();
    ctx.stroke();
    const player = game.playerCar();
    for (const car of game.cars) {
      const isPlayer = car === player;
      ctx.fillStyle = isPlayer ? '#ffd23f' : car.spec.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * s, oy + car.y * s, isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (isPlayer) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  drawTitleScreen(ctx, game) {
    ctx.fillStyle = 'rgba(8,12,18,0.66)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 76px sans-serif';
    ctx.fillText('VELOCITY RUSH', VIEW_W / 2, 128);
    ctx.fillStyle = '#fff';
    ctx.font = '26px sans-serif';
    ctx.fillText('Ember Circuit Grand Prix · 6 cars · 3 laps', VIEW_W / 2, 170);
    // Car cards.
    const cards = game.carChoices;
    const cw = 250;
    const gap = 30;
    const total = cards.length * cw + (cards.length - 1) * gap;
    let x = VIEW_W / 2 - total / 2;
    game.titleButtons = [];
    cards.forEach((choice, i) => {
      const selected = i === game.selectedCar;
      const y = 210;
      ctx.fillStyle = selected ? 'rgba(255,210,63,0.92)' : 'rgba(255,255,255,0.12)';
      roundRect(ctx, x, y, cw, 190, 14);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffd23f' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = selected ? 3 : 1;
      ctx.stroke();
      ctx.fillStyle = selected ? '#111' : '#fff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(choice.name, x + cw / 2, y + 40);
      ctx.font = '15px sans-serif';
      ctx.fillStyle = selected ? '#333' : '#cfd8e3';
      ctx.fillText(choice.blurb, x + cw / 2, y + 66);
      // Stat bars: speed / accel / grip.
      const stats = [
        ['Top speed', choice.topSpeed / 530],
        ['Acceleration', choice.accel / 310],
        ['Grip', choice.grip / 1.2],
      ];
      stats.forEach(([label, v], r) => {
        const by = y + 96 + r * 26;
        ctx.fillStyle = selected ? '#333' : '#cfd8e3';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(label, x + 18, by);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(x + 118, by - 10, 110, 9);
        ctx.fillStyle = choice.color;
        ctx.fillRect(x + 118, by - 10, 110 * Math.min(1, v), 9);
      });
      ctx.textAlign = 'center';
      game.titleButtons.push({ x, y, w: cw, h: 190, car: i });
      x += cw + gap;
    });
    // Start button.
    const bw = 300;
    const bh = 64;
    const bx = VIEW_W / 2 - bw / 2;
    const by = 440;
    ctx.fillStyle = '#e63946';
    roundRect(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('START RACE', VIEW_W / 2, by + 42);
    game.startButton = { x: bx, y: by, w: bw, h: bh };
    ctx.fillStyle = '#cfd8e3';
    ctx.font = '16px sans-serif';
    ctx.fillText('Arrows / WASD to drive · SPACE to drift · P pause · M mute · R restart', VIEW_W / 2, 552);
    ctx.fillText('Brake early, cut the S-curves, and mind the grass — it is slow.', VIEW_W / 2, 580);
  }

  drawPausedScreen(ctx, game) {
    ctx.fillStyle = 'rgba(8,12,18,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, 330);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#cfd8e3';
    ctx.fillText('Press P to keep racing, or R to restart the race.', VIEW_W / 2, 372);
  }

  drawResultsScreen(ctx, game) {
    ctx.fillStyle = 'rgba(8,12,18,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    const player = game.playerCar();
    const pos = game.positionOf(player);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText(pos === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(pos).toUpperCase()}`, VIEW_W / 2, 110);
    ctx.fillStyle = '#fff';
    ctx.font = '22px sans-serif';
    ctx.fillText(`Ember Circuit · 3 laps · your time ${formatTime(player.finishTime)}`, VIEW_W / 2, 150);
    // Results table.
    const rows = game.results();
    const tw = 560;
    const x0 = VIEW_W / 2 - tw / 2;
    let y = 190;
    ctx.font = '20px sans-serif';
    rows.forEach((row, i) => {
      const isPlayer = row.car === player;
      ctx.fillStyle = isPlayer ? 'rgba(255,210,63,0.18)' : 'rgba(255,255,255,0.06)';
      roundRect(ctx, x0, y, tw, 44, 8);
      ctx.fill();
      ctx.fillStyle = isPlayer ? '#ffd23f' : '#fff';
      ctx.textAlign = 'left';
      ctx.fillText(`${ordinal(i + 1)}`, x0 + 18, y + 30);
      ctx.fillStyle = row.car.spec.color;
      ctx.beginPath();
      ctx.arc(x0 + 96, y + 22, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isPlayer ? '#ffd23f' : '#e8e8e8';
      ctx.fillText(row.name, x0 + 116, y + 30);
      ctx.textAlign = 'right';
      ctx.fillText(row.timeText, x0 + tw - 18, y + 30);
      y += 52;
    });
    // Restart button.
    const bw = 300;
    const bh = 60;
    const bx = VIEW_W / 2 - bw / 2;
    const by = y + 16;
    ctx.fillStyle = '#e63946';
    roundRect(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RACE AGAIN', VIEW_W / 2, by + 40);
    game.restartButton = { x: bx, y: by, w: bw, h: bh };
    ctx.fillStyle = '#cfd8e3';
    ctx.font = '16px sans-serif';
    ctx.fillText('Press R to race again', VIEW_W / 2, by + 88);
  }
}
