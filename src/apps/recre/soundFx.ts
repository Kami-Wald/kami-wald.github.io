let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) sharedCtx = new Ctor();
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume();
  }
  return sharedCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  options: {
    type?: OscillatorType;
    gain?: number;
    endFreq?: number;
    delaySec?: number;
  } = {},
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + (options.delaySec ?? 0);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = options.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, now);
  if (options.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, options.endFreq), now + durationSec);
  }
  const peak = options.gain ?? 0.08;
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(peak, now + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export type RecreSfxName =
  | 'tap'
  | 'card'
  | 'slide'
  | 'merge'
  | 'clear'
  | 'flag'
  | 'drop'
  | 'win'
  | 'lose'
  | 'chime';

export function playRecreSfx(name: RecreSfxName, enabled: boolean) {
  if (!enabled) return;
  try {
    switch (name) {
      case 'tap':
        playTone(520, 0.055, { type: 'triangle', gain: 0.055, endFreq: 380 });
        break;
      case 'card':
        playTone(320, 0.06, { type: 'triangle', gain: 0.065, endFreq: 640 });
        break;
      case 'slide':
        playTone(280, 0.075, { type: 'sine', gain: 0.055, endFreq: 420 });
        break;
      case 'merge':
        playTone(440, 0.09, { type: 'sine', gain: 0.075, endFreq: 660 });
        break;
      case 'clear':
        playTone(523.25, 0.11, { type: 'sine', gain: 0.075 });
        playTone(659.25, 0.13, { type: 'sine', gain: 0.075, delaySec: 0.06 });
        playTone(783.99, 0.16, { type: 'sine', gain: 0.07, delaySec: 0.12 });
        break;
      case 'flag':
        playTone(620, 0.06, { type: 'triangle', gain: 0.05, endFreq: 740 });
        break;
      case 'drop':
        playTone(240, 0.08, { type: 'sine', gain: 0.085, endFreq: 130 });
        break;
      case 'win':
        playTone(523.25, 0.14, { type: 'sine', gain: 0.08 });
        playTone(659.25, 0.14, { type: 'sine', gain: 0.08, delaySec: 0.1 });
        playTone(783.99, 0.16, { type: 'sine', gain: 0.08, delaySec: 0.2 });
        playTone(1046.5, 0.34, { type: 'sine', gain: 0.09, delaySec: 0.31 });
        break;
      case 'lose':
        playTone(330, 0.16, { type: 'triangle', gain: 0.07, endFreq: 260 });
        playTone(240, 0.24, { type: 'triangle', gain: 0.065, endFreq: 165, delaySec: 0.15 });
        break;
      case 'chime':
        playTone(587.33, 0.35, { type: 'sine', gain: 0.09 });
        playTone(880, 0.5, { type: 'sine', gain: 0.08, delaySec: 0.18 });
        break;
    }
  } catch {
    // Ignore audio context restrictions
  }
}
