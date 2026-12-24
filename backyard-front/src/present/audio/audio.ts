import type { Settings } from '../../shared/save';

/**
 * Procedural sound. Every effect is synthesised from oscillators and one noise
 * buffer when it plays; there are no audio files. If the browser offers no
 * AudioContext, everything here quietly does nothing.
 */

type Volumes = Pick<Settings, 'masterVolume' | 'effectsVolume' | 'ambienceVolume'>;

interface Voice {
  ctx: AudioContext;
  out: AudioNode;
  t: number;
  /** Small random pitch factor, so repeats do not sound mechanical. */
  p: number;
  noise: AudioBuffer;
}

interface ToneOptions {
  type?: OscillatorType;
  /** Start and optional end frequency. */
  f: number;
  to?: number;
  gain?: number;
  at?: number;
  attack?: number;
  dur: number;
}

function tone(v: Voice, o: ToneOptions): void {
  const t = v.t + (o.at ?? 0);
  const osc = v.ctx.createOscillator();
  const g = v.ctx.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f * v.p, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to * v.p), t + o.dur);
  const peak = o.gain ?? 0.3;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + (o.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g).connect(v.out);
  osc.start(t);
  osc.stop(t + o.dur + 0.03);
}

interface NoiseOptions {
  filter: BiquadFilterType;
  f: number;
  to?: number;
  q?: number;
  gain?: number;
  at?: number;
  attack?: number;
  dur: number;
}

function hiss(v: Voice, o: NoiseOptions): void {
  const t = v.t + (o.at ?? 0);
  const src = v.ctx.createBufferSource();
  src.buffer = v.noise;
  const flt = v.ctx.createBiquadFilter();
  flt.type = o.filter;
  flt.Q.value = o.q ?? 0.8;
  flt.frequency.setValueAtTime(o.f * v.p, t);
  if (o.to) flt.frequency.exponentialRampToValueAtTime(Math.max(30, o.to * v.p), t + o.dur);
  const g = v.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, t + (o.attack ?? 0.003));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(flt).connect(g).connect(v.out);
  src.start(t, Math.random() * 0.8);
  src.stop(t + o.dur + 0.03);
}

/** Hollow plastic knock, the signature sound of the interface. */
const knock = (v: Voice, f: number, gain = 0.25, at = 0): void => {
  tone(v, { type: 'triangle', f, to: f * 0.72, gain, dur: 0.07, at });
  hiss(v, { filter: 'bandpass', f: f * 3.1, q: 3, gain: gain * 0.5, dur: 0.03, at });
};
const chord = (v: Voice, notes: readonly number[], step: number, dur: number, gain: number, type: OscillatorType = 'triangle'): void =>
  notes.forEach((f, i) => tone(v, { type, f, gain, dur, at: i * step, attack: 0.012 }));

