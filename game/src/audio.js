// Velocity Rush — synthesized sound.
// One clear job: every sound the game makes, built with WebAudio and no
// audio files. Engine hum follows speed, tyres hiss in a drift, and the
// countdown, lap and finish cues are short beeps and chimes.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidSource = null;
    this.skidGain = null;
    this.skidFilter = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
    } catch {
      this.ctx = null;
    }
    if (!this.ctx) return;
    // Engine: a sawtooth whose pitch climbs with speed, kept quiet.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 60;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    // Skid: looped noise through a band-pass, silent until a drift.
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.skidSource = this.ctx.createBufferSource();
    this.skidSource.buffer = buffer;
    this.skidSource.loop = true;
    this.skidFilter = this.ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 1100;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSource.connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.ctx.destination);
    this.skidSource.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
    if (this.skidGain) this.skidGain.gain.value = 0;
  }

  // Called every frame while racing: speed in world units, 0..1 drift.
  engine(speed, driftAmount) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + (Math.abs(speed) / 530) * 165 + (driftAmount > 0.2 ? 18 : 0);
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
    this.engineGain.gain.setTargetAtTime(Math.abs(speed) > 5 ? 0.045 : 0.015, t, 0.1);
    this.skidGain.gain.setTargetAtTime(driftAmount * 0.09, t, 0.08);
  }

  stopEngine() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, t, 0.05);
    if (this.skidGain) this.skidGain.gain.setTargetAtTime(0, t, 0.05);
  }

  beep(frequency, duration, when = 0, type = 'sine', volume = 0.16) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  countdownTick(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.16, 0, 'square', 0.12);
  }

  lapChime() {
    this.beep(660, 0.14);
    this.beep(880, 0.2, 0.12);
  }

  finishFanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.beep(f, 0.28, i * 0.13, 'triangle', 0.16));
  }

  bump() {
    this.beep(140, 0.1, 0, 'sawtooth', 0.1);
  }
}
