import type { SoundMixerState } from './types';

/**
 * Pure offline Web Audio API Ambient Sound Mixer + Gentle Chime Engine.
 * Synthesizes 4 independent calming textures in real-time with zero network files:
 *  - Rain (filtered pink noise + gentle modulated raindrop resonance)
 *  - Brown noise (warm deep integrated noise)
 *  - White noise (softly smoothed air stream)
 *  - Pink noise (balanced 1/f spectrum)
 */
class CockpitAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private gains: Record<'rain' | 'brown' | 'white' | 'pink', GainNode | null> = {
    rain: null,
    brown: null,
    white: null,
    pink: null,
  };
  private sources: AudioBufferSourceNode[] = [];
  private lfo: OscillatorNode | null = null;
  private running = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.ctx) {
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    type: 'white' | 'pink' | 'brown' | 'rain',
    seconds = 4,
  ): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch += 1) {
      const output = buffer.getChannelData(ch);

      if (type === 'white') {
        for (let i = 0; i < length; i += 1) {
          output[i] = (Math.random() * 2 - 1) * 0.25;
        }
      } else if (type === 'brown') {
        let lastOut = 0;
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          output[i] = lastOut * 2.2;
        }
      } else {
        // Paul Kellet's refined pink noise algorithm (also base for soft rain)
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        let b4 = 0;
        let b5 = 0;
        let b6 = 0;
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
          b6 = white * 0.115926;

          if (type === 'rain') {
            // Subtle micro-droplet texture blended into soft pink wash
            const drop = Math.random() > 0.9985 ? (Math.random() * 2 - 1) * 0.18 : 0;
            output[i] = pink * 0.95 + drop;
          } else {
            output[i] = pink;
          }
        }
      }

      // Smooth crossfade at loop seam (first/last 512 samples) to prevent clicks
      const fade = Math.min(512, Math.floor(length / 8));
      for (let i = 0; i < fade; i += 1) {
        const t = i / fade;
        const endIdx = length - fade + i;
        const blended = output[i] * t + output[endIdx] * (1 - t);
        output[i] = blended;
      }
    }

    return buffer;
  }

  private startGraph(state: SoundMixerState): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.running) {
      this.applyLevels(state);
      return;
    }

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(state.masterVolume * 0.75, ctx.currentTime + 0.35);
    master.connect(ctx.destination);
    this.masterGain = master;

    const createTrack = (
      kind: 'rain' | 'brown' | 'white' | 'pink',
      level: number,
      filterType: BiquadFilterType,
      freq: number,
      q = 0.7,
    ) => {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, kind, 5);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;

      const gain = ctx.createGain();
      gain.gain.value = level;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();

      this.sources.push(src);
      this.gains[kind] = gain;
      return filter;
    };

    const rainFilter = createTrack('rain', state.rain, 'bandpass', 1450, 0.55);
    createTrack('brown', state.brown, 'lowpass', 360, 0.6);
    createTrack('white', state.white, 'lowpass', 3200, 0.5);
    createTrack('pink', state.pink, 'lowpass', 2200, 0.5);

    // Slow subtle LFO on rain filter so it breathes naturally like real rain outside
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.11;
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain);
    lfoGain.connect(rainFilter.frequency);
    lfo.start();
    this.lfo = lfo;

    this.running = true;
  }

  private applyLevels(state: SoundMixerState): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(state.masterVolume * 0.75, now, 0.08);
    if (this.gains.rain) this.gains.rain.gain.setTargetAtTime(state.rain, now, 0.08);
    if (this.gains.brown) this.gains.brown.gain.setTargetAtTime(state.brown, now, 0.08);
    if (this.gains.white) this.gains.white.gain.setTargetAtTime(state.white, now, 0.08);
    if (this.gains.pink) this.gains.pink.gain.setTargetAtTime(state.pink, now, 0.08);
  }

  sync(state: SoundMixerState): void {
    if (state.playing) {
      this.startGraph(state);
    } else {
      this.stopMixer();
    }
  }

  stopMixer(): void {
    if (!this.running) return;
    const ctx = this.ctx;
    if (ctx && this.masterGain) {
      try {
        this.masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      } catch {
        // Ignore ramp error
      }
    }
    const sourcesToStop = [...this.sources];
    const lfoToStop = this.lfo;
    this.sources = [];
    this.lfo = null;
    this.gains = { rain: null, brown: null, white: null, pink: null };
    this.masterGain = null;
    this.running = false;

    window.setTimeout(() => {
      sourcesToStop.forEach((s) => {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // Ignore already stopped
        }
      });
      if (lfoToStop) {
        try {
          lfoToStop.stop();
          lfoToStop.disconnect();
        } catch {
          // Ignore
        }
      }
    }, 180);
  }

  /** Soft warm 2-note chime played offline when a focus block or sequence step completes. */
  playGentleChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25]; // C5 -> E5 soft bell interval
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.16 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.95);
    });
  }
}

export const cockpitAudio = new CockpitAudioEngine();
