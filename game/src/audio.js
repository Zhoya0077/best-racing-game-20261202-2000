// Ember Ridge GP — synthesised sound only.
//
// An engine oscillator whose pitch follows speed, a square-wave beep for
// the countdown lights, a filtered noise burst for a skid, and a mute
// toggle. Nothing is required for the race: the game plays fine with
// sound off, and every call is guarded so a browser without audio — a
// headless screenshot run, for example — simply stays silent.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
  }

  // Create the context on first use (a user gesture in a real browser).
  // If creation fails, every later call is a no-op.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
    } catch (e) {
      this.ctx = null;
    }
  }

  startEngine() {
    this.ensure();
    if (!this.ctx || this.engineOsc) return;
    try {
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 700;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
    } catch (e) {
      this.engineOsc = null;
    }
  }

  // Pitch and volume follow the speed ratio, 0 at a standstill to 1 at
  // top speed. Silent while muted or while no engine is running.
  setEngine(speedRatio, racing) {
    if (!this.ctx || !this.engineOsc || !this.engineGain) return;
    try {
      const t = this.ctx.currentTime;
      const target = this.muted || !racing ? 0 : 0.035 + speedRatio * 0.045;
      this.engineGain.gain.setTargetAtTime(target, t, 0.08);
      this.engineOsc.frequency.setTargetAtTime(55 + speedRatio * 175, t, 0.08);
    } catch (e) {
      /* silent */
    }
  }

  // One short square-wave beep: 660 Hz for a light, 990 Hz for GO.
  beep(freq = 660, dur = 0.12) {
    this.ensure();
    if (!this.ctx || this.muted) return;
    try {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + dur);
    } catch (e) {
      /* silent */
    }
  }

  // A short burst of filtered noise, for a skid.
  skid() {
    this.ensure();
    if (!this.ctx || this.muted) return;
    try {
      const len = Math.floor(this.ctx.sampleRate * 0.18);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.12;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    } catch (e) {
      /* silent */
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }
}
