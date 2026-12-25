import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  BookmarkPlus,
  Check,
  Mic,
  Pause,
  Play,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatTimecode } from './audioEngine';
import { ONDE_CATEGORY_LABELS, type OndeCategory, type OndeMarker } from './types';

interface RecorderViewProps {
  dark: boolean;
  onSaveRecording: (payload: {
    blob: Blob;
    title: string;
    category: OndeCategory;
    markers: OndeMarker[];
    notes: string;
    openInStudio: boolean;
  }) => Promise<void>;
  onImportAudio: () => void;
  onGenerateDemo: () => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

type RecStatus = 'idle' | 'recording' | 'paused' | 'review';

const QUICK_MARKER_LABELS = ['Passage clé', 'À couper', 'Idée', 'Chapitre'];

export function RecorderView({
  dark,
  onSaveRecording,
  onImportAudio,
  onGenerateDemo,
  onNotify,
}: RecorderViewProps) {
  const [status, setStatus] = useState<RecStatus>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [dbLevel, setDbLevel] = useState(-60);
  const [peakClipped, setPeakClipped] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [echoCancellation, setEchoCancellation] = useState(true);
  const [micError, setMicError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<OndeCategory>('memo');
  const [markers, setMarkers] = useState<OndeMarker[]>([]);
  const [notes, setNotes] = useState('');
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const accumulatedSecRef = useRef<number>(0);
  const statusRef = useRef<RecStatus>('idle');

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // Enumerate audio input devices cleanly
  const refreshDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const list = await navigator.mediaDevices.enumerateDevices();
      const mics = list.filter((d) => d.kind === 'audioinput');
      setDevices(mics);
    } catch {
      // Ignore permissionless enumeration restrictions
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
  }, [refreshDevices]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const stopMeterLoop = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const paintIdleScope = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = dark ? '#161B1A' : '#F8FAF9';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.1)' : 'rgba(21,34,30,0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  }, [dark]);

  useEffect(() => {
    if (status === 'idle' || status === 'review') {
      paintIdleScope();
    }
  }, [status, paintIdleScope]);

  const runMeterLoop = useCallback(() => {
    const analyser = analyserRef.current;
    const canvas = canvasRef.current;
    if (!analyser || !canvas) return;

    const timeData = new Float32Array(analyser.fftSize);
    const draw = () => {
      if (statusRef.current !== 'recording' && statusRef.current !== 'paused') return;

      if (statusRef.current === 'recording') {
        const now = performance.now();
        setElapsedSec(accumulatedSecRef.current + (now - startTimeRef.current) / 1000);
      }

      analyser.getFloatTimeDomainData(timeData);
      let sumSq = 0;
      let peak = 0;
      for (let i = 0; i < timeData.length; i += 1) {
        const v = Math.abs(timeData[i]);
        sumSq += v * v;
        if (v > peak) peak = v;
      }
      const rms = Math.sqrt(sumSq / timeData.length);
      const db = rms > 0.0001 ? Math.max(-60, Math.min(0, 20 * Math.log10(rms))) : -60;
      setDbLevel(statusRef.current === 'paused' ? -60 : db);
      if (peak > 0.96 && statusRef.current === 'recording') {
        setPeakClipped(true);
      }

      const ctx = canvas.getContext('2d');
      if (ctx) {
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = dark ? '#161B1A' : '#F8FAF9';
        ctx.fillRect(0, 0, w, h);

        // Center guide
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(21,34,30,0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();

        // Live oscilloscope waveform
        ctx.strokeStyle = statusRef.current === 'paused' ? '#94A3B8' : '#2B879E';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        const slice = w / timeData.length;
        for (let i = 0; i < timeData.length; i += 1) {
          const x = i * slice;
          const y = h / 2 + (statusRef.current === 'paused' ? 0 : timeData[i] * (h * 0.42));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
  }, [dark]);

  const addMarkerNow = useCallback(
    (label = 'Repère') => {
      if (statusRef.current !== 'recording' && statusRef.current !== 'paused') return;
      const nowTime =
        statusRef.current === 'recording'
          ? accumulatedSecRef.current + (performance.now() - startTimeRef.current) / 1000
          : accumulatedSecRef.current;
      const marker: OndeMarker = {
        id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        time: Math.max(0, Number(nowTime.toFixed(2))),
        label: `${label} ${markers.length + 1}`,
      };
      setMarkers((prev) => [...prev, marker]);
    },
    [markers.length],
  );

  // Keyboard shortcut 'M' to drop marker while recording
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (statusRef.current !== 'recording') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        addMarkerNow('Repère');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addMarkerNow]);

  const startRecording = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError(
        'Votre navigateur ne permet pas la capture microphone dans cet environnement. Vous pouvez importer un fichier audio ou générer un extrait de test.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: selectedDeviceId ? { exact: selectedDeviceId } : undefined,
          noiseSuppression,
          echoCancellation,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      void refreshDevices();

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      analyserRef.current = analyser;

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenMime =
        typeof MediaRecorder !== 'undefined'
          ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || chosenMime || 'audio/webm',
        });
        setRecordedBlob(blob);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(URL.createObjectURL(blob));
        setStatus('review');
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
          void audioCtxRef.current.close();
        }
        stopMeterLoop();
      };

      mediaRecorderRef.current = recorder;
      accumulatedSecRef.current = 0;
      startTimeRef.current = performance.now();
      setElapsedSec(0);
      setMarkers([]);
      setPeakClipped(false);
      setRecordedBlob(null);
      if (!title.trim()) {
        const now = new Date();
        setTitle(
          `Enregistrement ${now.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} · ${now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
        );
      }

      recorder.start(250);
      setStatus('recording');
      statusRef.current = 'recording';
      runMeterLoop();
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Accès au microphone refusé. Autorisez le micro dans la barre du navigateur puis réessayez.'
          : 'Impossible d’accéder au microphone sur cet appareil. Vous pouvez aussi importer un fichier audio.';
      setMicError(msg);
      onNotify(msg, 'error');
    }
  };

  const togglePause = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (status === 'recording' && rec.state === 'recording') {
      accumulatedSecRef.current += (performance.now() - startTimeRef.current) / 1000;
      rec.pause();
      setStatus('paused');
      statusRef.current = 'paused';
    } else if (status === 'paused' && rec.state === 'paused') {
      startTimeRef.current = performance.now();
      rec.resume();
      setStatus('recording');
      statusRef.current = 'recording';
    }
  };

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (status === 'recording') {
      accumulatedSecRef.current += (performance.now() - startTimeRef.current) / 1000;
      setElapsedSec(accumulatedSecRef.current);
    }
    if (rec.state !== 'inactive') {
      rec.stop();
    }
  };

  const discardRecording = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setRecordedBlob(null);
    setElapsedSec(0);
    setMarkers([]);
    setPeakClipped(false);
    setStatus('idle');
  };

  const handleSave = async (openInStudio: boolean) => {
    if (!recordedBlob) return;
    setSaving(true);
    try {
      await onSaveRecording({
        blob: recordedBlob,
        title: title.trim() || 'Mémo vocal sans titre',
        category,
        markers,
        notes,
        openInStudio,
      });
      discardRecording();
      setTitle('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  // Level meter percentage (mapped -60..0 dB -> 0..100%)
  const levelPct = Math.max(0, Math.min(100, ((dbLevel + 60) / 60) * 100));

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Main Studio Recorder Console */}
        <section className="lg:col-span-8 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 md:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[var(--sk-ink)]">
                Cabine d’enregistrement locale
              </h2>
              <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                Capture audio directe sur votre appareil · posez des marqueurs en direct (touche M)
              </p>
            </div>

            <div className="font-mono-tabular text-2xl font-semibold tracking-tight text-[var(--sk-ink)]">
              {formatTimecode(elapsedSec)}
            </div>
          </div>

          {micError && (
            <div className="p-3.5 rounded-xl border border-red-300/60 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p>{micError}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onImportAudio}
                    className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-[var(--sk-surface)] text-[var(--sk-ink)] font-medium cursor-pointer"
                  >
                    Importer un fichier audio
                  </button>
                  <button
                    type="button"
                    onClick={() => void onGenerateDemo()}
                    className="px-3 py-1.5 rounded-lg bg-[#2B879E] text-white font-medium cursor-pointer"
                  >
                    Tester avec l’extrait démo
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Oscilloscope + VU meter */}
          <div className="space-y-2.5">
            <div className="rounded-xl border border-[var(--sk-border)] overflow-hidden bg-[var(--sk-bg)]">
              <canvas
                ref={canvasRef}
                width={760}
                height={150}
                className="w-full h-[148px] block"
              />
            </div>

            {/* Level bar */}
            <div className="flex items-center gap-3 text-xs">
              <span className="text-[var(--sk-muted)] w-14 shrink-0">Niveau</span>
              <div className="flex-1 h-2.5 rounded-full bg-[var(--sk-bg)] border border-[var(--sk-border)] overflow-hidden">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${levelPct}%`,
                    background:
                      levelPct > 86
                        ? '#DC2626'
                        : levelPct > 65
                          ? '#D97706'
                          : '#2B879E',
                  }}
                />
              </div>
              <span className="font-mono-tabular w-14 text-right text-[var(--sk-muted)]">
                {dbLevel <= -59 ? '-∞ dB' : `${Math.round(dbLevel)} dB`}
              </span>
              {peakClipped && (
                <button
                  type="button"
                  onClick={() => setPeakClipped(false)}
                  title="Saturation détectée (cliquer pour réinitialiser)"
                  className="text-[11px] font-semibold text-red-600 dark:text-red-400 cursor-pointer"
                >
                  Pic 0 dB
                </button>
              )}
            </div>
          </div>

          {/* Primary Transport Controls */}
          {status === 'idle' && (
            <div className="space-y-4 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2B879E] hover:bg-[#237286] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  <span>Démarrer l’enregistrement</span>
                </button>
                <button
                  type="button"
                  onClick={onImportAudio}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-sm font-medium cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-[var(--sk-muted)]" />
                  <span>Importer un audio</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onGenerateDemo()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-sm font-medium text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                >
                  <AudioLines className="w-4 h-4" />
                  <span>Extrait démo</span>
                </button>
              </div>

              {/* Microphone & capture options */}
              <div className="pt-3 border-t border-[var(--sk-border)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[var(--sk-muted)] font-medium block">Microphone</span>
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                  >
                    <option value="">Microphone par défaut du système</option>
                    {devices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Microphone ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-col justify-end gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noiseSuppression}
                      onChange={(e) => setNoiseSuppression(e.target.checked)}
                      className="accent-[#2B879E]"
                    />
                    <span>Réduction du bruit ambiant à la prise</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={echoCancellation}
                      onChange={(e) => setEchoCancellation(e.target.checked)}
                      className="accent-[#2B879E]"
                    />
                    <span>Annulation d’écho</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {(status === 'recording' || status === 'paused') && (
            <div className="space-y-4 pt-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={togglePause}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:bg-[var(--sk-surface-muted)] text-sm font-medium cursor-pointer"
                >
                  {status === 'recording' ? (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>Reprendre</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2593F] hover:bg-[#A94932] text-white text-sm font-semibold cursor-pointer"
                >
                  <Square className="w-4 h-4" />
                  <span>Terminer</span>
                </button>
              </div>

              {/* Live Marker Drop Bar */}
              <div className="pt-3 border-t border-[var(--sk-border)] space-y-2">
                <div className="flex items-center justify-between text-xs text-[var(--sk-muted)]">
                  <span>Poser un marqueur horodaté en direct (touche M)</span>
                  <span className="font-mono-tabular">{markers.length} posé(s)</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_MARKER_LABELS.map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => addMarkerNow(lbl)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] hover:border-[#2B879E] hover:text-[#2B879E] text-xs font-medium cursor-pointer transition-colors"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>{lbl}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {status === 'review' && previewUrl && (
            <div className="space-y-4 pt-2 border-t border-[var(--sk-border)]">
              <audio controls src={previewUrl} className="w-full" />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <label className="sm:col-span-2 space-y-1">
                  <span className="text-[var(--sk-muted)] font-medium block">Titre de la piste</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--sk-muted)] font-medium block">Catégorie</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as OndeCategory)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  >
                    {(Object.keys(ONDE_CATEGORY_LABELS) as OndeCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {ONDE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2B879E] hover:bg-[#237286] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  <AudioLines className="w-4 h-4" />
                  <span>{saving ? 'Enregistrement…' : 'Enregistrer & ouvrir au montage'}</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave(false)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-sm font-medium cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>Enregistrer dans la médiathèque</span>
                </button>
                <button
                  type="button"
                  onClick={discardRecording}
                  className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Annuler la prise</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right: Teleprompter Notes + Live Markers */}
        <aside className="lg:col-span-4 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-[var(--sk-ink)]">Notes & prompteur</h3>
            <p className="text-xs text-[var(--sk-muted)]">
              Collez votre plan ou vos phrases clés à lire pendant la prise. Conservé avec la piste.
            </p>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={7}
              placeholder="Ex. Introduction, 3 idées à évoquer, conclusion…"
              className="w-full p-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)] text-sm leading-relaxed resize-y focus:outline-none focus:border-[#2B879E]"
            />
          </div>

          <div className="pt-3 border-t border-[var(--sk-border)] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--sk-ink)]">Marqueurs de la prise</span>
              <span className="font-mono-tabular text-[var(--sk-muted)]">{markers.length}</span>
            </div>
            {markers.length === 0 ? (
              <p className="text-xs text-[var(--sk-muted)]">
                Aucun marqueur posé. Appuyez sur M pendant l’enregistrement pour repérer un passage.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {markers.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)] text-xs"
                  >
                    <span className="font-mono-tabular text-[#2B879E] shrink-0">
                      {formatTimecode(m.time)}
                    </span>
                    <input
                      type="text"
                      value={m.label}
                      onChange={(e) =>
                        setMarkers((prev) =>
                          prev.map((item) =>
                            item.id === m.id ? { ...item, label: e.target.value } : item,
                          ),
                        )
                      }
                      className="flex-1 min-w-0 bg-transparent text-[var(--sk-ink)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setMarkers((prev) => prev.filter((item) => item.id !== m.id))}
                      aria-label="Supprimer le marqueur"
                      className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
