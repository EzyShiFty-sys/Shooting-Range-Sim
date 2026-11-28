// Procedural Web Audio API sound engine — zero external audio files required

class SoundEngine {
  constructor() {
    this.ctx = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  _noiseBuffer(duration) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  playGunshot(weaponId = 'pistol') {
    this.init();
    const now = this.ctx.currentTime;

    const cfg = {
      pistol: { dur: 0.22, freq: 1100, punchFreq: 160, gain: 0.55 },
      rifle: { dur: 0.28, freq: 1600, punchFreq: 210, gain: 0.65 },
      shotgun: { dur: 0.38, freq: 850, punchFreq: 110, gain: 0.8 },
      smg: { dur: 0.16, freq: 1350, punchFreq: 185, gain: 0.48 },
      sniper: { dur: 0.48, freq: 1900, punchFreq: 95, gain: 0.9 },
      revolver: { dur: 0.34, freq: 1250, punchFreq: 130, gain: 0.78 },
    }[weaponId] || { dur: 0.22, freq: 1100, punchFreq: 160, gain: 0.55 };

    // Noise burst (crack + tail)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(cfg.dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cfg.freq, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + cfg.dur);
    filter.Q.value = 0.8;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(cfg.gain, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);
    noise.start(now);

    // Low-end punch
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(cfg.punchFreq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(cfg.gain * 0.8, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playDryFire() {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(450, now + 0.025);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  playMagOut() {
    this.init();
    const now = this.ctx.currentTime;
    this._click(now, 680, 320, 0.05, 0.2);
    this._click(now + 0.06, 420, 180, 0.06, 0.15);
  }

  playMagIn() {
    this.init();
    const now = this.ctx.currentTime;
    this._click(now, 320, 520, 0.04, 0.22);
    this._click(now + 0.05, 950, 480, 0.05, 0.28);
  }

  playSlideRack() {
    this.init();
    const now = this.ctx.currentTime;
    // Metallic pull + snap forward
    this._click(now, 900, 1300, 0.055, 0.22);
    this._click(now + 0.11, 1600, 550, 0.07, 0.32);
  }

  playSteelHit() {
    this.init();
    const now = this.ctx.currentTime;
    const freqs = [1180, 1790, 2640];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.22 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    });
  }

  playPaperHit() {
    this.init();
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(0.06);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }

  playShellTink() {
    this.init();
    const now = this.ctx.currentTime;
    const base = 3200 + Math.random() * 600;
    this._click(now, base, base * 0.92, 0.04, 0.07);
  }

  _click(startTime, freqStart, freqEnd, dur, vol) {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, startTime + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.01);
  }
}

export const sound = new SoundEngine();
