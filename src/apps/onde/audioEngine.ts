import {
  DEFAULT_BACKGROUND_MIX,
  normalizeEffects,
  type AmbienceKind,
  type OndeAnalysisResult,
  type OndeEditState,
  type OndeSfxKind,
} from './types';

let sharedAudioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export async function decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  const ctx = getAudioContext();
  return ctx.decodeAudioData(arrayBuffer.slice(0));
}

export function formatTimecode(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const hundredths = Math.floor((safe - Math.floor(safe)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function formatDurationShort(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.round(safe % 60);
  if (mins === 0) return `${secs} s`;
  return `${mins} min ${String(secs).padStart(2, '0')} s`;
}

export function extractWaveformPeaks(buffer: AudioBuffer, bucketCount: number): Float32Array {
  const count = Math.max(64, Math.min(4096, Math.round(bucketCount)));
  const peaks = new Float32Array(count);
  const numChannels = buffer.numberOfChannels;
  const totalSamples = buffer.length;
  if (totalSamples === 0 || numChannels === 0) return peaks;

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c += 1) {
    channels.push(buffer.getChannelData(c));
  }

  const samplesPerBucket = totalSamples / count;
  for (let i = 0; i < count; i += 1) {
    const start = Math.floor(i * samplesPerBucket);
    const end = Math.min(totalSamples, Math.max(start + 1, Math.floor((i + 1) * samplesPerBucket)));
    const step = Math.max(1, Math.floor((end - start) / 48));
    let maxAmp = 0;
    for (let s = start; s < end; s += step) {
      let sum = 0;
      for (let c = 0; c < numChannels; c += 1) {
        sum += Math.abs(channels[c][s]);
      }
      const avg = sum / numChannels;
      if (avg > maxAmp) maxAmp = avg;
    }
    peaks[i] = maxAmp;
  }
  return peaks;
}

export interface DetectedSilence {
  start: number;
  end: number;
  cutStart: number;
  cutEnd: number;
}

export function detectSilences(
  buffer: AudioBuffer,
  thresholdDb: number,
  minDurationSec: number,
  keepPaddingSec: number,
  trimStart = 0,
  trimEnd = buffer.duration,
): DetectedSilence[] {
  const sr = buffer.sampleRate;
  const startSample = Math.max(0, Math.floor(trimStart * sr));
  const endSample = Math.min(buffer.length, Math.floor((trimEnd || buffer.duration) * sr));
  if (endSample <= startSample) return [];

  const thresholdAmp = Math.pow(10, thresholdDb / 20);
  const windowSec = 0.02;
  const windowSamples = Math.max(1, Math.floor(windowSec * sr));
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;

  const results: DetectedSilence[] = [];
  let inSilence = false;
  let silenceStartSec = 0;

  for (let s = startSample; s < endSample; s += windowSamples) {
    const wEnd = Math.min(endSample, s + windowSamples);
    let sumSq = 0;
    const count = wEnd - s;
    for (let i = s; i < wEnd; i += 2) {
      const sample = ch1 ? 0.5 * (ch0[i] + ch1[i]) : ch0[i];
      sumSq += sample * sample;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, count / 2));
    const t = s / sr;

    if (rms < thresholdAmp) {
      if (!inSilence) {
        inSilence = true;
        silenceStartSec = t;
      }
    } else if (inSilence) {
      const silenceEndSec = t;
      const dur = silenceEndSec - silenceStartSec;
      if (dur >= minDurationSec) {
        const halfPad = keepPaddingSec / 2;
        const cutStart = Math.min(silenceEndSec, silenceStartSec + halfPad);
        const cutEnd = Math.max(cutStart, silenceEndSec - halfPad);
        if (cutEnd - cutStart >= 0.08) {
          results.push({ start: silenceStartSec, end: silenceEndSec, cutStart, cutEnd });
        }
      }
      inSilence = false;
    }
  }

  if (inSilence) {
    const silenceEndSec = endSample / sr;
    const dur = silenceEndSec - silenceStartSec;
    if (dur >= minDurationSec) {
      const cutStart = Math.min(silenceEndSec, silenceStartSec + keepPaddingSec * 0.5);
      const cutEnd = silenceEndSec;
      if (cutEnd - cutStart >= 0.08) {
        results.push({ start: silenceStartSec, end: silenceEndSec, cutStart, cutEnd });
      }
    }
  }

  return results;
}

// ── BPM & Musical Key / Dominant Pitch Analyzer (100% offline DSP) ──

const NOTE_NAMES_FR = ['Do', 'Do#', 'Ré', 'Ré#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

/**
 * Analyzes an AudioBuffer offline to estimate tempo (BPM) via onset-energy autocorrelation
 * and musical key / dominant note via Goertzel chromagram energy across octaves 2..5.
 */
export function analyzeBpmAndKey(buffer: AudioBuffer): OndeAnalysisResult {
  const sr = buffer.sampleRate;
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const maxAnalyzeSamples = Math.min(buffer.length, Math.floor(sr * 45));

  // 1) Tempo / BPM estimation from positive energy flux envelope (100 fps)
  const frameRate = 100;
  const hop = Math.max(1, Math.floor(sr / frameRate));
  const numFrames = Math.floor(maxAnalyzeSamples / hop);
  const energies = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f += 1) {
    const start = f * hop;
    const end = Math.min(maxAnalyzeSamples, start + hop);
    let sum = 0;
    for (let i = start; i < end; i += 4) {
      const s = ch1 ? 0.5 * (ch0[i] + ch1[i]) : ch0[i];
      sum += s * s;
    }
    energies[f] = Math.sqrt(sum / Math.max(1, (end - start) / 4));
  }

  const onset = new Float32Array(numFrames);
  for (let f = 1; f < numFrames; f += 1) {
    const diff = energies[f] - energies[f - 1];
    onset[f] = diff > 0 ? diff : 0;
  }

  let bestBpm: number | null = null;
  let bpmConfidence: 'haute' | 'moyenne' | 'faible' = 'faible';

  if (numFrames > 220) {
    // Test lags corresponding to 65..175 BPM
    const minLag = Math.floor((60 / 175) * frameRate);
    const maxLag = Math.min(Math.floor(numFrames / 2), Math.ceil((60 / 65) * frameRate));
    let bestScore = 0;
    let avgScore = 0;
    let countLags = 0;
    let bestLag = minLag;

    for (let lag = minLag; lag <= maxLag; lag += 1) {
      let corr = 0;
      const limit = numFrames - lag;
      for (let i = 0; i < limit; i += 1) {
        corr += onset[i] * onset[i + lag];
      }
      const norm = corr / Math.max(1, limit);
      avgScore += norm;
      countLags += 1;
      if (norm > bestScore) {
        bestScore = norm;
        bestLag = lag;
      }
    }

    const mean = avgScore / Math.max(1, countLags);
    const ratio = mean > 0 ? bestScore / mean : 0;
    if (bestScore > 0.00001 && ratio > 1.15) {
      let bpm = Math.round((60 * frameRate) / bestLag);
      while (bpm < 72) bpm *= 2;
      while (bpm > 172) bpm = Math.round(bpm / 2);
      bestBpm = bpm;
      bpmConfidence = ratio > 1.8 ? 'haute' : ratio > 1.35 ? 'moyenne' : 'faible';
    }
  }

  // 2) Musical Key & Dominant Note via multi-window Goertzel chromagram (MIDI 48..83 = C3..B5)
  const chroma = new Float32Array(12);
  const windowSize = 2048;
  const sampleWindows = 14;
  const stride = Math.max(windowSize, Math.floor((maxAnalyzeSamples - windowSize) / Math.max(1, sampleWindows)));
  const notePower = new Float32Array(36); // MIDI 48..83

  const goertzel = (offset: number, targetFreq: number): number => {
    const k = Math.round((windowSize * targetFreq) / sr);
    const omega = (2 * Math.PI * k) / windowSize;
    const coeff = 2 * Math.cos(omega);
    let sPrev = 0;
    let sPrev2 = 0;
    for (let i = 0; i < windowSize; i += 2) {
      const idx = offset + i;
      if (idx >= maxAnalyzeSamples) break;
      const sample = ch1 ? 0.5 * (ch0[idx] + ch1[idx]) : ch0[idx];
      const win = 0.5 * (1 - Math.cos((2 * Math.PI * i) / windowSize));
      const s = sample * win + coeff * sPrev - sPrev2;
      sPrev2 = sPrev;
      sPrev = s;
    }
    return Math.max(0, sPrev2 * sPrev2 + sPrev * sPrev - coeff * sPrev * sPrev2);
  };

  for (let w = 0; w < sampleWindows; w += 1) {
    const off = w * stride;
    if (off + windowSize >= maxAnalyzeSamples) break;
    // Skip silent windows
    let winEnergy = 0;
    for (let i = 0; i < windowSize; i += 16) {
      const v = ch0[off + i];
      winEnergy += v * v;
    }
    if (winEnergy < 0.0005) continue;

    for (let n = 0; n < 36; n += 1) {
      const midi = 48 + n;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const p = goertzel(off, freq);
      notePower[n] += p;
      chroma[midi % 12] += Math.sqrt(p);
    }
  }

  let domIdx = 0;
  let maxNoteP = 0;
  for (let n = 0; n < 36; n += 1) {
    if (notePower[n] > maxNoteP) {
      maxNoteP = notePower[n];
      domIdx = n;
    }
  }

  const domMidi = 48 + domIdx;
  const domOctave = Math.floor(domMidi / 12) - 1;
  const dominantNote =
    maxNoteP > 0 ? `${NOTE_NAMES_FR[domMidi % 12]}${domOctave}` : 'Indéterminée';
  const dominantHz =
    maxNoteP > 0 ? Math.round(440 * Math.pow(2, (domMidi - 69) / 12)) : null;

  // Correlate chroma against Krumhansl major/minor key profiles
  let bestKey = 'Indéterminée';
  let bestKeyScore = -Infinity;
  const chromaSum = chroma.reduce((a, b) => a + b, 0);
  if (chromaSum > 0.01) {
    for (let root = 0; root < 12; root += 1) {
      let majScore = 0;
      let minScore = 0;
      for (let i = 0; i < 12; i += 1) {
        const val = chroma[(root + i) % 12];
        majScore += val * MAJOR_PROFILE[i];
        minScore += val * MINOR_PROFILE[i];
      }
      if (majScore > bestKeyScore) {
        bestKeyScore = majScore;
        bestKey = `${NOTE_NAMES_FR[root]} majeur`;
      }
      if (minScore > bestKeyScore) {
        bestKeyScore = minScore;
        bestKey = `${NOTE_NAMES_FR[root]} mineur`;
      }
    }
  }

  return {
    bpm: bestBpm,
    bpmConfidence,
    musicalKey: bestKey,
    dominantNote,
    dominantHz,
  };
}

// ── Synthesized SFX & Censor Beep Engine (100% offline) ──

function fillSfxSamples(
  kind: OndeSfxKind,
  outL: Float32Array,
  outR: Float32Array,
  sr: number,
) {
  const len = outL.length;
  let seed = 48271;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };

  if (kind === 'censor-beep') {
    const fade = Math.min(Math.floor(sr * 0.012), Math.floor(len * 0.15));
    for (let i = 0; i < len; i += 1) {
      let env = 1;
      if (i < fade) env = i / Math.max(1, fade);
      else if (len - 1 - i < fade) env = (len - 1 - i) / Math.max(1, fade);
      const s = Math.sin(2 * Math.PI * 1000 * (i / sr)) * 0.55 * env;
      outL[i] = s;
      outR[i] = s;
    }
    return;
  }

  if (kind === 'chime') {
    const freqs = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < len; i += 1) {
      const t = i / sr;
      let s = 0;
      freqs.forEach((f, idx) => {
        const dt = t - idx * 0.065;
        if (dt >= 0) {
          const env = Math.min(1, dt / 0.008) * Math.exp(-dt * 4.2);
          s += Math.sin(2 * Math.PI * f * dt) * env * 0.22;
        }
      });
      outL[i] = s;
      outR[i] = s * 0.96;
    }
    return;
  }

  if (kind === 'whoosh') {
    let lp = 0;
    for (let i = 0; i < len; i += 1) {
      const u = i / Math.max(1, len);
      const env = Math.sin(Math.PI * u);
      const alpha = 0.02 + 0.32 * env * env;
      lp += alpha * (rand() - lp);
      const s = lp * env * 0.85;
      outL[i] = s * (1.15 - u * 0.3);
      outR[i] = s * (0.85 + u * 0.3);
    }
    return;
  }

  if (kind === 'applause') {
    let lpL = 0;
    let lpR = 0;
    for (let i = 0; i < len; i += 1) {
      const u = i / Math.max(1, len);
      const env = Math.min(1, u / 0.12) * Math.pow(1 - u, 1.3);
      const burstL = Math.abs(Math.sin(i * 0.0023)) * 0.5 + 0.5;
      const burstR = Math.abs(Math.cos(i * 0.0029)) * 0.5 + 0.5;
      lpL += 0.22 * (rand() - lpL);
      lpR += 0.22 * (rand() - lpR);
      outL[i] = (rand() * 0.35 + lpL * 0.65) * env * burstL * 0.52;
      outR[i] = (rand() * 0.35 + lpR * 0.65) * env * burstR * 0.52;
    }
    return;
  }

  if (kind === 'tick-tock') {
    const beatSamples = Math.floor(sr * 0.5);
    for (let i = 0; i < len; i += 1) {
      const pos = i % beatSamples;
      const beatIdx = Math.floor(i / beatSamples);
      const t = pos / sr;
      if (t < 0.04) {
        const f = beatIdx % 2 === 0 ? 1150 : 880;
        const env = Math.exp(-t * 95);
        const s = Math.sin(2 * Math.PI * f * t) * env * 0.55;
        outL[i] = s;
        outR[i] = s;
      }
    }
    return;
  }

  if (kind === 'outro-chord') {
    const freqs = [261.63, 329.63, 392.0, 493.88, 523.25];
    for (let i = 0; i < len; i += 1) {
      const t = i / sr;
      const env = Math.min(1, t / 0.04) * Math.exp(-t * 1.9);
      let s = 0;
      for (const f of freqs) {
        s += (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2 * t)) * 0.14;
      }
      outL[i] = s * env;
      outR[i] = s * env * 0.98;
    }
    return;
  }

  // pop-notif
  for (let i = 0; i < len; i += 1) {
    const t = i / sr;
    const f = 520 + t * 1400;
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 14);
    const s = Math.sin(2 * Math.PI * f * t) * env * 0.45;
    outL[i] = s;
    outR[i] = s;
  }
}

