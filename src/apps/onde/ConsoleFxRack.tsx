import { useMemo, useState } from 'react';
import {
  CopyPlus,
  Download,
  Music2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { formatTimecode } from './audioEngine';
import { RotaryKnob } from './RotaryKnob';
import {
  DEFAULT_BACKGROUND_MIX,
  DEFAULT_ONDE_EFFECTS,
  normalizeEffects,
  ONDE_STYLE_PADS,
  type AmbienceKind,
  type CompressorPreset,
  type OndeAnalysisResult,
  type OndeBackgroundMix,
  type OndeClip,
  type OndeEffects,
  type OndeStylePad,
} from './types';

interface ConsoleFxRackProps {
  clip: OndeClip;
  otherClips: OndeClip[];
  analysis: OndeAnalysisResult | null;
  outputDuration: number;
  playheadSec: number;
  isPlaying: boolean;
  loopEnabled: boolean;
  listenMode: 'processed' | 'original';
  hasSelection: boolean;
  selectionDurSec: number;
  exportMono: boolean;
  exporting: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onChangeListenMode: (mode: 'processed' | 'original') => void;
  onChangeExportMono: (mono: boolean) => void;
  onUpdateEffects: (patch: Partial<OndeEffects>) => void;
  onApplyStylePad: (effects: OndeEffects, padLabel: string) => void;
  onUpdateBackground: (bg: OndeBackgroundMix) => void;
  onUpdateNotes: (notes: string) => void;
  onExportWav: (selectionOnly: boolean) => void;
  onBounce: () => void;
}

type PadBankId = 'all' | 'studio' | 'vintage' | 'espace' | 'voix';

const PAD_BANKS: Array<{ id: PadBankId; bankCode: string; label: string; color: string }> = [
  { id: 'all', bankCode: 'A–D', label: '16 Pads', color: '#EF4444' },
  { id: 'studio', bankCode: 'A', label: 'Studio', color: '#EF4444' },
  { id: 'vintage', bankCode: 'B', label: 'Vintage', color: '#F59E0B' },
  { id: 'espace', bankCode: 'C', label: 'Espace', color: '#38BDF8' },
  { id: 'voix', bankCode: 'D', label: 'Voix & FX', color: '#FB7185' },
];

const AMBIENCE_OPTIONS: Array<{ id: AmbienceKind; label: string; hint: string }> = [
  { id: 'none', label: 'Aucun fond', hint: 'Voix / piste seule' },
  { id: 'rain', label: 'Pluie douce', hint: 'Ambiance calme apaisante' },
  { id: 'cafe', label: 'Café feutré', hint: 'Murmure chaleureux discret' },
  { id: 'lofi-pad', label: 'Nappe Lo-Fi', hint: 'Accords doux en boucle' },
  { id: 'wind', label: 'Vent & nature', hint: 'Souffle léger en plein air' },
  { id: 'clip', label: 'Autre piste', hint: 'Choisir depuis la médiathèque' },
];

function getPadLedColor(group: OndeStylePad['group']): {
  border: string;
  glow: string;
  activeBg: string;
  badge: string;
} {
  switch (group) {
    case 'vintage':
      return {
        border: '#F59E0B',
        glow: 'rgba(245, 158, 11, 0.42)',
        activeBg: '#2B2214',
        badge: '#FBBF24',
      };
    case 'espace':
      return {
        border: '#38BDF8',
        glow: 'rgba(56, 189, 248, 0.38)',
        activeBg: '#13242E',
        badge: '#7DD3FC',
      };
    case 'voix':
      return {
        border: '#FB7185',
        glow: 'rgba(251, 113, 133, 0.42)',
        activeBg: '#2C171E',
        badge: '#FDA4AF',
      };
    case 'studio':
    default:
      return {
        border: '#EF4444',
        glow: 'rgba(239, 68, 68, 0.45)',
        activeBg: '#2C1517',
        badge: '#F87171',
      };
  }
}

/**
 * Generates an SVG response curve for the OLED EQ/Filter display
 * reflecting live High-Pass, Low/Mid/High EQ, and Low-Pass settings.
 */
function buildEqCurvePath(fx: OndeEffects, width: number, height: number): string {
  const midY = height * 0.54;
  const points: string[] = [];
  const samples = 44;
  const lpf = fx.lowPassHz > 0 ? fx.lowPassHz : 20000;
  const hpf = fx.highPassHz;

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    // Log frequency scale 25 Hz -> 20 kHz
    const freq = 25 * Math.pow(800, t);
    let db = 0;

    if (hpf > 0 && freq < hpf * 1.4) {
      const ratio = Math.max(0.05, freq / Math.max(1, hpf));
      db += Math.max(-18, 12 * Math.log2(ratio));
    }
    if (lpf < 18500 && freq > lpf * 0.72) {
      const ratio = Math.max(0.05, lpf / freq);
      db += Math.max(-18, 12 * Math.log2(ratio));
    }

    // Smooth shelf & peaking bell approximations
    const lowWeight = 1 / (1 + Math.pow(freq / 190, 2.2));
    const midLogDist = Math.log2(freq / 1350);
    const midWeight = Math.exp(-midLogDist * midLogDist * 1.15);
    const highWeight = 1 / (1 + Math.pow(4200 / freq, 2.2));

    db += fx.eqLowDb * lowWeight + fx.eqMidDb * midWeight + fx.eqHighDb * highWeight;
    db = Math.max(-16, Math.min(14, db));

    const x = t * width;
    const y = Math.max(4, Math.min(height - 4, midY - (db / 16) * (height * 0.4)));
    points.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join(' ');
}

function CornerScrew() {
  return (
    <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 text-[#3B3F47] shrink-0" aria-hidden="true">
      <circle cx="6" cy="6" r="5" fill="#101114" stroke="currentColor" strokeWidth="1" />
      <path d="M3.6 6h4.8M6 3.6v4.8" stroke="#4D525C" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

export function ConsoleFxRack({
  clip,
  otherClips,
  analysis,
  outputDuration,
  playheadSec,
  isPlaying,
  loopEnabled,
  listenMode,
  hasSelection,
  selectionDurSec,
  exportMono,
  exporting,
  onTogglePlay,
  onStop,
  onToggleLoop,
  onChangeListenMode,
  onChangeExportMono,
  onUpdateEffects,
  onApplyStylePad,
  onUpdateBackground,
  onUpdateNotes,
  onExportWav,
  onBounce,
}: ConsoleFxRackProps) {
  const [padBank, setPadBank] = useState<PadBankId>('all');

  const fx = normalizeEffects(clip.edit.effects);
  const bg = clip.edit.background ?? DEFAULT_BACKGROUND_MIX;

  const visiblePads =
    padBank === 'all'
      ? ONDE_STYLE_PADS
      : ONDE_STYLE_PADS.filter((p) => p.group === padBank);

  const activePad = ONDE_STYLE_PADS.find((p) => p.id === fx.styleId);
  const adjustedBpm =
    analysis?.bpm != null
      ? Math.round(analysis.bpm * fx.speed * Math.pow(2, fx.pitchSemitones / 12))
      : null;

  const eqCurvePath = useMemo(() => buildEqCurvePath(fx, 260, 58), [fx]);

  // Master gain normalized [0..1] for hardware fader visual cap
  const gainRatio = (fx.gainDb + 12) / 30;

  return (
    <div className="space-y-5">
      {/* AKAI MPC / MPK INSPIRED HARDWARE WORKSTATION CHASSIS */}
      <section className="relative rounded-2xl bg-[#111215] p-1.5 sm:p-2 shadow-[0_24px_48px_-16px_rgba(0,0,0,0.65)] border border-[#2C2F36] overflow-hidden">
        {/* Iconic Akai Anodized Crimson Side End-Caps */}
        <div
          aria-hidden="true"
          className="hidden sm:block absolute inset-y-2 left-0 w-2.5 rounded-l-xl bg-gradient-to-b from-[#DC2626] via-[#B91C1C] to-[#7F1D1D] border-r border-black/60"
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute inset-y-2 right-0 w-2.5 rounded-r-xl bg-gradient-to-b from-[#DC2626] via-[#B91C1C] to-[#7F1D1D] border-l border-black/60"
        />

        {/* Inner Brushed Matte-Black Metal Faceplate */}
        <div className="sm:mx-2.5 rounded-xl bg-gradient-to-b from-[#1D1F24] via-[#17191D] to-[#131518] border border-white/[0.08] text-[#E6E8ED] p-4 sm:p-5 space-y-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          {/* TOP HARDWARE BRAND RAIL & TRANSPORT BAR */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
            <div className="flex items-center gap-3">
              <CornerScrew />
              {/* Akai-inspired red badge + geometric model mark */}
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-0.5 rounded-[4px] bg-[#DC2626] text-white font-bold text-xs tracking-[0.14em] shadow-[0_1px_8px_rgba(220,38,38,0.45)]">
                  ONDE
                </span>
                <span className="text-sm font-bold tracking-[0.12em] text-[#F1F3F7]">
                  MPC-FX 16
                </span>
                <span className="hidden md:inline text-[11px] text-[#7D828E]">
                  Station de traitement audio · 16 Pads · 10 Q-Links
                </span>
              </div>
            </div>

            {/* Hardware Transport & A/B Keys */}
            <div className="flex flex-wrap items-center gap-2">
              {/* A/B Listen Mode Rocker */}
              <div className="inline-flex items-center p-0.5 rounded-md bg-[#0C0D10] border border-white/10 text-[11px]">
                <button
                  type="button"
                  onClick={() => onChangeListenMode('processed')}
                  className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    listenMode === 'processed'
                      ? 'bg-[#DC2626] text-white'
                      : 'text-[#8A909C] hover:text-white'
                  }`}
                >
                  FX Actif
                </button>
                <button
                  type="button"
                  onClick={() => onChangeListenMode('original')}
                  className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    listenMode === 'original'
                      ? 'bg-[#363A43] text-white'
                      : 'text-[#8A909C] hover:text-white'
                  }`}
                >
                  Original
                </button>
              </div>

              {/* Tactile Rubber Transport Keys (PLAY / STOP / LOOP) */}
              <div className="inline-flex items-center gap-1.5 bg-[#0C0D10] p-1 rounded-lg border border-white/10">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  title={isPlaying ? 'Pause' : 'Lecture'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-semibold border cursor-pointer transition-all active:translate-y-[1px] whitespace-nowrap ${
                    isPlaying
                      ? 'bg-[#14301E] border-[#22C55E] text-[#4ADE80] shadow-[0_0_12px_rgba(34,197,94,0.3)]'
                      : 'bg-[#22252B] border-white/15 text-[#E6E8ED] hover:bg-[#2A2E36]'
                  }`}
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={onStop}
                  title="Stop"
                  className="inline-flex items-center justify-center w-8 h-7 rounded-[5px] bg-[#22252B] border border-white/15 text-[#CBD0D8] hover:text-white hover:bg-[#2A2E36] cursor-pointer active:translate-y-[1px]"
                >
                  <Square className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={onToggleLoop}
                  title="Boucle"
                  className={`inline-flex items-center justify-center w-8 h-7 rounded-[5px] border cursor-pointer active:translate-y-[1px] transition-colors ${
                    loopEnabled
                      ? 'bg-[#2D2110] border-[#F59E0B] text-[#FBBF24] shadow-[0_0_10px_rgba(245,158,11,0.28)]'
                      : 'bg-[#22252B] border-white/15 text-[#9AA0AC] hover:text-white'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => onApplyStylePad({ ...DEFAULT_ONDE_EFFECTS }, 'Original brut')}
                title="Réinitialiser tous les effets"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#22252B] hover:bg-[#2B2F37] border border-white/12 text-[11px] font-medium text-[#CBD0D8] cursor-pointer active:translate-y-[1px] whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#EF4444]" />
                <span>Reset FX</span>
              </button>
              <CornerScrew />
            </div>
          </div>

          {/* MAIN MPC TWO-ZONE FACEPLATE: LEFT 4×4 PADS | RIGHT OLED + Q-LINK KNOBS + DYNAMICS */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            {/* LEFT BAY: PAD BANK SELECTORS + ICONIC 4×4 BACKLIT SILICONE PADS */}
            <div className="xl:col-span-6 flex flex-col gap-3">
              {/* Pad Bank Hardware Keys */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-[0.1em] text-[#9EA4B0]">
                  PAD BANK · STYLISER LE SON
                </span>
                <div className="inline-flex flex-wrap gap-1.5">
                  {PAD_BANKS.map((bank) => {
                    const active = padBank === bank.id;
                    return (
                      <button
                        key={bank.id}
                        type="button"
                        onClick={() => setPadBank(bank.id)}
                        className={`relative px-2.5 py-1 rounded-[5px] border text-[11px] font-semibold cursor-pointer transition-all active:translate-y-[1px] whitespace-nowrap ${
                          active
                            ? 'bg-[#261618] text-white border-[#EF4444] shadow-[0_0_10px_rgba(239,68,68,0.28)]'
                            : 'bg-[#202228] text-[#9EA4B0] border-white/10 hover:text-white hover:border-white/20'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="block w-full h-[2px] rounded-full mb-1"
                          style={{
                            backgroundColor: active ? bank.color : 'rgba(255,255,255,0.14)',
                          }}
                        />
                        <span>{bank.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Recessed Dark Molded Rubber Pad Well */}
              <div className="flex-1 rounded-xl bg-[#0B0C0F] p-3 border border-black shadow-[inset_0_3px_10px_rgba(0,0,0,0.85)]">
                <div
                  className={`grid gap-2.5 h-full ${
                    visiblePads.length <= 4
                      ? 'grid-cols-2 sm:grid-cols-2'
                      : 'grid-cols-2 sm:grid-cols-4'
                  }`}
                >
                  {visiblePads.map((pad) => {
                    const padNumber = ONDE_STYLE_PADS.findIndex((p) => p.id === pad.id) + 1;
                    const isSelected = fx.styleId === pad.id;
                    const led = getPadLedColor(pad.group);

                    return (
                      <button
                        key={pad.id}
                        type="button"
                        onClick={() => onApplyStylePad({ ...pad.effects }, pad.label)}
                        style={{
                          borderColor: isSelected ? led.border : undefined,
                          backgroundColor: isSelected ? led.activeBg : undefined,
                          boxShadow: isSelected
                            ? `0 0 18px -2px ${led.glow}, inset 0 0 12px ${led.glow}, inset 0 1px 0 rgba(255,255,255,0.18)`
                            : undefined,
                        }}
                        className={`group relative rounded-[9px] p-2.5 text-left border-2 transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[92px] active:translate-y-[1.5px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444] ${
                          isSelected
                            ? 'text-white'
                            : 'bg-gradient-to-b from-[#2A2D34] to-[#22242A] border-[#383C46] hover:border-[#555B68] hover:from-[#30343C] hover:to-[#272A31] shadow-[0_3px_0_#0A0B0E,inset_0_1px_0_rgba(255,255,255,0.09)]'
                        }`}
                      >
                        {/* Top row: Silk-screened Pad Number + Corner LED corner accent */}
                        <div className="flex items-center justify-between gap-1 w-full">
                          <span className="font-mono-tabular text-[9px] font-bold tracking-wider text-[#7D8390] group-hover:text-[#B4BAC6]">
                            PAD {String(padNumber).padStart(2, '0')}
                          </span>
                          <span
                            aria-hidden="true"
                            className="w-5 h-1 rounded-full transition-opacity"
                            style={{
                              backgroundColor: led.border,
                              opacity: isSelected ? 1 : 0.45,
                            }}
                          />
                        </div>

                        {/* Pad Label & Short Hint */}
                        <div className="mt-2">
                          <span className="block text-xs font-bold text-[#F5F6F9] leading-tight">
                            {pad.label}
                          </span>
                          <span className="block text-[10px] text-[#9BA1AE] leading-snug mt-0.5 line-clamp-2">
                            {pad.description}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT BAY: RECESSED OLED DISPLAY + 10 Q-LINK ENCODERS + HARDWARE DYNAMICS */}
            <div className="xl:col-span-6 flex flex-col justify-between gap-4">
              {/* RECESSED MPC FULL-COLOR OLED SCREEN */}
              <div className="rounded-xl bg-[#07090C] p-3.5 border-2 border-[#2A2D34] shadow-[inset_0_4px_16px_rgba(0,0,0,0.95)] space-y-3">
                {/* Screen Top Info Line */}
                <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-2">
                  <div className="min-w-0">
                    <span className="block text-[9px] font-mono-tabular tracking-[0.14em] text-[#EF4444]">
                      PROGRAMME ACTIF
                    </span>
                    <p className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
                      {activePad ? activePad.label : 'Réglage manuel Q-Link'}
                    </p>
                  </div>
                  <div className="text-right font-mono-tabular shrink-0">
                    <span className="block text-[10px] text-[#7D8390]">TIMECODE</span>
                    <span className="text-sm font-bold text-[#F8FAFC]">
                      {formatTimecode(playheadSec)}
                      <span className="text-[#646A76] text-xs">
                        {' '}
                        / {formatTimecode(outputDuration)}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Screen Middle: Live EQ / Filter Curve + Real BPM / Key / Dominant Note */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  {/* Live Frequency Response Curve inside OLED */}
                  <div className="sm:col-span-6 rounded-lg bg-[#0D1016] border border-white/[0.07] p-2">
                    <div className="flex items-center justify-between text-[9px] font-mono-tabular text-[#707784] mb-1">
                      <span>COURBE EQ / FILTRES</span>
                      <span>20 Hz – 20 kHz</span>
                    </div>
                    <svg viewBox="0 0 260 58" className="w-full h-14 overflow-visible">
                      {/* Reference grid lines */}
                      <line
                        x1="0"
                        y1="31.3"
                        x2="260"
                        y2="31.3"
                        stroke="rgba(255,255,255,0.12)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                      <line
                        x1="65"
                        y1="2"
                        x2="65"
                        y2="56"
                        stroke="rgba(255,255,255,0.05)"
                        strokeWidth="1"
                      />
                      <line
                        x1="130"
                        y1="2"
                        x2="130"
                        y2="56"
                        stroke="rgba(255,255,255,0.05)"
                        strokeWidth="1"
                      />
                      <line
                        x1="195"
                        y1="2"
                        x2="195"
                        y2="56"
                        stroke="rgba(255,255,255,0.05)"
                        strokeWidth="1"
                      />
                      {/* Filled subtle area */}
                      <path
                        d={`${eqCurvePath} L 260 56 L 0 56 Z`}
                        fill="rgba(239, 68, 68, 0.14)"
                      />
                      {/* Crisp bright OLED trace */}
                      <path
                        d={eqCurvePath}
                        fill="none"
                        stroke="#EF4444"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>

                  {/* Live BPM, Key & Dominant Note Analyzer */}
                  <div className="sm:col-span-6 grid grid-cols-2 gap-2 font-mono-tabular">
                    <div className="rounded-lg bg-[#0D1016] border border-white/[0.07] px-2.5 py-2">
                      <span className="block text-[9px] text-[#7D8390]">TEMPO (BPM)</span>
                      <span className="text-sm font-bold text-[#F59E0B]">
                        {adjustedBpm !== null ? `${adjustedBpm}` : 'Libre'}
                      </span>
                      {analysis?.bpm && adjustedBpm !== analysis.bpm && (
                        <span className="block text-[9px] text-[#7D8390]">
                          orig. {analysis.bpm} BPM
                        </span>
                      )}
                    </div>
                    <div className="rounded-lg bg-[#0D1016] border border-white/[0.07] px-2.5 py-2">
                      <span className="block text-[9px] text-[#7D8390]">TONALITÉ</span>
                      <span className="text-xs font-bold text-[#F8FAFC] leading-tight block mt-0.5 truncate">
                        {analysis?.musicalKey ?? 'Analyse…'}
                      </span>
                    </div>
                    <div className="col-span-2 rounded-lg bg-[#0D1016] border border-white/[0.07] px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[9px] text-[#7D8390]">NOTE DOMINANTE</span>
                      <span className="font-bold text-[#38BDF8]">
                        {analysis?.dominantNote ?? '—'}
                        {analysis?.dominantHz ? ` · ${analysis.dominantHz} Hz` : ''}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Q-LINK 360° ROTARY ENCODERS BAY (2 ROWS × 5 KNOBS) */}
              <div className="rounded-xl bg-[#14161A] border border-white/[0.08] p-3.5 space-y-4">
                {/* Bank 1: Filters & EQ */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] text-[#8A909C] border-b border-white/[0.06] pb-1.5">
                    <span className="font-bold tracking-[0.1em] text-[#D4D8E0]">
                      Q-LINK 1–5 · FILTRES & ÉGALISEUR
                    </span>
                    <span>Glisser haut/bas · double-clic = zéro</span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 justify-items-center">
                    <RotaryKnob
                      indexLabel="Q1"
                      label="Coupe-bas"
                      value={fx.highPassHz}
                      min={0}
                      max={600}
                      step={10}
                      defaultValue={0}
                      accent="red"
                      formatValue={(v) => (v === 0 ? 'Off' : `${v} Hz`)}
                      onChange={(highPassHz) => onUpdateEffects({ highPassHz, styleId: undefined })}
                    />
                    <RotaryKnob
                      indexLabel="Q2"
                      label="Coupe-haut"
                      value={fx.lowPassHz === 0 ? 18000 : fx.lowPassHz}
                      min={400}
                      max={18000}
                      step={200}
                      defaultValue={18000}
                      accent="red"
                      formatValue={(v) => (v >= 17800 ? 'Off' : `${(v / 1000).toFixed(1)} kHz`)}
                      onChange={(v) =>
                        onUpdateEffects({ lowPassHz: v >= 17800 ? 0 : v, styleId: undefined })
                      }
                    />
                    <RotaryKnob
                      indexLabel="Q3"
                      label="Graves"
                      value={fx.eqLowDb}
                      min={-12}
                      max={12}
                      step={0.5}
                      defaultValue={0}
                      bipolar
                      accent="red"
                      formatValue={(v) => `${v > 0 ? '+' : ''}${v} dB`}
                      onChange={(eqLowDb) => onUpdateEffects({ eqLowDb, styleId: undefined })}
                    />
                    <RotaryKnob
                      indexLabel="Q4"
                      label="Voix"
                      value={fx.eqMidDb}
                      min={-12}
                      max={12}
                      step={0.5}
                      defaultValue={0}
                      bipolar
                      accent="red"
                      formatValue={(v) => `${v > 0 ? '+' : ''}${v} dB`}
                      onChange={(eqMidDb) => onUpdateEffects({ eqMidDb, styleId: undefined })}
                    />
                    <RotaryKnob
                      indexLabel="Q5"
                      label="Aigus"
                      value={fx.eqHighDb}
                      min={-12}
                      max={12}
                      step={0.5}
                      defaultValue={0}
                      bipolar
                      accent="red"
                      formatValue={(v) => `${v > 0 ? '+' : ''}${v} dB`}
                      onChange={(eqHighDb) => onUpdateEffects({ eqHighDb, styleId: undefined })}
                    />
                  </div>
                </div>

                {/* Bank 2: Space, Drive, Pitch & Tempo */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] text-[#8A909C] border-b border-white/[0.06] pb-1.5">
                    <span className="font-bold tracking-[0.1em] text-[#D4D8E0]">
                      Q-LINK 6–10 · ESPACE, GRAIN & TEMPO
                    </span>
                    <span>Temps réel hors-ligne</span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 justify-items-center">
                    <RotaryKnob
                      indexLabel="Q6"
                      label="Réverb"
                      value={Math.round(fx.reverbMix * 100)}
                      min={0}
                      max={75}
                      step={1}
                      defaultValue={0}
                      accent="amber"
                      formatValue={(v) => `${v} %`}
                      onChange={(v) => onUpdateEffects({ reverbMix: v / 100, styleId: undefined })}
                    />
                    <RotaryKnob
                      indexLabel="Q7"
                      label="Écho"
                      value={Math.round(fx.delayMix * 100)}
                      min={0}
                      max={55}
                      step={1}
                      defaultValue={0}
                      accent="amber"
                      formatValue={(v) => `${v} %`}
                      onChange={(v) => onUpdateEffects({ delayMix: v / 100, styleId: undefined })}
                    />
                    <RotaryKnob
                      indexLabel="Q8"
                      label="Chaleur"
                      value={Math.round(fx.drive * 100)}
                      min={0}
                      max={100}
                      step={2}
                      defaultValue={0}
                      accent="amber"
                      formatValue={(v) => `${v} %`}
                      onChange={(v) => onUpdateEffects({ drive: v / 100, styleId: undefined })}
                    />
                    <RotaryKnob
                      indexLabel="Q9"
                      label="Hauteur"
                      value={fx.pitchSemitones}
                      min={-12}
                      max={12}
                      step={1}
                      defaultValue={0}
                      bipolar
                      accent="teal"
                      formatValue={(v) => `${v > 0 ? '+' : ''}${v} dt`}
                      onChange={(pitchSemitones) =>
                        onUpdateEffects({ pitchSemitones, styleId: undefined })
                      }
                    />
                    <RotaryKnob
                      indexLabel="Q10"
                      label="Tempo"
                      value={fx.speed}
                      min={0.5}
                      max={2}
                      step={0.05}
                      defaultValue={1}
                      accent="teal"
                      formatValue={(v) => `${v.toFixed(2)}×`}
                      onChange={(speed) => onUpdateEffects({ speed, styleId: undefined })}
                    />
                  </div>
                </div>
              </div>

              {/* BOTTOM HARDWARE DYNAMICS & MASTER FADER BAR */}
              <div className="rounded-xl bg-[#14161A] border border-white/[0.08] p-3.5 space-y-3">
                {/* Compressor & Utility Tactile Rubber Switches */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold tracking-[0.08em] text-[#8A909C] mr-1">
                      COMP
                    </span>
                    {(
                      [
                        { id: 'off', label: 'Off' },
                        { id: 'gentle', label: 'Doux' },
                        { id: 'podcast', label: 'Podcast' },
                        { id: 'radio', label: 'Radio' },
                      ] as Array<{ id: CompressorPreset; label: string }>
                    ).map((opt) => {
                      const active = fx.compressor === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateEffects({ compressor: opt.id, styleId: undefined })}
                          className={`px-2.5 py-1.5 rounded-[5px] border text-[11px] font-semibold cursor-pointer transition-all active:translate-y-[1px] whitespace-nowrap ${
                            active
                              ? 'bg-[#2B1416] border-[#EF4444] text-white shadow-[0_0_10px_rgba(239,68,68,0.28)]'
                              : 'bg-[#202329] border-white/10 text-[#9EA4B0] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateEffects({ normalize: !fx.normalize })}
                      className={`px-2.5 py-1.5 rounded-[5px] border text-[11px] font-semibold cursor-pointer transition-all active:translate-y-[1px] whitespace-nowrap ${
                        fx.normalize
                          ? 'bg-[#2B1416] border-[#EF4444] text-[#FCA5A5] shadow-[0_0_10px_rgba(239,68,68,0.28)]'
                          : 'bg-[#202329] border-white/10 text-[#9EA4B0] hover:text-white'
                      }`}
                    >
                      Norm −1 dB
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateEffects({ reverse: !fx.reverse })}
                      className={`px-2.5 py-1.5 rounded-[5px] border text-[11px] font-semibold cursor-pointer transition-all active:translate-y-[1px] whitespace-nowrap ${
                        fx.reverse
                          ? 'bg-[#2E210E] border-[#F59E0B] text-[#FCD34D] shadow-[0_0_10px_rgba(245,158,11,0.28)]'
                          : 'bg-[#202329] border-white/10 text-[#9EA4B0] hover:text-white'
                      }`}
                    >
                      Inverser
                    </button>
                  </div>
                </div>

                {/* Master Output Hardware Fader Slot */}
                <div className="flex items-center gap-3 pt-1">
                  <span className="text-[10px] font-bold tracking-[0.08em] text-[#8A909C] shrink-0">
                    MASTER GAIN
                  </span>
                  <div className="relative flex-1 h-7 flex items-center">
                    {/* Recessed dark fader track */}
                    <div className="w-full h-2 rounded-full bg-[#090A0D] border border-white/10 shadow-[inset_0_2px_4px_rgba(0,0,0,0.9)] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#7F1D1D] to-[#EF4444]"
                        style={{ width: `${Math.max(0, Math.min(100, gainRatio * 100))}%` }}
                      />
                    </div>
                    {/* Metallic Akai-style fader cap */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-[4px] bg-gradient-to-b from-[#3F444E] to-[#23262C] border border-white/25 shadow-[0_2px_6px_rgba(0,0,0,0.85)] flex items-center justify-center"
                      style={{ left: `${Math.max(4, Math.min(96, gainRatio * 100))}%` }}
                    >
                      <span className="w-0.5 h-3 rounded-full bg-[#EF4444]" />
                    </div>
                    {/* Real accessible native range slider overlaid */}
                    <input
                      type="range"
                      aria-label="Gain Master"
                      min={-12}
                      max={18}
                      step={1}
                      value={fx.gainDb}
                      onChange={(e) =>
                        onUpdateEffects({ gainDb: Number(e.target.value), styleId: undefined })
                      }
                      className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                    />
                  </div>
                  <span className="font-mono-tabular w-12 text-right text-xs font-semibold text-[#F1F3F7] shrink-0">
                    {fx.gainDb > 0 ? '+' : ''}
                    {fx.gainDb} dB
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Hardware Chassis Screw Rail */}
          <div className="flex items-center justify-between pt-1 text-[10px] text-[#666C77]">
            <CornerScrew />
            <span className="font-mono-tabular">
              Traitement audio 100 % local · {clip.title}
            </span>
            <CornerScrew />
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Strip: Background Ambience + Auto-Ducking | Offline Export & Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Background Music / Ambience + Auto-Ducking */}
        <section className="lg:col-span-7 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--sk-ink)] flex items-center gap-1.5">
                <Music2 className="w-4 h-4 text-[#2B879E]" />
                <span>Musique de fond & Ducking automatique</span>
              </h3>
              <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                Ajoutez une ambiance douce ou une musique sous votre voix : le fond sonore baisse
                tout seul dès que vous parlez.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            {AMBIENCE_OPTIONS.map((opt) => {
              const active = bg.source === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateBackground({
                      ...bg,
                      source: opt.id,
                      clipId: opt.id === 'clip' ? bg.clipId ?? otherClips[0]?.id : undefined,
                    })
                  }
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                    active
                      ? 'border-[#2B879E] bg-[#2B879E]/10 text-[#2B879E]'
                      : 'border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                  }`}
                >
                  <span className="block font-semibold">{opt.label}</span>
                  <span className="block text-[11px] text-[var(--sk-muted)] mt-0.5">
                    {opt.hint}
                  </span>
                </button>
              );
            })}
          </div>

          {bg.source === 'clip' && (
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-muted)]">
                Piste musicale de votre médiathèque (jouée en boucle)
              </span>
              {otherClips.length === 0 ? (
                <p className="text-xs text-[var(--sk-muted)] p-2.5 rounded-lg border border-dashed border-[var(--sk-border)]">
                  Importez une deuxième piste (musique ou ambiance) dans la médiathèque pour la
                  mixer en fond.
                </p>
              ) : (
                <select
                  value={bg.clipId ?? ''}
                  onChange={(e) => onUpdateBackground({ ...bg, clipId: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                >
                  {otherClips.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({formatTimecode(c.durationSec)})
                    </option>
                  ))}
                </select>
              )}
            </label>
          )}

          {bg.source !== 'none' && (
            <div className="pt-3 border-t border-[var(--sk-border)] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="space-y-1.5">
                <span className="flex justify-between font-medium">
                  <span className="inline-flex items-center gap-1">
                    <Volume2 className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
                    <span>Volume du fond sonore</span>
                  </span>
                  <span className="font-mono-tabular text-[var(--sk-muted)]">
                    {Math.round(bg.volume * 100)} %
                  </span>
                </span>
                <input
                  type="range"
                  min={0.05}
                  max={0.85}
                  step={0.02}
                  value={bg.volume}
                  onChange={(e) => onUpdateBackground({ ...bg, volume: Number(e.target.value) })}
                  className="w-full accent-[#2B879E] cursor-pointer"
                />
              </label>

              <div className="space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-medium">Ducking auto (baisse pendant la voix)</span>
                  <input
                    type="checkbox"
                    checked={bg.ducking}
                    onChange={(e) => onUpdateBackground({ ...bg, ducking: e.target.checked })}
                    className="accent-[#2B879E] w-4 h-4"
                  />
                </label>
                {bg.ducking && (
                  <label className="space-y-1 block">
                    <span className="flex justify-between text-[11px] text-[var(--sk-muted)]">
                      <span>Atténuation pendant la parole</span>
                      <span className="font-mono-tabular">−{bg.duckingDepthDb} dB</span>
                    </span>
                    <input
                      type="range"
                      min={6}
                      max={20}
                      step={1}
                      value={bg.duckingDepthDb}
                      onChange={(e) =>
                        onUpdateBackground({ ...bg, duckingDepthDb: Number(e.target.value) })
                      }
                      className="w-full accent-[#2B879E] cursor-pointer"
                    />
                  </label>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Export WAV & Track Notes */}
        <section className="lg:col-span-5 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--sk-ink)]">Export audio hors ligne</h3>
            <p className="text-xs text-[var(--sk-muted)] mt-0.5">
              Applique la console FX, les bruitages et le fond sonore en WAV 16-bit sans perte.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => onChangeExportMono(false)}
              className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                !exportMono
                  ? 'border-[#2B879E] bg-[#2B879E]/10 text-[#2B879E]'
                  : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
              }`}
            >
              <span className="block font-semibold">WAV Stéréo HD</span>
              <span className="block text-[11px] opacity-80">Musique & qualité max</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeExportMono(true)}
              className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                exportMono
                  ? 'border-[#2B879E] bg-[#2B879E]/10 text-[#2B879E]'
                  : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
              }`}
            >
              <span className="block font-semibold">WAV Mono (Voix)</span>
              <span className="block text-[11px] opacity-80">2× plus léger</span>
            </button>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={exporting}
              onClick={() => onExportWav(false)}
              className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-xl bg-[#2B879E] hover:bg-[#237286] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>
                {exporting
                  ? 'Rendu en cours…'
                  : `Télécharger WAV (${formatTimecode(outputDuration)})`}
              </span>
            </button>

            {hasSelection && (
              <button
                type="button"
                disabled={exporting}
                onClick={() => onExportWav(true)}
                className="w-full inline-flex items-center justify-center gap-2 h-9 rounded-xl border border-[#2B879E] text-[#2B879E] hover:bg-[#2B879E]/10 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exporter la sélection ({selectionDurSec.toFixed(2)} s)</span>
              </button>
            )}

            <button
              type="button"
              disabled={exporting}
              onClick={onBounce}
              className="w-full inline-flex items-center justify-center gap-2 h-9 rounded-xl border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              <CopyPlus className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
              <span>Dupliquer en nouvelle piste montée</span>
            </button>
          </div>

          <div className="pt-3 border-t border-[var(--sk-border)] space-y-1.5">
            <span className="text-xs font-semibold text-[var(--sk-ink)] block">
              Notes de la piste
            </span>
            <textarea
              value={clip.notes}
              onChange={(e) => onUpdateNotes(e.target.value)}
              rows={3}
              placeholder="Notes, script ou rappel…"
              className="w-full p-2.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs leading-relaxed resize-y focus:outline-none focus:border-[#2B879E]"
            />
          </div>
        </section>
      </div>
    </div>
  );
}
