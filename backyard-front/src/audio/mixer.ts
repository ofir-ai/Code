import type { Settings } from '../shared/save';
import cues from './assets/cues.json';
import bank from './assets/cues.ogg';
import home from './assets/home.ogg';
import march from './assets/march.ogg';
import shadow from './assets/shadow.ogg';
import battle from './assets/battle.ogg';

const tracks = { home, march, shadow, battle };
export type Track = keyof typeof tracks;
export type Cue = keyof typeof cues;
type Bus = 'effects' | 'voices' | 'music' | 'ambience';
type Channel = { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode };

function glide(node: GainNode, target: number, seconds = 0.025): void {
  node.gain.setTargetAtTime(target, node.context.currentTime, seconds);
}

function fadeOut(channel: Channel, seconds: number): void {
  const { source, gain } = channel;
  glide(gain, 0, seconds / 5);
  source.stop(source.context.currentTime + seconds);
}

/** One audio graph for the lifetime of the page. The simulation never drives a clock here. */
export class Mixer {
  private readonly master: GainNode;
  private readonly buses: Record<Bus, GainNode>;
  private readonly radio: BiquadFilterNode;
  private readonly duck: GainNode;
  private readonly scores = new Map<Track, Promise<AudioBuffer>>();
  private readonly offsets = new Map<Track, number>();
  private scoreStart = 0;
  private voicesOn = false;
  private bank?: AudioBuffer;
  private track: Track | null = null;
  private score?: Channel;
  private readonly loops = new Map<Cue, Channel>();
  private readonly active = new Set<Channel>();
  private readonly cooldown = new Map<Cue, number>();
  private speaking?: { channel: Channel; priority: number };
  private paused = false;

  constructor(readonly context: AudioContext, settings: Settings) {
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 12;
    limiter.knee.value = 6;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.18;
    this.master = context.createGain();
    this.master.connect(limiter).connect(context.destination);
    this.duck = context.createGain();
    this.duck.connect(this.master);
    this.buses = {
      effects: context.createGain(), music: context.createGain(),
      voices: context.createGain(), ambience: context.createGain(),
    };
    this.buses.music.connect(this.duck);
    this.buses.ambience.connect(this.duck);
    this.buses.effects.connect(this.master);
    this.buses.voices.connect(this.master);
    this.radio = context.createBiquadFilter();
    this.radio.type = 'highpass';
    this.radio.frequency.value = 140;
    this.radio.connect(this.buses.voices);
    this.apply(settings);
    void this.decode(bank).then(buffer => { this.bank = buffer; }).catch(error => console.warn('Audio cues unavailable', error));
  }

  private async decode(url: string): Promise<AudioBuffer> {
    // Production URLs are embedded in the HTML. Vite serves files in development.
    // Some web hosts forbid a page to fetch anything, even what is embedded in it.
    if (url.startsWith('data:')) {
      const text = atob(url.slice(url.indexOf(',') + 1));
      const bytes = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
      return this.context.decodeAudioData(bytes.buffer);
    }
    const response = await fetch(url);
    if (!response.ok) throw new Error('Missing audio asset');
    return this.context.decodeAudioData(await response.arrayBuffer());
  }

  apply(settings: Settings): void {
    this.voicesOn = !settings.muted && settings.masterVolume > 0 && settings.voiceVolume > 0;
    if (!this.voicesOn && this.speaking) this.stopSpeech();
    glide(this.master, settings.muted ? 0 : settings.masterVolume);
    glide(this.buses.voices, settings.voiceVolume);
    glide(this.buses.effects, settings.effectVolume);
    glide(this.buses.ambience, settings.ambientVolume);
    glide(this.buses.music, settings.musicVolume);
  }

  private channel(buffer: AudioBuffer, bus: Bus, volume: number, pan: number, rate: number): Channel {
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    const stereo = this.context.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    stereo.pan.value = pan;
    source.connect(gain).connect(stereo).connect(bus === 'voices' ? this.radio : this.buses[bus]);
    return { source, gain, pan: stereo };
  }

  music(track: Track | null): void {
    if (this.track === track) return;
    if (this.track && this.score) {
      // Resume between skirmishes so that each short fight does not replay the intro.
      const elapsed = this.context.currentTime - this.scoreStart;
      this.offsets.set(this.track, elapsed % this.score.source.buffer!.duration);
      fadeOut(this.score, track ? 1.65 : 0.45);
    }
    this.track = track;
    this.score = undefined;
    if (!track) return;
    let loaded = this.scores.get(track);
    if (!loaded) {
      loaded = this.decode(tracks[track]);
      this.scores.set(track, loaded);
    }
    void loaded.then(buffer => {
      if (this.track !== track || this.score) return;
      const ch = this.channel(buffer, 'music', 0, 0, 1);
      this.score = ch;
      ch.source.loop = true;
      const offset = this.offsets.get(track) ?? 0;
      this.scoreStart = this.context.currentTime - offset;
      ch.source.start(0, offset);
      glide(ch.gain, this.paused ? 0.15 : 0.56, 0.4);
    }).catch(error => console.warn('Soundtrack unavailable', error));
  }