// ── Procedural Background Ambience Generator (100% offline) ──

function generateProceduralAmbience(
  kind: Exclude<AmbienceKind, 'none' | 'clip'>,
  length: number,
  sr: number,
): [Float32Array, Float32Array] {
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  let seed = 918273;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };

  if (kind === 'rain') {
    let b0L = 0, b1L = 0, b2L = 0;
    let b0R = 0, b1R = 0, b2R = 0;
    for (let i = 0; i < length; i += 1) {
      const wL = rand();
      const wR = rand();
      b0L = 0.99 * b0L + wL * 0.04;
      b1L = 0.92 * b1L + wL * 0.09;
      b2L = 0.72 * b2L + wL * 0.12;
      b0R = 0.99 * b0R + wR * 0.04;
      b1R = 0.92 * b1R + wR * 0.09;
      b2R = 0.72 * b2R + wR * 0.12;
      left[i] = (b0L + b1L + b2L) * 0.45;
      right[i] = (b0R + b1R + b2R) * 0.45;
    }
    return [left, right];
  }

  if (kind === 'cafe') {
    let lpL = 0;
    let lpR = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / sr;
      const murmur = 0.65 + 0.35 * Math.sin(t * 1.4) * Math.cos(t * 0.73);
      lpL += 0.055 * (rand() - lpL);
      lpR += 0.055 * (rand() - lpR);
      left[i] = lpL * murmur * 0.85;
      right[i] = lpR * murmur * 0.85;
    }
    return [left, right];
  }

  if (kind === 'wind') {
    let lpL = 0;
    let lpR = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / sr;
      const gust = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 0.55), 2);
      const alpha = 0.015 + 0.05 * gust;
      lpL += alpha * (rand() - lpL);
      lpR += alpha * (rand() - lpR);
      left[i] = lpL * gust * 1.1;
      right[i] = lpR * gust * 1.1;
    }
    return [left, right];
  }

  // lofi-pad: warm evolving Rhodes-style ambient chords (Cmaj7 -> Am7 -> Fmaj7 -> G6)
  const chords = [
    [130.81, 196.0, 246.94, 329.63],
    [110.0, 164.81, 220.0, 261.63],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 329.63],
  ];
  const barDur = 3.2;
  for (let i = 0; i < length; i += 1) {
    const t = i / sr;
    const barIdx = Math.floor(t / barDur) % chords.length;
    const barPos = (t % barDur) / barDur;
    const fade = Math.min(1, barPos / 0.14) * Math.min(1, (1 - barPos) / 0.14);
    const notes = chords[barIdx];
    let sL = 0;
    let sR = 0;
    for (let n = 0; n < notes.length; n += 1) {
      const f = notes[n];
      const v = Math.sin(2 * Math.PI * f * t) + 0.18 * Math.sin(2 * Math.PI * f * 2 * t);
      sL += v * (n % 2 === 0 ? 0.12 : 0.08);
      sR += v * (n % 2 === 0 ? 0.08 : 0.12);
    }
    const sway = 0.85 + 0.15 * Math.sin(t * 1.6);
    left[i] = sL * fade * sway;
    right[i] = sR * fade * sway;
  }
  return [left, right];
}