const SOUNDS = {
  click: (v: Voice) => knock(v, 520, 0.16),
  error: (v: Voice) => {
    tone(v, { type: 'square', f: 196, gain: 0.07, dur: 0.1 });
    tone(v, { type: 'square', f: 147, gain: 0.08, dur: 0.16, at: 0.09 });
  },
  selectUnit: (v: Voice) => {
    knock(v, 640, 0.18);
    knock(v, 860, 0.12, 0.05);
  },
  selectWorker: (v: Voice) => {
    knock(v, 420, 0.2);
    tone(v, { type: 'triangle', f: 1250, gain: 0.06, dur: 0.09, at: 0.03 });
  },
  selectVehicle: (v: Voice) => {
    for (let i = 0; i < 4; i++) knock(v, 300 + i * 34, 0.12, i * 0.035);
  },
  selectBuilding: (v: Voice) => {
    tone(v, { type: 'triangle', f: 210, to: 150, gain: 0.25, dur: 0.12 });
    knock(v, 330, 0.12, 0.02);
  },
  ackMove: (v: Voice) => {
    tone(v, { type: 'square', f: 540, gain: 0.05, dur: 0.05 });
    tone(v, { type: 'square', f: 720, gain: 0.055, dur: 0.07, at: 0.06 });
    hiss(v, { filter: 'bandpass', f: 2400, q: 1, gain: 0.05, dur: 0.12 });
  },
  ackAttack: (v: Voice) => {
    tone(v, { type: 'square', f: 720, gain: 0.06, dur: 0.05 });
    tone(v, { type: 'square', f: 540, gain: 0.06, dur: 0.05, at: 0.055 });
    tone(v, { type: 'square', f: 810, gain: 0.065, dur: 0.09, at: 0.11 });
    hiss(v, { filter: 'bandpass', f: 2100, q: 1, gain: 0.06, dur: 0.18 });
  },
  ackWorker: (v: Voice) => {
    knock(v, 480, 0.18);
    knock(v, 480, 0.12, 0.08);
  },
  ackVehicle: (v: Voice) => {
    for (let i = 0; i < 7; i++) hiss(v, { filter: 'bandpass', f: 1500 + i * 60, q: 8, gain: 0.16, dur: 0.02, at: i * 0.032 });
    tone(v, { type: 'sawtooth', f: 90, to: 130, gain: 0.08, dur: 0.24 });
  },
  rally: (v: Voice) => {
    tone(v, { type: 'triangle', f: 660, gain: 0.12, dur: 0.08 });
    tone(v, { type: 'triangle', f: 990, gain: 0.12, dur: 0.12, at: 0.07 });
  },
  queue: (v: Voice) => {
    knock(v, 380, 0.18);
    knock(v, 570, 0.16, 0.06);
  },
  place: (v: Voice) => {
    tone(v, { type: 'triangle', f: 160, to: 80, gain: 0.4, dur: 0.16 });
    hiss(v, { filter: 'lowpass', f: 900, to: 200, gain: 0.25, dur: 0.18 });
    knock(v, 620, 0.14, 0.05);
  },
  dismantle: (v: Voice) => {
    for (let i = 0; i < 6; i++) knock(v, 300 + Math.random() * 500, 0.16, i * 0.05);
  },
  rifle: (v: Voice) => {
    hiss(v, { filter: 'bandpass', f: 2600, to: 900, q: 0.7, gain: 0.34, dur: 0.07 });
    tone(v, { type: 'square', f: 420, to: 110, gain: 0.1, dur: 0.05 });
  },
  mg: (v: Voice) => {
    hiss(v, { filter: 'bandpass', f: 1900, to: 700, q: 0.8, gain: 0.36, dur: 0.06 });
    tone(v, { type: 'square', f: 300, to: 90, gain: 0.12, dur: 0.05 });
  },
  lob: (v: Voice) => {
    tone(v, { f: 190, to: 70, gain: 0.5, dur: 0.18 });
    hiss(v, { filter: 'lowpass', f: 1300, to: 300, gain: 0.24, dur: 0.14 });
  },
  cannon: (v: Voice) => {
    tone(v, { f: 150, to: 38, gain: 0.7, dur: 0.34 });
    hiss(v, { filter: 'lowpass', f: 2600, to: 240, gain: 0.5, dur: 0.26 });
  },
  spray: (v: Voice) => hiss(v, { filter: 'highpass', f: 3000, to: 4600, gain: 0.13, attack: 0.04, dur: 0.34 }),
  zap: (v: Voice) => {
    tone(v, { type: 'sawtooth', f: 1900, to: 120, gain: 0.16, dur: 0.17 });
    for (let i = 0; i < 5; i++) hiss(v, { filter: 'highpass', f: 2600, gain: 0.26, dur: 0.018, at: i * 0.026 + Math.random() * 0.01 });
    tone(v, { type: 'square', f: 100, gain: 0.1, dur: 0.2 });
  },
  bite: (v: Voice) => {
    hiss(v, { filter: 'bandpass', f: 1100, q: 5, gain: 0.3, dur: 0.028 });
    hiss(v, { filter: 'bandpass', f: 760, q: 5, gain: 0.34, dur: 0.035, at: 0.035 });
  },
  acid: (v: Voice) => {
    tone(v, { f: 300, to: 720, gain: 0.13, dur: 0.12 });
    hiss(v, { filter: 'bandpass', f: 1500, to: 3200, q: 2, gain: 0.14, dur: 0.16 });
  },
  boom: (v: Voice) => {
    tone(v, { f: 120, to: 34, gain: 0.75, dur: 0.42 });
    hiss(v, { filter: 'lowpass', f: 1900, to: 140, gain: 0.55, dur: 0.38 });
  },
  pop: (v: Voice) => {
    hiss(v, { filter: 'bandpass', f: 1700, to: 420, q: 0.6, gain: 0.55, dur: 0.12 });
    tone(v, { f: 240, to: 60, gain: 0.4, dur: 0.16 });
    for (let i = 0; i < 3; i++) hiss(v, { filter: 'highpass', f: 2600, gain: 0.12, dur: 0.02, at: 0.06 + Math.random() * 0.12 });
  },
  splat: (v: Voice) => hiss(v, { filter: 'lowpass', f: 1400, to: 260, q: 4, gain: 0.3, dur: 0.16 }),
  hammer: (v: Voice) => knock(v, 760, 0.16),
  scrape: (v: Voice) => hiss(v, { filter: 'bandpass', f: 1500, to: 2300, q: 2.4, gain: 0.12, attack: 0.03, dur: 0.12 }),
  deliver: (v: Voice) => {
    knock(v, 520, 0.16);
    tone(v, { type: 'triangle', f: 1046, gain: 0.09, dur: 0.12, at: 0.03 });
    tone(v, { type: 'triangle', f: 1568, gain: 0.07, dur: 0.16, at: 0.09 });
  },
  trained: (v: Voice) => {
    knock(v, 300, 0.2);
    chord(v, [523, 784], 0.08, 0.16, 0.1);
  },
  complete: (v: Voice) => {
    knock(v, 260, 0.22);
    chord(v, [392, 523, 659], 0.075, 0.24, 0.12);
  },
  collapse: (v: Voice) => {
    hiss(v, { filter: 'lowpass', f: 1200, to: 120, gain: 0.6, dur: 0.7 });
    for (let i = 0; i < 9; i++) knock(v, 160 + Math.random() * 420, 0.2, Math.random() * 0.5);
  },
  toyDeath: (v: Voice) => {
    knock(v, 520, 0.3);
    knock(v, 340, 0.24, 0.09);
    knock(v, 250, 0.16, 0.16);
  },
  antDeath: (v: Voice) => {
    hiss(v, { filter: 'bandpass', f: 2300, q: 3, gain: 0.34, dur: 0.05 });
    tone(v, { type: 'sawtooth', f: 900, to: 260, gain: 0.05, dur: 0.16, at: 0.02 });
  },
  heal: (v: Voice) => tone(v, { f: 760, to: 1100, gain: 0.06, dur: 0.18, attack: 0.04 }),
  horn: (v: Voice) => {
    for (const [f, at] of [[220, 0], [277, 0.24], [330, 0.48]] as const) {
      tone(v, { type: 'sawtooth', f, gain: 0.12, dur: 0.42, at, attack: 0.05 });
      tone(v, { type: 'square', f: f * 1.005, gain: 0.05, dur: 0.42, at, attack: 0.05 });
    }
  },
  alarm: (v: Voice) => {
    for (let i = 0; i < 3; i++) {
      tone(v, { type: 'square', f: 880, gain: 0.07, dur: 0.09, at: i * 0.17 });
      tone(v, { type: 'square', f: 660, gain: 0.07, dur: 0.08, at: i * 0.17 + 0.085 });
    }
  },
  message: (v: Voice) => {
    hiss(v, { filter: 'bandpass', f: 1900, q: 1.4, gain: 0.12, dur: 0.09 });
    tone(v, { type: 'square', f: 1250, gain: 0.03, dur: 0.05, at: 0.08 });
  },
  objective: (v: Voice) => chord(v, [523, 659, 784, 1046], 0.085, 0.3, 0.13),
  capture: (v: Voice) => chord(v, [392, 523, 784], 0.1, 0.32, 0.13),
  lost: (v: Voice) => chord(v, [392, 311, 233], 0.12, 0.34, 0.13),
  rescue: (v: Voice) => chord(v, [587, 740, 880], 0.07, 0.26, 0.12),
  victory: (v: Voice) => {
    chord(v, [392, 523, 659, 784], 0.13, 0.5, 0.17);
    for (const f of [523, 659, 784, 1046]) tone(v, { type: 'triangle', f, gain: 0.13, dur: 1.5, at: 0.56, attack: 0.03 });
    for (let i = 0; i < 6; i++) hiss(v, { filter: 'highpass', f: 1800, gain: 0.14, dur: 0.06, at: i * 0.065 });
  },
  defeat: (v: Voice) => {
    chord(v, [392, 370, 311, 233], 0.26, 0.6, 0.15, 'sawtooth');
    tone(v, { f: 98, to: 49, gain: 0.4, dur: 1.4, at: 0.9 });
  },
} as const;

