import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Crop,
  FileText,
  Film,
  Pause,
  Play,
  Redo2,
  Repeat,
  RotateCcw,
  Scissors,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { getBlob } from '../../core/storage';
import { AudiogramStudioView } from './AudiogramStudioView';
import {
  analyzeBpmAndKey,
  decodeAudioBlob,
  detectSilences,
  encodeWavBlob,
  estimateOutputDuration,
  formatTimecode,
  getAudioContext,
  renderProcessedBuffer,
  type DetectedSilence,
} from './audioEngine';
import { ConsoleFxRack } from './ConsoleFxRack';
import {
  DEFAULT_BACKGROUND_MIX,
  DEFAULT_ONDE_EFFECTS,
  hasActiveProcessing,
  normalizeEffects,
  ONDE_SFX_META,
  type OndeAnalysisResult,
  type OndeBackgroundMix,
  type OndeClip,
  type OndeEditState,
  type OndeEffects,
  type OndeMarker,
  type OndeSfxInsert,
  type OndeSfxKind,
} from './types';
import { WaveformCanvas } from './WaveformCanvas';

export type OndeStudioTab = 'edit' | 'console' | 'audiogram';

interface StudioEditorViewProps {
  clip: OndeClip;
  allClips: OndeClip[];
  sourceBuffer: AudioBuffer;
  dark: boolean;
  activeTab: OndeStudioTab;
  onChangeTab: (tab: OndeStudioTab) => void;
  onUpdateClip: (clipId: string, patch: Partial<OndeClip>) => void;
  onBounceToNewClip: (wavBlob: Blob, suggestedTitle: string, sourceClip: OndeClip) => Promise<void>;
  onSendChaptersToPlume: (clip: OndeClip) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function StudioEditorView({
  clip,
  allClips,
  sourceBuffer,
  dark,
  activeTab,
  onChangeTab,
  onUpdateClip,
  onBounceToNewClip,
  onSendChaptersToPlume,
  onNotify,
}: StudioEditorViewProps) {
  const [selection, setSelection] = useState<{ start: number; end: number } | null>(null);
  const [playheadSec, setPlayheadSec] = useState(clip.edit.trimStart || 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [listenMode, setListenMode] = useState<'processed' | 'original'>('processed');
  const [rendering, setRendering] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportMono, setExportMono] = useState(false);

  // Silence detector controls
  const [silenceThresholdDb, setSilenceThresholdDb] = useState(-34);
  const [silenceMinSec, setSilenceMinSec] = useState(0.7);
  const [silenceKeepSec, setSilenceKeepSec] = useState(0.2);
  const [previewSilences, setPreviewSilences] = useState(false);

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<OndeEditState[]>([]);
  const [redoStack, setRedoStack] = useState<OndeEditState[]>([]);

  // Background clip buffer (when mixing another track with auto-ducking)
  const [bgClipBuffer, setBgClipBuffer] = useState<AudioBuffer | null>(null);
  const [analysis, setAnalysis] = useState<OndeAnalysisResult | null>(null);

  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const playbackMetaRef = useRef<{
    ctxStart: number;
    offsetSec: number;
    rangeStart: number;
    rangeEnd: number;
    mode: 'processed' | 'original';
    bufferDuration: number;
  } | null>(null);
  const renderedCacheRef = useRef<{ sig: string; buffer: AudioBuffer } | null>(null);

  const duration = Math.max(0.01, sourceBuffer.duration);
  const effectiveTrimEnd = clip.edit.trimEnd > 0 ? Math.min(duration, clip.edit.trimEnd) : duration;
  const outputDuration = useMemo(
    () => estimateOutputDuration(duration, clip.edit),
    [duration, clip.edit],
  );
  const processedActive = useMemo(
    () => hasActiveProcessing(clip.edit, duration),
    [clip.edit, duration],
  );

  const otherClips = useMemo(
    () => allClips.filter((c) => c.id !== clip.id),
    [allClips, clip.id],
  );

  // Analyze BPM & Musical Key asynchronously when buffer changes
  useEffect(() => {
    setAnalysis(null);
    const id = window.setTimeout(() => {
      try {
        setAnalysis(analyzeBpmAndKey(sourceBuffer));
      } catch {
        setAnalysis(null);
      }
    }, 30);
    return () => window.clearTimeout(id);
  }, [sourceBuffer]);

  // Decode selected background clip if user picked another library clip
  const bgClipId = clip.edit.background?.source === 'clip' ? clip.edit.background.clipId : undefined;
  useEffect(() => {
    if (!bgClipId) {
      setBgClipBuffer(null);
      return;
    }
    const target = allClips.find((c) => c.id === bgClipId);
    if (!target) {
      setBgClipBuffer(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const entry = await getBlob('onde', target.blobId);
        if (!entry || cancelled) return;
        const decoded = await decodeAudioBlob(entry.blob);
        if (!cancelled) setBgClipBuffer(decoded);
      } catch {
        if (!cancelled) setBgClipBuffer(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bgClipId, allClips]);

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (activeSourceRef.current) {
      activeSourceRef.current.onended = null;
      try {
        activeSourceRef.current.stop();
      } catch {
        // Ignore already stopped
      }
      activeSourceRef.current.disconnect();
      activeSourceRef.current = null;
    }
    playbackMetaRef.current = null;
    setIsPlaying(false);
  }, []);

  // Reset local state when switching clip
  useEffect(() => {
    stopPlayback();
    setSelection(null);
    setPlayheadSec(clip.edit.trimStart || 0);
    setUndoStack([]);
    setRedoStack([]);
    setPreviewSilences(false);
    renderedCacheRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip.id]);

  // Cleanup on unmount
  useEffect(() => {
    return () => stopPlayback();
  }, [stopPlayback]);

  const commitEdit = useCallback(
    (nextEdit: OndeEditState, recordUndo = true) => {
      if (recordUndo) {
        setUndoStack((prev) => [...prev.slice(-29), clip.edit]);
        setRedoStack([]);
      }
      onUpdateClip(clip.id, { edit: nextEdit, updatedAt: Date.now() });
    },
    [clip.id, clip.edit, onUpdateClip],
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, clip.edit]);
    onUpdateClip(clip.id, { edit: prev, updatedAt: Date.now() });
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, clip.edit]);
    onUpdateClip(clip.id, { edit: next, updatedAt: Date.now() });
  };

  const detectedSilences: DetectedSilence[] = useMemo(() => {
    return detectSilences(
      sourceBuffer,
      silenceThresholdDb,
      silenceMinSec,
      silenceKeepSec,
      clip.edit.trimStart,
      effectiveTrimEnd,
    );
  }, [
    sourceBuffer,
    silenceThresholdDb,
    silenceMinSec,
    silenceKeepSec,
    clip.edit.trimStart,
    effectiveTrimEnd,
  ]);

  const detectedSilenceSavedSec = useMemo(
    () => detectedSilences.reduce((acc, s) => acc + (s.cutEnd - s.cutStart), 0),
    [detectedSilences],
  );

  const getProcessedBufferCached = useCallback(async (): Promise<AudioBuffer> => {
    const sig = `${clip.id}:${JSON.stringify(clip.edit)}:${bgClipBuffer ? bgClipBuffer.length : 0}`;
    if (renderedCacheRef.current && renderedCacheRef.current.sig === sig) {
      return renderedCacheRef.current.buffer;
    }
    setRendering(true);
    try {
      const rendered = await renderProcessedBuffer(
        sourceBuffer,
        clip.edit,
        undefined,
        bgClipBuffer,
      );
      renderedCacheRef.current = { sig, buffer: rendered };
      return rendered;
    } finally {
      setRendering(false);
    }
  }, [clip.id, clip.edit, sourceBuffer, bgClipBuffer]);

  const startPlayback = useCallback(
    async (explicitStartSec?: number, overrideMode?: 'processed' | 'original') => {
      stopPlayback();
      const ctx = getAudioContext();
      if (ctx.state === 'suspended') await ctx.resume();

      const mode = overrideMode ?? listenMode;
      const useProcessed = mode === 'processed' && processedActive;

      let bufToPlay: AudioBuffer;
      let startOffset = 0;
      let playDur = duration;
      let mapRangeStart = 0;
      let mapRangeEnd = duration;

      if (useProcessed) {
        bufToPlay = await getProcessedBufferCached();
        mapRangeStart = clip.edit.trimStart;
        mapRangeEnd = effectiveTrimEnd;
        const trimSpan = Math.max(0.01, mapRangeEnd - mapRangeStart);

        if (selection && selection.end - selection.start > 0.05) {
          const ratioStart = Math.max(0, Math.min(1, (selection.start - mapRangeStart) / trimSpan));
          const ratioEnd = Math.max(
            ratioStart + 0.01,
            Math.min(1, (selection.end - mapRangeStart) / trimSpan),
          );
          startOffset = ratioStart * bufToPlay.duration;
          playDur = Math.max(0.05, (ratioEnd - ratioStart) * bufToPlay.duration);
          mapRangeStart = selection.start;
          mapRangeEnd = selection.end;
        } else {
          const requested = explicitStartSec ?? playheadSec;
          const clamped =
            requested < clip.edit.trimStart || requested >= effectiveTrimEnd - 0.05
              ? clip.edit.trimStart
              : requested;
          const ratio = Math.max(0, Math.min(0.99, (clamped - clip.edit.trimStart) / trimSpan));
          startOffset = ratio * bufToPlay.duration;
          playDur = Math.max(0.05, bufToPlay.duration - startOffset);
        }
      } else {
        bufToPlay = sourceBuffer;
        if (selection && selection.end - selection.start > 0.05) {
          startOffset = selection.start;
          playDur = selection.end - selection.start;
          mapRangeStart = selection.start;
          mapRangeEnd = selection.end;
        } else {
          const requested = explicitStartSec ?? playheadSec;
          startOffset = requested >= duration - 0.05 ? 0 : Math.max(0, requested);
          playDur = Math.max(0.05, duration - startOffset);
          mapRangeStart = 0;
          mapRangeEnd = duration;
        }
      }

      const node = ctx.createBufferSource();
      node.buffer = bufToPlay;
      node.loop = loopEnabled;
      if (loopEnabled) {
        node.loopStart = startOffset;
        node.loopEnd = Math.min(bufToPlay.duration, startOffset + playDur);
      }
      node.connect(ctx.destination);

      const ctxStart = ctx.currentTime;
      playbackMetaRef.current = {
        ctxStart,
        offsetSec: startOffset,
        rangeStart: mapRangeStart,
        rangeEnd: mapRangeEnd,
        mode: useProcessed ? 'processed' : 'original',
        bufferDuration: bufToPlay.duration,
      };

      node.onended = () => {
        if (!loopEnabled && activeSourceRef.current === node) {
          stopPlayback();
          setPlayheadSec(selection ? selection.start : clip.edit.trimStart);
        }
      };

      if (loopEnabled) node.start(0, startOffset);
      else node.start(0, startOffset, playDur);

      activeSourceRef.current = node;
      setIsPlaying(true);

      const tick = () => {
        const meta = playbackMetaRef.current;
        if (!meta) return;
        const elapsed = ctx.currentTime - meta.ctxStart;
        const localPos = loopEnabled
          ? meta.offsetSec + (elapsed % Math.max(0.05, playDur))
          : meta.offsetSec + elapsed;

        if (meta.mode === 'processed') {
          const frac = Math.max(0, Math.min(1, localPos / Math.max(0.01, meta.bufferDuration)));
          const mapped = clip.edit.trimStart + frac * (effectiveTrimEnd - clip.edit.trimStart);
          setPlayheadSec(mapped);
        } else {
          setPlayheadSec(Math.min(duration, localPos));
        }

        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [
      stopPlayback,
      listenMode,
      processedActive,
      duration,
      getProcessedBufferCached,
      clip.edit.trimStart,
      effectiveTrimEnd,
      selection,
      playheadSec,
      sourceBuffer,
      loopEnabled,
    ],
  );

  // Spacebar play/pause when not in Audiogram view
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (activeTab === 'audiogram') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (isPlaying) stopPlayback();
        else void startPlayback();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, isPlaying, stopPlayback, startPlayback]);

  // Invalidate cache when edits or background buffer change
  useEffect(() => {
    renderedCacheRef.current = null;
    if (isPlaying && listenMode === 'processed') {
      stopPlayback();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip.edit, bgClipBuffer]);

  const handleTogglePlay = () => {
    if (isPlaying) stopPlayback();
    else void startPlayback();
  };

  const handleSeek = (sec: number) => {
    setPlayheadSec(sec);
    if (isPlaying) void startPlayback(sec);
  };

  const handleSkip = (deltaSec: number) => {
    handleSeek(Math.max(0, Math.min(duration, playheadSec + deltaSec)));
  };

  const handleSwitchListenMode = (mode: 'processed' | 'original') => {
    setListenMode(mode);
    if (isPlaying) void startPlayback(playheadSec, mode);
  };

  // Editing operations
  const handleTrimToSelection = () => {
    if (!selection || selection.end - selection.start < 0.08) return;
    commitEdit({
      ...clip.edit,
      trimStart: Number(selection.start.toFixed(3)),
      trimEnd: Number(selection.end.toFixed(3)),
    });
    setPlayheadSec(selection.start);
    setSelection(null);
    onNotify('Piste rognée sur la sélection.', 'success');
  };

  const handleAddRegion = (kind: 'cut' | 'mute') => {
    if (!selection || selection.end - selection.start < 0.05) return;
    const region = {
      id: `reg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      start: Number(selection.start.toFixed(3)),
      end: Number(selection.end.toFixed(3)),
      kind,
    };
    commitEdit({
      ...clip.edit,
      regions: [...clip.edit.regions, region].sort((a, b) => a.start - b.start),
    });
    setSelection(null);
    onNotify(
      kind === 'cut' ? 'Passage marqué à couper (non destructif).' : 'Passage rendu muet.',
      'success',
    );
  };

  const handleInsertSfx = (kind: OndeSfxKind) => {
    const meta = ONDE_SFX_META[kind];
    const useSel = Boolean(selection && selection.end - selection.start >= 0.08);
    const start = useSel && selection ? selection.start : playheadSec;
    const dur =
      kind === 'censor-beep' && useSel && selection
        ? selection.end - selection.start
        : meta.defaultDur;

    const ins: OndeSfxInsert = {
      id: `sfx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      kind,
      start: Number(Math.max(0, Math.min(duration - 0.05, start)).toFixed(3)),
      duration: Number(Math.max(0.15, Math.min(duration - start, dur)).toFixed(3)),
      replaceSource: meta.replaceSource,
      volume: kind === 'censor-beep' ? 0.72 : 0.8,
    };

    commitEdit({
      ...clip.edit,
      inserts: [...(clip.edit.inserts ?? []), ins].sort((a, b) => a.start - b.start),
    });
    setSelection(null);
    onNotify(
      `« ${meta.label} » posé à ${formatTimecode(ins.start)}${meta.replaceSource ? ' (masque la voix dessous)' : ''}.`,
      'success',
    );
  };

  const handleApplyDetectedSilences = () => {
    if (detectedSilences.length === 0) {
      onNotify('Aucun silence détecté avec ces réglages.', 'info');
      return;
    }
    const newCutRegions = detectedSilences.map((s, idx) => ({
      id: `sil-${Date.now()}-${idx}`,
      start: Number(s.cutStart.toFixed(3)),
      end: Number(s.cutEnd.toFixed(3)),
      kind: 'cut' as const,
    }));
    commitEdit({
      ...clip.edit,
      regions: [...clip.edit.regions, ...newCutRegions].sort((a, b) => a.start - b.start),
    });
    setPreviewSilences(false);
    onNotify(
      `${newCutRegions.length} silence${newCutRegions.length > 1 ? 's' : ''} raccourci${newCutRegions.length > 1 ? 's' : ''} (−${detectedSilenceSavedSec.toFixed(1)} s).`,
      'success',
    );
  };

  const handleAddMarkerAtPlayhead = () => {
    const marker: OndeMarker = {
      id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      time: Number(playheadSec.toFixed(2)),
      label: `Repère ${clip.edit.markers.length + 1}`,
    };
    commitEdit({
      ...clip.edit,
      markers: [...clip.edit.markers, marker].sort((a, b) => a.time - b.time),
    });
    onNotify(`Marqueur posé à ${formatTimecode(marker.time)}.`, 'info');
  };

  const handleResetAllEdits = () => {
    commitEdit({
      trimStart: 0,
      trimEnd: duration,
      fadeInSec: 0,
      fadeOutSec: 0,
      regions: [],
      markers: clip.edit.markers,
      inserts: [],
      background: { ...DEFAULT_BACKGROUND_MIX },
      effects: { ...DEFAULT_ONDE_EFFECTS },
    });
    setSelection(null);
    onNotify('Montage, bruitages et console FX réinitialisés (marqueurs conservés).', 'info');
  };

  const updateEffects = (patch: Partial<OndeEffects>) => {
    commitEdit({
      ...clip.edit,
      effects: { ...normalizeEffects(clip.edit.effects), ...patch },
    });
  };

  const handleApplyStylePad = (effects: OndeEffects, padLabel: string) => {
    commitEdit({ ...clip.edit, effects });
    onNotify(`Style sonore « ${padLabel} » activé.`, 'info');
  };

  const handleUpdateBackground = (bg: OndeBackgroundMix) => {
    commitEdit({ ...clip.edit, background: bg });
  };

  const handleExportWav = async (selectionOnly: boolean) => {
    setExporting(true);
    try {
      const range =
        selectionOnly && selection && selection.end - selection.start > 0.05
          ? selection
          : undefined;
      const rendered = range
        ? await renderProcessedBuffer(sourceBuffer, clip.edit, range, bgClipBuffer)
        : await getProcessedBufferCached();
      const wavBlob = encodeWavBlob(rendered, exportMono);
      const url = URL.createObjectURL(wavBlob);
      const a = document.createElement('a');
      const slug = clip.title
        .toLowerCase()
        .replace(/[^a-z0-9à-ÿ]+/gi, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);
      a.href = url;
      a.download = `${slug || 'onde-audio'}${range ? '-extrait' : ''}.wav`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify(
        `Export WAV (${exportMono ? 'Mono' : 'Stéréo'}) prêt · ${(wavBlob.size / (1024 * 1024)).toFixed(2)} Mo.`,
        'success',
      );
    } catch {
      onNotify('Impossible d’exporter cette piste audio.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleBounce = async () => {
    setExporting(true);
    try {
      const rendered = await getProcessedBufferCached();
      const wavBlob = encodeWavBlob(rendered, exportMono);
      await onBounceToNewClip(wavBlob, `${clip.title} (monté)`, clip);
    } finally {
      setExporting(false);
    }
  };

  const inserts = clip.edit.inserts ?? [];

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Top Anchored Waveform + Transport Studio Deck (shown on Montage & Console tabs) */}
      {activeTab !== 'audiogram' && (
        <section className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 md:p-5 space-y-4">
          {/* Track Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={clip.title}
                onChange={(e) => onUpdateClip(clip.id, { title: e.target.value })}
                aria-label="Titre de la piste audio"
                className="w-full max-w-md text-base font-semibold tracking-tight bg-transparent text-[var(--sk-ink)] border-b border-transparent hover:border-[var(--sk-border)] focus:border-[#2B879E] focus:outline-none pb-0.5"
              />
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--sk-muted)] font-mono-tabular mt-0.5">
                <span>Source : {formatTimecode(duration)}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--sk-ink)] font-medium">
                  Sortie : {formatTimecode(outputDuration)}
                </span>
                {analysis?.bpm && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{analysis.bpm} BPM</span>
                  </>
                )}
                {analysis && analysis.musicalKey !== 'Indéterminée' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{analysis.musicalKey}</span>
                  </>
                )}
              </div>
            </div>

            {/* A/B Switch + Undo / Redo / Reset */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleSwitchListenMode('processed')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    listenMode === 'processed'
                      ? 'bg-[#2B879E] text-white'
                      : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  Écoute Traité
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchListenMode('original')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    listenMode === 'original'
                      ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-2xs'
                      : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  Original (A/B)
                </button>
              </div>

              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                title="Annuler la dernière modification"
                aria-label="Annuler"
                className="w-8 h-8 rounded-lg border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                title="Rétablir"
                aria-label="Rétablir"
                className="w-8 h-8 rounded-lg border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-35 cursor-pointer"
              >
                <Redo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetAllEdits}
                disabled={!processedActive}
                title="Réinitialiser toutes les coupes et effets"
                className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-35 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Réinitialiser</span>
              </button>
            </div>
          </div>

          {/* Interactive Waveform */}
          <WaveformCanvas
            buffer={sourceBuffer}
            dark={dark}
            playheadSec={playheadSec}
            trimStart={clip.edit.trimStart}
            trimEnd={effectiveTrimEnd}
            fadeInSec={clip.edit.fadeInSec}
            fadeOutSec={clip.edit.fadeOutSec}
            regions={clip.edit.regions}
            markers={clip.edit.markers}
            detectedSilences={previewSilences ? detectedSilences : []}
            selection={selection}
            onSeek={handleSeek}
            onSelectRange={setSelection}
            onChangeTrim={(nextStart, nextEnd) =>
              commitEdit({ ...clip.edit, trimStart: nextStart, trimEnd: nextEnd }, false)
            }
            onClickMarker={(m) => handleSeek(m.time)}
          />

          {/* Transport Bar + 3-Tab Studio Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={rendering}
                className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-[#2B879E] hover:bg-[#237286] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{rendering ? 'Calcul…' : isPlaying ? 'Pause' : 'Lire'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  setPlayheadSec(selection ? selection.start : clip.edit.trimStart);
                }}
                title="Arrêter et revenir au début"
                aria-label="Arrêter"
                className="w-9 h-9 rounded-lg border border-[var(--sk-border)] flex items-center justify-center hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleSkip(-5)}
                title="Reculer de 5 secondes"
                className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg border border-[var(--sk-border)] text-xs font-mono-tabular hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
                <span>-5s</span>
              </button>

              <button
                type="button"
                onClick={() => handleSkip(5)}
                title="Avancer de 5 secondes"
                className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg border border-[var(--sk-border)] text-xs font-mono-tabular hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <span>+5s</span>
                <SkipForward className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setLoopEnabled((v) => !v)}
                aria-pressed={loopEnabled}
                title="Lire en boucle"
                className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                  loopEnabled
                    ? 'border-[#2B879E] bg-[#2B879E]/12 text-[#2B879E]'
                    : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>

              <div className="pl-2 font-mono-tabular text-sm text-[var(--sk-ink)]">
                {formatTimecode(playheadSec)}{' '}
                <span className="text-[var(--sk-muted)]">/ {formatTimecode(duration)}</span>
              </div>
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--sk-bg)] border border-[var(--sk-border)] text-xs">
              <button
                type="button"
                onClick={() => onChangeTab('edit')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                  activeTab === 'edit'
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] font-semibold shadow-2xs'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Montage & Bruitages</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('console')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                  activeTab === 'console'
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] font-semibold shadow-2xs'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Console FX & Styles</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  onChangeTab('audiogram');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer text-[var(--sk-muted)] hover:text-[var(--sk-ink)] transition-colors"
              >
                <Film className="w-3.5 h-3.5" />
                <span>Vidéo 1440p</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Panel 1: Montage, Auto-Silences, Censor Beep & SFX Inserts */}
      {activeTab === 'edit' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-5">
            {/* Selection, Cuts & Fades */}
            <section className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                  Coupes & fondus non destructifs
                </h3>
                <p className="text-xs text-[var(--sk-muted)]">
                  Glissez sur la forme d’onde pour sélectionner un passage, ou déplacez les deux
                  poignées bleues de rognage.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!selection}
                  onClick={handleTrimToSelection}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--sk-border)] hover:border-[#2B879E] hover:text-[#2B879E] text-xs font-medium disabled:opacity-40 cursor-pointer"
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>Garder la sélection</span>
                </button>
                <button
                  type="button"
                  disabled={!selection}
                  onClick={() => handleAddRegion('cut')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--sk-border)] hover:border-red-500 hover:text-red-600 text-xs font-medium disabled:opacity-40 cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>Couper la sélection</span>
                </button>
                <button
                  type="button"
                  disabled={!selection}
                  onClick={() => handleAddRegion('mute')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--sk-border)] hover:border-amber-600 hover:text-amber-700 text-xs font-medium disabled:opacity-40 cursor-pointer"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Rendre muet</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddMarkerAtPlayhead}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-amber-600" />
                  <span>Marqueur ici</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--sk-border)] text-xs">
                <label className="space-y-1.5">
                  <span className="flex justify-between font-medium">
                    <span>Fondu d’entrée (Fade In)</span>
                    <span className="font-mono-tabular text-[var(--sk-muted)]">
                      {clip.edit.fadeInSec.toFixed(1)} s
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.min(5, Number((duration / 2).toFixed(1)))}
                    step={0.1}
                    value={clip.edit.fadeInSec}
                    onChange={(e) =>
                      commitEdit({ ...clip.edit, fadeInSec: Number(e.target.value) }, false)
                    }
                    className="w-full accent-[#2B879E] cursor-pointer"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="flex justify-between font-medium">
                    <span>Fondu de sortie (Fade Out)</span>
                    <span className="font-mono-tabular text-[var(--sk-muted)]">
                      {clip.edit.fadeOutSec.toFixed(1)} s
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.min(5, Number((duration / 2).toFixed(1)))}
                    step={0.1}
                    value={clip.edit.fadeOutSec}
                    onChange={(e) =>
                      commitEdit({ ...clip.edit, fadeOutSec: Number(e.target.value) }, false)
                    }
                    className="w-full accent-[#2B879E] cursor-pointer"
                  />
                </label>
              </div>
            </section>

            {/* 1-Click Censor Beep & Synthesized SFX Box */}
            <section className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3.5">
              <div>
                <h3 className="text-sm font-semibold text-[var(--sk-ink)] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#2B879E]" />
                  <span>Boîte à bruitages & Bip de censure (1 clic)</span>
                </h3>
                <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                  Insère un son synthétisé 100 % hors ligne au curseur (ou sur toute la sélection
                  pour le Bip de censure).
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {(Object.keys(ONDE_SFX_META) as OndeSfxKind[]).map((kind) => {
                  const meta = ONDE_SFX_META[kind];
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => handleInsertSfx(kind)}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                        kind === 'censor-beep'
                          ? 'border-amber-500/45 bg-amber-500/8 hover:border-amber-500 text-[var(--sk-ink)]'
                          : 'border-[var(--sk-border)] hover:border-[#2B879E] hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                      }`}
                    >
                      <span className="block font-semibold">{meta.label}</span>
                      <span className="block text-[10px] text-[var(--sk-muted)] mt-0.5 leading-snug">
                        {meta.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Automatic Silence Trimmer */}
            <section className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--sk-ink)] flex items-center gap-1.5">
                    <Wand2 className="w-4 h-4 text-[#2B879E]" />
                    <span>Raccourcir les silences automatiquement</span>
                  </h3>
                  <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                    Détecte les pauses trop longues pour dynamiser un mémo vocal ou un podcast.
                  </p>
                </div>
                <span className="font-mono-tabular text-xs font-medium text-[#2B879E]">
                  {detectedSilences.length} détecté{detectedSilences.length > 1 ? 's' : ''} · −
                  {detectedSilenceSavedSec.toFixed(1)} s
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1.5">
                  <span className="flex justify-between">
                    <span className="text-[var(--sk-muted)]">Seuil</span>
                    <span className="font-mono-tabular">{silenceThresholdDb} dB</span>
                  </span>
                  <input
                    type="range"
                    min={-48}
                    max={-18}
                    step={1}
                    value={silenceThresholdDb}
                    onChange={(e) => setSilenceThresholdDb(Number(e.target.value))}
                    className="w-full accent-[#2B879E] cursor-pointer"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="flex justify-between">
                    <span className="text-[var(--sk-muted)]">Silence min.</span>
                    <span className="font-mono-tabular">{silenceMinSec.toFixed(1)} s</span>
                  </span>
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.1}
                    value={silenceMinSec}
                    onChange={(e) => setSilenceMinSec(Number(e.target.value))}
                    className="w-full accent-[#2B879E] cursor-pointer"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="flex justify-between">
                    <span className="text-[var(--sk-muted)]">Pause gardée</span>
                    <span className="font-mono-tabular">{silenceKeepSec.toFixed(2)} s</span>
                  </span>
                  <input
                    type="range"
                    min={0.05}
                    max={0.5}
                    step={0.05}
                    value={silenceKeepSec}
                    onChange={(e) => setSilenceKeepSec(Number(e.target.value))}
                    className="w-full accent-[#2B879E] cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPreviewSilences((v) => !v)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                    previewSilences
                      ? 'border-[#2B879E] bg-[#2B879E]/10 text-[#2B879E]'
                      : 'border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)]'
                  }`}
                >
                  {previewSilences ? 'Masquer l’aperçu sur l’onde' : 'Voir les silences sur l’onde'}
                </button>
                <button
                  type="button"
                  disabled={detectedSilences.length === 0}
                  onClick={handleApplyDetectedSilences}
                  className="px-3.5 py-2 rounded-lg bg-[#2B879E] hover:bg-[#237286] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Couper les {detectedSilences.length} silences détectés
                </button>
              </div>
            </section>
          </div>

          {/* Right: Active Cuts, SFX Inserts & Markers */}
          <div className="lg:col-span-5 space-y-5">
            {/* Active SFX Inserts */}
            {inserts.length > 0 && (
              <section className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                    Bruitages & bips insérés
                  </h3>
                  <span className="font-mono-tabular text-xs text-[var(--sk-muted)]">
                    {inserts.length}
                  </span>
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {inserts.map((ins) => (
                    <div
                      key={ins.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleSeek(ins.start)}
                        className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
                      >
                        <span className="font-semibold text-[#2B879E]">
                          {ONDE_SFX_META[ins.kind].label}
                        </span>
                        <span className="font-mono-tabular text-[var(--sk-muted)]">
                          {formatTimecode(ins.start)} ({ins.duration.toFixed(2)} s)
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          commitEdit({
                            ...clip.edit,
                            inserts: inserts.filter((item) => item.id !== ins.id),
                          })
                        }
                        aria-label="Retirer ce bruitage"
                        className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Non-destructive cut & mute regions */}
            <section className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                  Zones coupées ou muettes
                </h3>
                <span className="font-mono-tabular text-xs text-[var(--sk-muted)]">
                  {clip.edit.regions.length}
                </span>
              </div>

              {clip.edit.regions.length === 0 ? (
                <p className="text-xs text-[var(--sk-muted)]">
                  Aucune coupe pour le moment. Sélectionnez un passage sur la forme d’onde pour le
                  couper, le rendre muet ou poser un bip de censure.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {clip.edit.regions.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleSeek(r.start)}
                        className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
                      >
                        <span
                          className={`font-semibold ${
                            r.kind === 'cut'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {r.kind === 'cut' ? 'Coupe' : 'Muet'}
                        </span>
                        <span className="font-mono-tabular text-[var(--sk-muted)] truncate">
                          {formatTimecode(r.start)} → {formatTimecode(r.end)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          commitEdit({
                            ...clip.edit,
                            regions: clip.edit.regions.filter((item) => item.id !== r.id),
                          })
                        }
                        aria-label="Restaurer ce passage"
                        className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Timestamped Markers & Chapters */}
            <section className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                  Marqueurs & chapitres
                </h3>
                {clip.edit.markers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSendChaptersToPlume(clip)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2B879E] hover:underline cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Envoyer vers Plume</span>
                  </button>
                )}
              </div>

              {clip.edit.markers.length === 0 ? (
                <p className="text-xs text-[var(--sk-muted)]">
                  Cliquez sur « Marqueur ici » pour chapitrer ou repérer vos meilleurs passages.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {clip.edit.markers.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleSeek(m.time)}
                        className="font-mono-tabular text-[#2B879E] hover:underline shrink-0 cursor-pointer"
                      >
                        {formatTimecode(m.time)}
                      </button>
                      <input
                        type="text"
                        value={m.label}
                        onChange={(e) =>
                          commitEdit(
                            {
                              ...clip.edit,
                              markers: clip.edit.markers.map((item) =>
                                item.id === m.id ? { ...item, label: e.target.value } : item,
                              ),
                            },
                            false,
                          )
                        }
                        className="flex-1 min-w-0 bg-transparent text-[var(--sk-ink)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          commitEdit({
                            ...clip.edit,
                            markers: clip.edit.markers.filter((item) => item.id !== m.id),
                          })
                        }
                        aria-label="Supprimer le marqueur"
                        className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Panel 2: Hardware VST Console FX & 16 Style Pads + Auto-Ducking Background + Export */}
      {activeTab === 'console' && (
        <ConsoleFxRack
          clip={clip}
          otherClips={otherClips}
          analysis={analysis}
          outputDuration={outputDuration}
          playheadSec={playheadSec}
          isPlaying={isPlaying}
          loopEnabled={loopEnabled}
          listenMode={listenMode}
          hasSelection={Boolean(selection && selection.end - selection.start > 0.05)}
          selectionDurSec={selection ? selection.end - selection.start : 0}
          exportMono={exportMono}
          exporting={exporting}
          onTogglePlay={handleTogglePlay}
          onStop={stopPlayback}
          onToggleLoop={() => setLoopEnabled((v) => !v)}
          onChangeListenMode={setListenMode}
          onChangeExportMono={setExportMono}
          onUpdateEffects={updateEffects}
          onApplyStylePad={handleApplyStylePad}
          onUpdateBackground={handleUpdateBackground}
          onUpdateNotes={(notes) => onUpdateClip(clip.id, { notes })}
          onExportWav={(selOnly) => void handleExportWav(selOnly)}
          onBounce={() => void handleBounce()}
        />
      )}

      {/* Panel 3: 1440p QHD YouTube Audiogram Video Studio */}
      {activeTab === 'audiogram' && (
        <AudiogramStudioView
          clip={clip}
          getPlaybackBuffer={getProcessedBufferCached}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