// ── Track Assembler (Concatenate multiple AudioBuffers with Crossfade) ──

export function assembleBuffersWithCrossfade(
  buffers: AudioBuffer[],
  crossfadeSec = 0.4,
): AudioBuffer {
  const ctx = getAudioContext();
  if (buffers.length === 0) return ctx.createBuffer(2, 1, 44100);
  const sr = buffers[0].sampleRate;
  const numCh = Math.max(1, Math.min(2, Math.max(...buffers.map((b) => b.numberOfChannels))));

  // Resample if needed via linear interpolation into uniform sampleRate
  const normalized = buffers.map((buf) => {
    if (buf.sampleRate === sr) return buf;
    const newLen = Math.max(1, Math.round((buf.length * sr) / buf.sampleRate));
    const resampled = ctx.createBuffer(numCh, newLen, sr);
    for (let ch = 0; ch < numCh; ch += 1) {
      const src = buf.getChannelData(Math.min(ch, buf.numberOfChannels - 1));
      const dst = resampled.getChannelData(ch);
      const ratio = buf.length / newLen;
      for (let i = 0; i < newLen; i += 1) {
        const pos = i * ratio;
        const i0 = Math.floor(pos);
        const i1 = Math.min(src.length - 1, i0 + 1);
        const frac = pos - i0;
        dst[i] = src[i0] * (1 - frac) + src[i1] * frac;
      }
    }
    return resampled;
  });

  const fadeSamplesRequested = Math.max(0, Math.floor(crossfadeSec * sr));
  let totalLen = normalized[0].length;
  const overlaps: number[] = [];
  for (let i = 1; i < normalized.length; i += 1) {
    const ov = Math.min(
      fadeSamplesRequested,
      Math.floor(normalized[i - 1].length * 0.45),
      Math.floor(normalized[i].length * 0.45),
    );
    overlaps.push(ov);
    totalLen += normalized[i].length - ov;
  }

  const out = ctx.createBuffer(numCh, Math.max(1, totalLen), sr);
  for (let ch = 0; ch < numCh; ch += 1) {
    const dst = out.getChannelData(ch);
    let cursor = 0;
    for (let bIdx = 0; bIdx < normalized.length; bIdx += 1) {
      const buf = normalized[bIdx];
      const src = buf.getChannelData(Math.min(ch, buf.numberOfChannels - 1));
      const prevOv = bIdx > 0 ? overlaps[bIdx - 1] : 0;
      const nextOv = bIdx < normalized.length - 1 ? overlaps[bIdx] : 0;
      const startWrite = cursor - prevOv;

      for (let i = 0; i < src.length; i += 1) {
        let gain = 1;
        if (prevOv > 0 && i < prevOv) {
          gain = Math.sin((i / prevOv) * (Math.PI / 2)); // equal-power fade in
        }
        if (nextOv > 0 && i >= src.length - nextOv) {
          const remain = src.length - 1 - i;
          gain = Math.min(gain, Math.sin((remain / nextOv) * (Math.PI / 2))); // equal-power fade out
        }
        const writePos = startWrite + i;
        if (writePos >= 0 && writePos < dst.length) {
          dst[writePos] += src[i] * gain;
        }
      }
      cursor = startWrite + src.length;
    }
  }

  return out;
}