  /** All short samples share a decoded sprite. Cooldowns are in real seconds. */
  play(cue: Cue, volume = 0.3, pan = 0, rate = 1, gap = 0.09, bus: Bus = 'effects'): void {
    if (!this.bank || document.hidden || this.active.size >= 24) return;
    const now = this.context.currentTime;
    if ((this.cooldown.get(cue) ?? 0) > now) return;
    this.cooldown.set(cue, now + gap);
    const ch = this.channel(this.bank, bus, volume, pan, rate);
    this.active.add(ch);
    ch.source.onended = () => this.active.delete(ch);
    ch.source.start(0, ...cues[cue]);
  }

  /** An urgent warning can interrupt an acknowledgement, without queuing stale orders. */
  say(cue: Cue, priority = 1, gap = 2.5): void {
    if (!this.voicesOn || !this.bank || document.hidden || this.paused || (this.speaking && this.speaking.priority >= priority)) return;
    const now = this.context.currentTime;
    if ((this.cooldown.get(cue) ?? 0) > now) return;
    this.cooldown.set(cue, now + gap);
    if (this.speaking) fadeOut(this.speaking.channel, 0.045);
    const channel = this.channel(this.bank, 'voices', 0.95, 0, 1.025);
    this.speaking = { channel, priority };
    glide(this.duck, 0.44, 0.04);
    channel.source.onended = () => {
      if (this.speaking?.channel !== channel) return;
      this.speaking = undefined;
      glide(this.duck, 1, 0.24);
    };
    channel.source.start(0, ...cues[cue]);
  }

  /** One continuous emitter per sound family, even for a large group of units. */
  updateLoops(wanted: ReadonlyMap<Cue, { volume: number; pan: number; rate: number; bus: Bus }>): void {
    if (!this.bank) return;
    for (const [cue, channel] of this.loops) {
      if (!wanted.has(cue)) {
        fadeOut(channel, 0.35);
        this.loops.delete(cue);
      }
    }
    for (const [cue, { volume, pan, rate, bus }] of wanted) {
      let ch = this.loops.get(cue);
      if (!ch) {
        ch = this.channel(this.bank, bus, 0, pan, rate);
        const [start, duration] = cues[cue];
        ch.source.loop = true;
        ch.source.loopStart = start;
        ch.source.loopEnd = start + duration;
        ch.source.start(0, start);
        this.loops.set(cue, ch);
      }
      glide(ch.gain, volume, 0.12);
      ch.pan.pan.setTargetAtTime(pan, this.context.currentTime, 0.12);
      ch.source.playbackRate.setTargetAtTime(rate, this.context.currentTime, 0.16);
    }
  }

  pause(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) this.clearField();
    if (this.score) glide(this.score.gain, paused ? 0.15 : 0.56, 0.18);
  }

  clearField(): void {
    for (const channel of this.active) fadeOut(channel, 0.06);
    this.active.clear();
    for (const channel of this.loops.values()) fadeOut(channel, 0.19);
    this.loops.clear();
    this.cooldown.clear();
    this.stopSpeech();
  }

  private stopSpeech(): void {
    if (this.speaking) fadeOut(this.speaking.channel, 0.05);
    this.speaking = undefined;
    glide(this.duck, 1);
  }
}

/** Unlocked only by real input, including keyboard-only menu navigation. */
export let mixer: Mixer | undefined;

export function installAudio(root: HTMLElement, settings: Settings, inGame: () => boolean): void {
  function unlock(): void {
    if (document.hidden || !window.AudioContext) return;
    if (!mixer) {
      try {
        mixer = new Mixer(new AudioContext({ latencyHint: 'interactive' }), settings);
        if (!inGame()) mixer.music('home');
      } catch (error) {
        console.warn('Sound unavailable', error);
        return;
      }
    }
    // A phone call leaves Safari 'interrupted', which is neither suspended nor running.
    if (mixer.context.state !== 'running') void mixer.context.resume().catch(() => {});
  }
  // A finger counts as a gesture only once it is lifted.
  for (const type of ['pointerdown', 'pointerup', 'touchend'] as const) window.addEventListener(type, unlock, true);
  window.addEventListener('keydown', unlock, true);
  root.addEventListener('click', e => {
    if (e.target instanceof Element && e.target.closest('button')) mixer?.play('click', 0.23, 0, 1.14);
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (!mixer) return;
    if (document.hidden) {
      mixer.clearField();
      void mixer.context.suspend().catch(() => {});
    } else unlock();
  });
}