export type SoundName = keyof typeof SOUNDS;

/** Minimum gap between two plays of the same sound, in seconds. */
const GAP: Partial<Record<SoundName, number>> = {
  rifle: 0.045, mg: 0.05, bite: 0.05, spray: 0.16, zap: 0.08, acid: 0.07, antDeath: 0.05, toyDeath: 0.06, splat: 0.07, pop: 0.05, boom: 0.06, hammer: 0.13,
  scrape: 0.16, deliver: 0.09, alarm: 5, heal: 0.3, message: 0.4, horn: 1.5, error: 0.12, collapse: 0.12,
};
const MAX_VOICES = 26;

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private effects!: GainNode;
  private ambience!: GainNode;
  private noise!: AudioBuffer;
  private readonly last = new Map<SoundName, number>();
  private voices: number[] = [];
  private nextBird = 2;
  private nextCricket = 0;
  private wind: AudioBufferSourceNode | null = null;
  private disposed = false;
  /** Listener position in tiles and the visible width, for distance falloff. */
  private ear = { x: 0, y: 0, span: 28 };

  constructor(private volumes: Volumes, private readonly night: boolean) {
    const active = (navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
    if (active) this.start();
    else {
      window.addEventListener('pointerdown', this.start, { once: true, capture: true });
      window.addEventListener('keydown', this.start, { once: true, capture: true });
    }
  }

  private readonly start = (): void => {
    window.removeEventListener('pointerdown', this.start, { capture: true });
    window.removeEventListener('keydown', this.start, { capture: true });
    if (this.ctx || this.disposed) return;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.ratio.value = 6;
      this.master = ctx.createGain();
      this.effects = ctx.createGain();
      this.ambience = ctx.createGain();
      this.effects.connect(this.master);
      this.ambience.connect(this.master);
      this.master.connect(limiter).connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 1.6, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.setVolumes(this.volumes);
      this.startWind();
      void ctx.resume?.().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
  };

  private startWind(): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 260;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 0.11;
    depth.gain.value = 0.025;
    lfo.connect(depth).connect(g.gain);
    src.connect(f).connect(g).connect(this.ambience);
    src.start();
    lfo.start();
    this.wind = src;
  }

  setVolumes(v: Volumes): void {
    this.volumes = v;
    if (!this.ctx) return;
    this.master.gain.value = v.masterVolume;
    this.effects.gain.value = v.effectsVolume;
    this.ambience.gain.value = v.ambienceVolume;
  }

  listen(x: number, y: number, span: number): void {
    this.ear.x = x;
    this.ear.y = y;
    this.ear.span = span;
  }

  /** Play a sound; with a position it is panned and fades with distance. */
  play(name: SoundName, x?: number, y?: number, gain = 1): void {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running' || this.volumes.masterVolume * this.volumes.effectsVolume <= 0) return;
    const now = ctx.currentTime;
    const prev = this.last.get(name) ?? -1;
    if (now - prev < (GAP[name] ?? 0.03)) return;
    this.voices = this.voices.filter((t) => t > now);
    if (this.voices.length >= MAX_VOICES && x !== undefined) return;
    let level = gain;
    let pan = 0;
    if (x !== undefined && y !== undefined) {
      const dx = (x - this.ear.x) / (this.ear.span / 2);
      const dy = (y - this.ear.y) / (this.ear.span / 2.6);
      const d = Math.hypot(dx, dy);
      level *= d < 0.6 ? 1 : Math.max(0, 1 - (d - 0.6) / 1.5);
      level *= 28 / Math.max(20, this.ear.span);
      if (level < 0.03) return;
      pan = Math.max(-0.8, Math.min(0.8, dx * 0.6));
    }
    this.last.set(name, now);
    this.voices.push(now + 0.25);
    const g = ctx.createGain();
    g.gain.value = level;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(this.effects);
    } else g.connect(this.effects);
    SOUNDS[name]({ ctx, out: g, t: now, p: 0.94 + Math.random() * 0.12, noise: this.noise });
    // Let the graph be collected once the longest tail is over.
    setTimeout(() => g.disconnect(), 2600);
  }

  /** Schedules birds by day and crickets by night. */
  update(dt: number, paused: boolean): void {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running' || paused || this.volumes.ambienceVolume <= 0) return;
    if (this.night) {
      this.nextCricket -= dt;
      if (this.nextCricket <= 0) {
        this.nextCricket = 0.7 + Math.random() * 0.9;
        const v: Voice = { ctx, out: this.ambience, t: ctx.currentTime, p: 0.97 + Math.random() * 0.06, noise: this.noise };
        for (let i = 0; i < 4; i++) tone(v, { type: 'triangle', f: 4300, gain: 0.018, dur: 0.035, at: i * 0.052 });
      }
      return;
    }
    this.nextBird -= dt;
    if (this.nextBird > 0) return;
    this.nextBird = 3.5 + Math.random() * 7;
    const v: Voice = { ctx, out: this.ambience, t: ctx.currentTime, p: 0.85 + Math.random() * 0.4, noise: this.noise };
    const n = 2 + Math.floor(Math.random() * 5);
    const up = Math.random() < 0.5;
    for (let i = 0; i < n; i++) tone(v, { f: up ? 2500 : 3500, to: up ? 3600 : 2600, gain: 0.03, dur: 0.09, at: i * (0.11 + Math.random() * 0.03), attack: 0.015 });
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener('pointerdown', this.start, { capture: true });
    window.removeEventListener('keydown', this.start, { capture: true });
    try {
      this.wind?.stop();
    } catch {
      // Already stopped.
    }
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}