/**
 * Compute remaining kept intervals after applying trim and non-destructive cut regions.
 */
export function computeKeptIntervals(
  sourceDuration: number,
  edit: OndeEditState,
): Array<{ start: number; end: number }> {
  const tStart = Math.max(0, Math.min(sourceDuration, edit.trimStart));
  const tEnd =
    edit.trimEnd > tStart && edit.trimEnd <= sourceDuration + 0.01
      ? Math.min(sourceDuration, edit.trimEnd)
      : sourceDuration;

  const cuts = edit.regions
    .filter((r) => r.kind === 'cut')
    .map((r) => ({
      start: Math.max(tStart, Math.min(tEnd, Math.min(r.start, r.end))),
      end: Math.max(tStart, Math.min(tEnd, Math.max(r.start, r.end))),
    }))
    .filter((r) => r.end - r.start > 0.01)
    .sort((a, b) => a.start - b.start);

  const mergedCuts: Array<{ start: number; end: number }> = [];
  for (const c of cuts) {
    const last = mergedCuts[mergedCuts.length - 1];
    if (!last || c.start > last.end) {
      mergedCuts.push({ ...c });
    } else {
      last.end = Math.max(last.end, c.end);
    }
  }

  const kept: Array<{ start: number; end: number }> = [];
  let cursor = tStart;
  for (const cut of mergedCuts) {
    if (cut.start > cursor + 0.005) {
      kept.push({ start: cursor, end: cut.start });
    }
    cursor = Math.max(cursor, cut.end);
  }
  if (tEnd > cursor + 0.005) {
    kept.push({ start: cursor, end: tEnd });
  }
  return kept.length > 0 ? kept : [{ start: tStart, end: Math.max(tStart + 0.05, tEnd) }];
}

