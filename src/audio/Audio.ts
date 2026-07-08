// All sound is synthesized with the Web Audio API — no audio assets, fully
// offline. Engine (speed-tracked), whooshes, coin blips, crashes, ulti sweep,
// a win fanfare, and a light arcade music loop.

type OscType = "sine" | "square" | "sawtooth" | "triangle";

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private engineOsc: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private musicTimer: number | null = null;
  private musicStep = 0;

  enabled = true;
  private volume = 0.6;

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) {
      this.stopEngine();
      this.stopMusic();
    }
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume;
  }

  private ensure(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      try {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
        // white-noise buffer for whoosh/crash
        const len = this.ctx.sampleRate * 1;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      } catch {
        this.enabled = false;
        return null;
      }
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.stopEngine();
      this.stopMusic();
    }
    return this.enabled;
  }

  // ---- engine ------------------------------------------------------------

  startEngine() {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    this.stopEngine();
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 900;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 70;
    this.engineSub = ctx.createOscillator();
    this.engineSub.type = "square";
    this.engineSub.frequency.value = 45;
    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineSub.start();
    this.engineGain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.3);
    this.startMusic();
  }

  setEngine(speed01: number, thrusting: boolean) {
    if (!this.ctx || !this.engineOsc || !this.engineFilter) return;
    const base = 70 + speed01 * 240 + (thrusting ? 60 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, this.ctx.currentTime, 0.05);
    if (this.engineSub) this.engineSub.frequency.setTargetAtTime(base * 0.5, this.ctx.currentTime, 0.05);
    this.engineFilter.frequency.setTargetAtTime(700 + speed01 * 1800, this.ctx.currentTime, 0.05);
  }

  stopEngine() {
    if (this.engineGain && this.ctx) {
      const g = this.engineGain;
      g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
      const osc = this.engineOsc, sub = this.engineSub;
      setTimeout(() => {
        try { osc?.stop(); sub?.stop(); } catch { /* already stopped */ }
      }, 300);
    }
    this.engineOsc = this.engineSub = null;
    this.engineGain = this.engineFilter = null;
    this.stopMusic();
  }

  // ---- one-shots ---------------------------------------------------------

  blip(freq: number, dur = 0.1, type: OscType = "square", vol = 0.25) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(this.master);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  private noise(dur: number, filterType: BiquadFilterType, from: number, to: number, vol: number) {
    const ctx = this.ensure();
    if (!ctx || !this.master || !this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(from, ctx.currentTime);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, to), ctx.currentTime + dur);
    const g = ctx.createGain();
    g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start();
    src.stop(ctx.currentTime + dur);
  }

  whoosh() {
    this.noise(0.4, "highpass", 400, 3000, 0.3);
  }
  crash() {
    this.noise(0.35, "lowpass", 1800, 200, 0.4);
    this.blip(90, 0.25, "sawtooth", 0.3);
  }
  ulti() {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(200, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(1400, ctx.currentTime + 0.4);
    g.gain.value = 0.3;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
    o.connect(g);
    g.connect(this.master);
    o.start();
    o.stop(ctx.currentTime + 0.5);
  }
  fanfare() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => setTimeout(() => this.blip(n, 0.25, "square", 0.28), i * 130));
  }
  overtake() {
    this.blip(700, 0.08, "square", 0.22);
    setTimeout(() => this.blip(1050, 0.1, "square", 0.22), 70);
  }
  perfect() {
    [660, 880, 1320].forEach((n, i) => setTimeout(() => this.blip(n, 0.14, "triangle", 0.25), i * 70));
  }
  uiClick() {
    this.blip(520, 0.05, "square", 0.18);
  }

  // ---- music -------------------------------------------------------------

  private startMusic() {
    if (this.musicTimer != null) return;
    // A-minor-ish arcade arp + bass pulse.
    const bass = [110, 110, 146.83, 130.81];
    const arp = [220, 329.63, 440, 329.63, 261.63, 392, 523.25, 392];
    this.musicStep = 0;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.master) return;
      const step = this.musicStep++;
      if (step % 2 === 0) this.blip(bass[(step / 2) % bass.length | 0], 0.18, "triangle", 0.14);
      this.blip(arp[step % arp.length], 0.1, "square", 0.05);
    }, 190);
  }

  private stopMusic() {
    if (this.musicTimer != null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}
