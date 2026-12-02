// Velocity Rush — keyboard and mouse input.
// One clear job: read the player's keys and clicks and hand the game a
// single driving input plus the buttons the menus need. Arrow keys and
// WASD drive; Space drifts; P pauses; M mutes; R restarts; Enter starts.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.canvas = canvas;
    this.clicks = [];
    this.onKey = null; // (code) => void, for menu shortcuts
    this.onFirstGesture = null; // audio unlocks on the first key or click
    this.gestureSeen = false;

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) {
        this.keys.add(event.code);
        this.noteGesture();
        if (this.onKey) this.onKey(event.code);
      }
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
      this.clicks.push({ x, y });
      this.noteGesture();
    });
  }

  noteGesture() {
    if (!this.gestureSeen) {
      this.gestureSeen = true;
      if (this.onFirstGesture) this.onFirstGesture();
    }
  }

  down(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  // The driving input Car.update takes, from the keys held right now.
  driving() {
    const throttle = this.down('ArrowUp', 'KeyW') ? 1 : this.down('ArrowDown', 'KeyS') ? -1 : 0;
    const steer = (this.down('ArrowLeft', 'KeyA') ? -1 : 0) + (this.down('ArrowRight', 'KeyD') ? 1 : 0);
    return { throttle, steer, handbrake: this.down('Space') };
  }

  // Clicks since the last call, in canvas pixels.
  takeClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }
}