export function estimateOutputDuration(sourceDuration: number, edit: OndeEditState): number {
  const fx = normalizeEffects(edit.effects);
  const kept = computeKeptIntervals(sourceDuration, edit);
  const rawDur = kept.reduce((acc, seg) => acc + (seg.end - seg.start), 0);
  const pitchFactor = Math.pow(2, fx.pitchSemitones / 12);
  const totalRate = Math.max(0.35, Math.min(3.0, (fx.speed || 1) * pitchFactor));
  return rawDur / totalRate;
}

function createRoomImpulse(ctx: BaseAudioContext, durationSec = 1.25): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    let seed = ch === 0 ? 1234567 : 8910111;
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 16807) % 2147483647;
      const white = (seed / 2147483647) * 2 - 1;
      const env = Math.pow(1 - i / length, 2.4);
      data[i] = white * env * 0.45;
    }
  }
  return impulse;
}

function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.max(1, amount * 45);
  const samples = 1024;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * (1 + k * 0.25)) / Math.tanh(1 + k * 0.25);
  }
  return curve;
}

/**
 * Render the complete non-destructive edit state + SFX/Censor inserts + Console FX DSP rack
 * + Optional Background Ambience/Music with Auto-Ducking into a studio-ready AudioBuffer.
 */
export async function renderProcessedBuffer(
  source: AudioBuffer,
  edit: OndeEditState,
  overrideRange?: { start: number; end: number },
  backgroundClipBuffer?: AudioBuffer | null,
): Promise<AudioBuffer> {
  const sr = source.sampleRate;
  const numCh = Math.min(2, Math.max(1, source.numberOfChannels));
  const fx = normalizeEffects(edit.effects);
  const inserts = edit.inserts ?? [];
  const bgConfig = edit.background ?? DEFAULT_BACKGROUND_MIX;

  const effectiveEdit: OndeEditState = overrideRange
    ? { ...edit, trimStart: overrideRange.start, trimEnd: overrideRange.end }
    : edit;

  const kept = computeKeptIntervals(source.duration, effectiveEdit);
  const mutes = effectiveEdit.regions
    .filter((r) => r.kind === 'mute')
    .map((r) => ({ start: Math.min(r.start, r.end), end: Math.max(r.start, r.end) }));

  // Pre-synthesize any SFX inserts
  const preparedInserts = inserts.map((ins) => {
    const len = Math.max(1, Math.floor(ins.duration * sr));
    const bufL = new Float32Array(len);
    const bufR = new Float32Array(len);
    fillSfxSamples(ins.kind, bufL, bufR, sr);
    return { ...ins, bufL, bufR, len };
  });

  // Step 1: Splice kept intervals + mute regions + SFX/censor inserts + 6ms anti-click
  const totalSamples = Math.max(
    1,
    kept.reduce((sum, seg) => sum + Math.max(1, Math.floor((seg.end - seg.start) * sr)), 0),
  );

  const ctx = getAudioContext();
  const spliced = ctx.createBuffer(numCh, totalSamples, sr);
  const declickSamples = Math.min(Math.floor(sr * 0.006), 280);

  for (let ch = 0; ch < numCh; ch += 1) {
    const src = source.getChannelData(Math.min(ch, source.numberOfChannels - 1));
    const dst = spliced.getChannelData(ch);
    let writeOffset = 0;

    for (let segIdx = 0; segIdx < kept.length; segIdx += 1) {
      const seg = kept[segIdx];
      const sStart = Math.max(0, Math.floor(seg.start * sr));
      const sEnd = Math.min(source.length, Math.floor(seg.end * sr));
      const segLen = Math.max(0, sEnd - sStart);

      for (let i = 0; i < segLen && writeOffset + i < totalSamples; i += 1) {
        const srcIdx = sStart + i;
        const t = srcIdx / sr;
        let sample = src[srcIdx];

        // Mute regions
        for (const m of mutes) {
          if (t >= m.start && t <= m.end) {
            const ramp = 0.005;
            if (t - m.start < ramp) sample *= 1 - (t - m.start) / ramp;
            else if (m.end - t < ramp) sample *= 1 - (m.end - t) / ramp;
            else sample = 0;
            break;
          }
        }

        // SFX & Censor Beep inserts
        for (const ins of preparedInserts) {
          if (t >= ins.start && t < ins.start + ins.duration) {
            const insIdx = Math.floor((t - ins.start) * sr);
            if (insIdx >= 0 && insIdx < ins.len) {
              const sfxSample = (ch === 0 ? ins.bufL[insIdx] : ins.bufR[insIdx]) * ins.volume;
              if (ins.replaceSource) {
                sample = sfxSample;
              } else {
                sample += sfxSample;
              }
            }
          }
        }

        // Anti-click micro ramp on internal cut boundaries
        if (segIdx > 0 && i < declickSamples) sample *= i / declickSamples;
        if (segIdx < kept.length - 1 && segLen - 1 - i < declickSamples) {
          sample *= (segLen - 1 - i) / declickSamples;
        }

        dst[writeOffset + i] = sample;
      }
      writeOffset += segLen;
    }

    if (fx.reverse) dst.reverse();

    // Smooth Fade-In / Fade-Out
    const fadeInSamples = Math.min(
      Math.floor(effectiveEdit.fadeInSec * sr),
      Math.floor(totalSamples * 0.5),
    );
    const fadeOutSamples = Math.min(
      Math.floor(effectiveEdit.fadeOutSec * sr),
      Math.floor(totalSamples * 0.5),
    );
    for (let i = 0; i < fadeInSamples; i += 1) {
      const r = i / Math.max(1, fadeInSamples);
      dst[i] *= r * r;
    }
    for (let i = 0; i < fadeOutSamples; i += 1) {
      const idx = totalSamples - 1 - i;
      if (idx >= 0) {
        const r = i / Math.max(1, fadeOutSamples);
        dst[idx] *= r * r;
      }
    }
  }

  // Step 2: Console FX DSP Chain in OfflineAudioContext
  const pitchFactor = Math.pow(2, fx.pitchSemitones / 12);
  const totalRate = Math.max(0.35, Math.min(3.0, (fx.speed || 1) * pitchFactor));
  const tailSec = fx.reverbMix > 0.01 ? 1.1 : fx.delayMix > 0.01 ? 0.65 : 0;
  const outLength = Math.max(1, Math.ceil(spliced.length / totalRate) + Math.floor(sr * tailSec));

  const needsGraph =
    fx.highPassHz > 0 ||
    fx.lowPassHz > 0 ||
    fx.eqLowDb !== 0 ||
    fx.eqMidDb !== 0 ||
    fx.eqHighDb !== 0 ||
    fx.compressor !== 'off' ||
    fx.gainDb !== 0 ||
    fx.reverbMix > 0.01 ||
    fx.delayMix > 0.01 ||
    fx.drive > 0.01 ||
    Math.abs(totalRate - 1) > 0.001;

  let rendered = spliced;
  if (needsGraph) {
    const offline = new OfflineAudioContext(numCh, outLength, sr);
    const srcNode = offline.createBufferSource();
    srcNode.buffer = spliced;
    srcNode.playbackRate.value = totalRate;

    let currentNode: AudioNode = srcNode;

    if (fx.highPassHz > 0) {
      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = fx.highPassHz;
      hp.Q.value = 0.707;
      currentNode.connect(hp);
      currentNode = hp;
    }

    if (fx.lowPassHz > 0 && fx.lowPassHz < 19500) {
      const lp = offline.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = fx.lowPassHz;
      lp.Q.value = 0.707;
      currentNode.connect(lp);
      currentNode = lp;
    }

    if (fx.eqLowDb !== 0) {
      const low = offline.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 120;
      low.gain.value = fx.eqLowDb;
      currentNode.connect(low);
      currentNode = low;
    }

    if (fx.eqMidDb !== 0) {
      const mid = offline.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1800;
      mid.Q.value = 1.1;
      mid.gain.value = fx.eqMidDb;
      currentNode.connect(mid);
      currentNode = mid;
    }

    if (fx.eqHighDb !== 0) {
      const high = offline.createBiquadFilter();
      high.type = 'highshelf';
      high.frequency.value = 6500;
      high.gain.value = fx.eqHighDb;
      currentNode.connect(high);
      currentNode = high;
    }

    if (fx.drive > 0.01) {
      const shaper = offline.createWaveShaper();
      shaper.curve = makeDriveCurve(fx.drive);
      shaper.oversample = '2x';
      currentNode.connect(shaper);
      currentNode = shaper;
    }

    if (fx.compressor !== 'off') {
      const comp = offline.createDynamicsCompressor();
      if (fx.compressor === 'radio') {
        comp.threshold.value = -28;
        comp.knee.value = 12;
        comp.ratio.value = 7;
        comp.attack.value = 0.002;
        comp.release.value = 0.12;
      } else if (fx.compressor === 'podcast') {
        comp.threshold.value = -22;
        comp.knee.value = 18;
        comp.ratio.value = 4.5;
        comp.attack.value = 0.004;
        comp.release.value = 0.16;
      } else {
        comp.threshold.value = -16;
        comp.knee.value = 24;
        comp.ratio.value = 2.5;
        comp.attack.value = 0.01;
        comp.release.value = 0.22;
      }
      currentNode.connect(comp);
      currentNode = comp;
    }

    // Optional Echo / Delay send
    if (fx.delayMix > 0.01) {
      const dry = offline.createGain();
      const wet = offline.createGain();
      const delay = offline.createDelay(1.0);
      const feedback = offline.createGain();
      const merge = offline.createGain();

      delay.delayTime.value = Math.max(0.08, Math.min(0.6, fx.delayTimeMs / 1000));
      feedback.gain.value = 0.36;
      dry.gain.value = 1;
      wet.gain.value = fx.delayMix;

      currentNode.connect(dry);
      currentNode.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(wet);

      dry.connect(merge);
      wet.connect(merge);
      currentNode = merge;
    }

    const masterGain = offline.createGain();
    masterGain.gain.value = Math.pow(10, fx.gainDb / 20);

    if (fx.reverbMix > 0.01) {
      const dryGain = offline.createGain();
      const wetGain = offline.createGain();
      const convolver = offline.createConvolver();
      convolver.buffer = createRoomImpulse(offline, fx.reverbMix > 0.45 ? 1.8 : 1.0);
      dryGain.gain.value = 1 - fx.reverbMix * 0.45;
      wetGain.gain.value = fx.reverbMix;

      currentNode.connect(dryGain);
      currentNode.connect(convolver);
      convolver.connect(wetGain);

      dryGain.connect(masterGain);
      wetGain.connect(masterGain);
    } else {
      currentNode.connect(masterGain);
    }

    masterGain.connect(offline.destination);
    srcNode.start(0);
    rendered = await offline.startRendering();
  }

  // Step 3: Ring Modulator (Robot / Cyber) + Analog Vinyl/Tape Crackle texture
  if (fx.ringModHz > 0 || fx.crackle > 0.01) {
    let seed = 77123;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed / 2147483647) * 2 - 1;
    };
    for (let ch = 0; ch < rendered.numberOfChannels; ch += 1) {
      const data = rendered.getChannelData(ch);
      for (let i = 0; i < data.length; i += 1) {
        let s = data[i];
        if (fx.ringModHz > 0) {
          const mod = Math.sin(2 * Math.PI * fx.ringModHz * (i / sr));
          s = s * 0.3 + s * mod * 0.85;
        }
        if (fx.crackle > 0.01) {
          const hiss = rand() * 0.008 * fx.crackle;
          const pop = Math.abs(rand()) > 0.9994 ? rand() * 0.16 * fx.crackle : 0;
          s += hiss + pop;
        }
        data[i] = s;
      }
    }
  }

  // Step 4: Background Music / Ambience Mix with Auto-Ducking Sidechain!
  if (bgConfig.source !== 'none' && bgConfig.volume > 0.01) {
    let bgL: Float32Array | null = null;
    let bgR: Float32Array | null = null;

    if (bgConfig.source === 'clip' && backgroundClipBuffer) {
      bgL = new Float32Array(rendered.length);
      bgR = new Float32Array(rendered.length);
      const srcL = backgroundClipBuffer.getChannelData(0);
      const srcR =
        backgroundClipBuffer.numberOfChannels > 1
          ? backgroundClipBuffer.getChannelData(1)
          : srcL;
      const ratio = backgroundClipBuffer.sampleRate / sr;
      for (let i = 0; i < rendered.length; i += 1) {
        const idx = Math.floor(i * ratio) % Math.max(1, srcL.length);
        bgL[i] = srcL[idx];
        bgR[i] = srcR[idx];
      }
    } else if (bgConfig.source !== 'clip') {
      [bgL, bgR] = generateProceduralAmbience(bgConfig.source, rendered.length, sr);
    }

    if (bgL && bgR) {
      // Compute smooth voice envelope for auto-ducking
      const mainL = rendered.getChannelData(0);
      const mainR = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : mainL;
      const duckGainMin = Math.pow(10, -Math.max(4, Math.min(22, bgConfig.duckingDepthDb)) / 20);
      let env = 0;
      let duckGain = 1;
      const attackCoeff = 1 - Math.exp(-1 / (sr * 0.03)); // 30ms fast duck down
      const releaseCoeff = 1 - Math.exp(-1 / (sr * 0.35)); // 350ms smooth rise back
      const speechThreshold = 0.025;

      for (let i = 0; i < rendered.length; i += 1) {
        const absMain = 0.5 * (Math.abs(mainL[i]) + Math.abs(mainR[i]));
        env = absMain > env ? env + (absMain - env) * 0.02 : env * 0.9992;

        if (bgConfig.ducking) {
          const targetDuck = env > speechThreshold ? duckGainMin : 1;
          const coeff = targetDuck < duckGain ? attackCoeff : releaseCoeff;
          duckGain += (targetDuck - duckGain) * coeff;
        } else {
          duckGain = 1;
        }

        const bgScale = bgConfig.volume * duckGain;
        mainL[i] += bgL[i] * bgScale;
        if (rendered.numberOfChannels > 1) {
          mainR[i] += bgR[i] * bgScale;
        }
      }
    }
  }

  // Step 5: Peak Normalization to -1 dBFS (~0.891) or gentle brickwall limiter
  let peak = 0;
  for (let ch = 0; ch < rendered.numberOfChannels; ch += 1) {
    const data = rendered.getChannelData(ch);
    for (let i = 0; i < data.length; i += 1) {
      const a = Math.abs(data[i]);
      if (a > peak) peak = a;
    }
  }

  if (peak > 0.0001) {
    const targetPeak = 0.891;
    let scale = 1;
    if (fx.normalize) {
      scale = targetPeak / peak;
    } else if (peak > 0.99) {
      scale = 0.98 / peak;
    }
    if (Math.abs(scale - 1) > 0.005) {
      for (let ch = 0; ch < rendered.numberOfChannels; ch += 1) {
        const data = rendered.getChannelData(ch);
        for (let i = 0; i < data.length; i += 1) {
          data[i] = Math.max(-0.999, Math.min(0.999, data[i] * scale));
        }
      }
    }
  }

  return rendered;
}

