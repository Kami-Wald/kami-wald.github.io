import { useEffect, useRef, useState } from 'react';
import { Download, Mic, Square, Trash2, Volume2 } from 'lucide-react';
import {
  formatDurationClock,
  loadVoiceMemoBlob,
  saveVoiceMemoBlob,
} from './storage';
import type { NoteVoiceMemo } from './types';

interface VoiceMemoBlockProps {
  memos: NoteVoiceMemo[];
  onAddMemo: (memo: NoteVoiceMemo) => void;
  onRemoveMemo: (memoId: string) => void;
  /** Incrementing signal to start recording immediately (e.g. from quick action) */
  startTrigger?: number;
  onNotify?: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];

function pickSupportedAudioMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  return PREFERRED_MIME_TYPES.find((mime) => MediaRecorder.isTypeSupported(mime));
}

function VoiceMemoPlayerRow({
  memo,
  onDelete,
}: {
  memo: NoteVoiceMemo;
  onDelete: (id: string) => void;
}) {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    void loadVoiceMemoBlob(memo.blobId)
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setMissing(true);
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setAudioUrl(objectUrl);
        setMissing(false);
      })
      .catch(() => {
        if (active) setMissing(true);
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [memo.blobId]);

  const handleDownload = async () => {
    const blob = await loadVoiceMemoBlob(memo.blobId);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = memo.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const timeLabel = new Date(memo.createdAt).toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-2.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/70">
      <div className="flex items-center gap-2 min-w-0 sm:w-44 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-[var(--sk-surface-muted)] flex items-center justify-center text-[var(--sk-muted)] shrink-0">
          <Volume2 className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--sk-ink)] truncate">
            Mémo vocal · {formatDurationClock(memo.durationSec)}
          </p>
          <p className="text-[11px] text-[var(--sk-muted)] truncate">{timeLabel}</p>
        </div>
      </div>

      <div className="flex-1 min-w-0">
        {missing ? (
          <p className="text-xs text-[var(--sk-muted)] italic">
            Fichier audio introuvable dans le stockage local.
          </p>
        ) : audioUrl ? (
          <audio controls preload="metadata" src={audioUrl} className="w-full h-9" />
        ) : (
          <p className="text-xs text-[var(--sk-muted)]">Chargement de l’audio…</p>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={missing}
          title="Télécharger ce mémo audio"
          aria-label="Télécharger ce mémo audio"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(memo.id)}
          title="Supprimer ce mémo vocal"
          aria-label="Supprimer ce mémo vocal"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function VoiceMemoBlock({
  memos,
  onAddMemo,
  onRemoveMemo,
  startTrigger = 0,
  onNotify,
}: VoiceMemoBlockProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const lastTriggerRef = useRef(startTrigger);

  const stopTracksAndTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.ondataavailable = null;
          recorderRef.current.onstop = null;
          recorderRef.current.stop();
        } catch {
          // Ignore recorder stop errors on unmount
        }
      }
      stopTracksAndTimer();
    };
  }, []);

  const startRecording = async () => {
    setErrorText(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorText('Votre navigateur ne prend pas en charge l’enregistrement micro local.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      startedAtRef.current = Date.now();
      setElapsedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const duration = Math.max(1, (Date.now() - startedAtRef.current) / 1000);
        const resolvedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        chunksRef.current = [];
        recorderRef.current = null;
        stopTracksAndTimer();

        if (!mountedRef.current) return;
        setIsRecording(false);

        if (blob.size === 0) {
          setErrorText('Aucun son capté — vérifiez votre microphone.');
          return;
        }

        setIsSaving(true);
        void saveVoiceMemoBlob(blob, duration)
          .then((savedMemo) => {
            if (!mountedRef.current) return;
            onAddMemo(savedMemo);
            onNotify?.('Mémo vocal enregistré en local.', 'success');
          })
          .catch(() => {
            if (!mountedRef.current) return;
            setErrorText('Impossible d’enregistrer le mémo audio localement.');
          })
          .finally(() => {
            if (mountedRef.current) setIsSaving(false);
          });
      };

      recorder.onerror = () => {
        stopTracksAndTimer();
        if (mountedRef.current) {
          setIsRecording(false);
          setErrorText('Une erreur est survenue pendant l’enregistrement.');
        }
      };

      recorder.start(250);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        if (mountedRef.current) {
          setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
        }
      }, 300);
    } catch (err) {
      stopTracksAndTimer();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorText('Accès au microphone refusé. Autorisez le micro dans votre navigateur.');
      } else if (name === 'NotFoundError') {
        setErrorText('Aucun microphone détecté sur cet appareil.');
      } else {
        setErrorText('Impossible d’accéder au microphone pour le moment.');
      }
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      stopTracksAndTimer();
      setIsRecording(false);
    }
  };

  useEffect(() => {
    if (startTrigger > lastTriggerRef.current) {
      lastTriggerRef.current = startTrigger;
      if (!isRecording && !isSaving) {
        void startRecording();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startTrigger]);

  return (
    <section aria-label="Mémos vocaux locaux" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mic className="w-4 h-4 text-[var(--sk-muted)]" />
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
            Mémos vocaux ({memos.length})
          </span>
        </div>

        {isRecording ? (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <span className="font-mono-tabular">{formatDurationClock(elapsedSec)}</span>
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Arrêter</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startRecording()}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5 text-[#4A6B7C]" />
            <span>{isSaving ? 'Enregistrement…' : 'Enregistrer un mémo vocal'}</span>
          </button>
        )}
      </div>

      {errorText && (
        <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
          {errorText}
        </p>
      )}

      {memos.length > 0 && (
        <div className="space-y-2">
          {memos.map((memo) => (
            <VoiceMemoPlayerRow key={memo.id} memo={memo} onDelete={onRemoveMemo} />
          ))}
        </div>
      )}
    </section>
  );
}