export function encodeWavBlob(buffer: AudioBuffer, forceMono = false): Blob {
  const numChannels = forceMono ? 1 : Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const wavBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    if (numChannels === 1) {
      const mono = buffer.numberOfChannels > 1 ? 0.5 * (ch0[i] + ch1[i]) : ch0[i];
      const clamped = Math.max(-1, Math.min(1, mono));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    } else {
      const s0 = Math.max(-1, Math.min(1, ch0[i]));
      const s1 = Math.max(-1, Math.min(1, ch1[i]));
      view.setInt16(offset, s0 < 0 ? s0 * 0x8000 : s0 * 0x7fff, true);
      view.setInt16(offset + 2, s1 < 0 ? s1 * 0x8000 : s1 * 0x7fff, true);
      offset += 4;
    }
  }

  return new Blob([wavBuffer], { type: 'audio/wav' });
}

export function generateDemoAudioBlob(): Blob {
  const sr = 44100;
  const durationSec = 9.6;
  const length = Math.floor(sr * durationSec);
  const ctx = getAudioContext();
  const buffer = ctx.createBuffer(2, length, sr);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  // Warm 100 BPM electric-piano motif with an intentional silent breath between 4.0s and 5.6s
  const notes = [
    { t: 0.3, dur: 1.1, freq: 261.63, amp: 0.24 }, // C4
    { t: 0.9, dur: 1.0, freq: 329.63, amp: 0.21 }, // E4
    { t: 1.5, dur: 1.1, freq: 392.0, amp: 0.23 }, // G4
    { t: 2.1, dur: 1.2, freq: 493.88, amp: 0.20 }, // B4
    { t: 2.7, dur: 1.1, freq: 440.0, amp: 0.23 }, // A4
    { t: 3.3, dur: 0.7, freq: 349.23, amp: 0.21 }, // F4
    // Intentional silence 4.0s .. 5.5s
    { t: 5.6, dur: 1.2, freq: 293.66, amp: 0.24 }, // D4
    { t: 6.2, dur: 1.1, freq: 349.23, amp: 0.21 }, // F4
    { t: 6.8, dur: 1.3, freq: 440.0, amp: 0.23 }, // A4
    { t: 7.4, dur: 1.5, freq: 523.25, amp: 0.23 }, // C5
    { t: 8.0, dur: 1.3, freq: 392.0, amp: 0.20 }, // G4
    { t: 8.6, dur: 1.0, freq: 261.63, amp: 0.22 }, // C4
  ];

  for (const n of notes) {
    const startIdx = Math.floor(n.t * sr);
    const noteSamples = Math.floor(n.dur * sr);
    for (let i = 0; i < noteSamples && startIdx + i < length; i += 1) {
      const localT = i / sr;
      const attack = Math.min(1, localT / 0.02);
      const decay = Math.exp(-localT * 2.1);
      const env = attack * decay * n.amp;
      const fundamental = Math.sin(2 * Math.PI * n.freq * localT);
      const harmonic2 = 0.26 * Math.sin(2 * Math.PI * n.freq * 2 * localT);
      const harmonic3 = 0.08 * Math.sin(2 * Math.PI * n.freq * 3 * localT);
      const sample = (fundamental + harmonic2 + harmonic3) * env;
      left[startIdx + i] += sample * 0.96;
      right[startIdx + i] += sample * 1.02;
    }
  }

  return encodeWavBlob(buffer, false);
}
