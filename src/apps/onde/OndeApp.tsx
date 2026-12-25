import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  Download,
  Film,
  Inbox,
  Layers,
  Mic,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { consumeInboxItem, sendToAppInbox } from '../../core/bus';
import { getAppById } from '../../core/registry';
import {
  deleteRecord,
  formatBytes,
  getBlob,
  getRecordsByApp,
  putBlob,
  putRecord,
} from '../../core/storage';
import {
  assembleBuffersWithCrossfade,
  decodeAudioBlob,
  encodeWavBlob,
  formatDurationShort,
  formatTimecode,
  generateDemoAudioBlob,
  renderProcessedBuffer,
} from './audioEngine';
import { RecorderView } from './RecorderView';
import { StudioEditorView, type OndeStudioTab } from './StudioEditorView';
import {
  createDefaultEditState,
  ONDE_CATEGORY_LABELS,
  type OndeCategory,
  type OndeClip,
  type OndeMarker,
} from './types';

const appManifest = getAppById('onde');

export default function OndeApp() {
  const {
    resolvedDark,
    activeSectionId,
    setActiveSectionId,
    getInboxForApp,
    recordRecent,
    notify,
    openApp,
  } = useSuite();

  const [clips, setClips] = useState<OndeClip[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [decodedBuffer, setDecodedBuffer] = useState<AudioBuffer | null>(null);
  const [decoding, setDecoding] = useState(false);

  // Library filter & inline quick preview
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<OndeCategory | 'all'>('all');
  const [quickPlayId, setQuickPlayId] = useState<string | null>(null);

  // Multi-track Assembler modal state
  const [showAssembleModal, setShowAssembleModal] = useState(false);
  const [assembleIds, setAssembleIds] = useState<string[]>([]);
  const [assembleCrossfadeSec, setAssembleCrossfadeSec] = useState(0.5);
  const [assembleTitle, setAssembleTitle] = useState('Montage assemblé');
  const [assembling, setAssembling] = useState(false);

  const quickAudioRef = useRef<HTMLAudioElement | null>(null);
  const quickUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const section = activeSectionId || 'library';
  const inboxItems = getInboxForApp('onde');
  const isStudioSection = section === 'edit' || section === 'console' || section === 'audiogram';

  const activeClip = useMemo(
    () => clips.find((c) => c.id === activeClipId) ?? clips[0] ?? null,
    [clips, activeClipId],
  );

  // Load persisted clips from IndexedDB
  const loadClips = useCallback(async () => {
    setLoading(true);
    try {
      const records = await getRecordsByApp('onde');
      const loaded = records
        .filter((r) => r.collection === 'clips')
        .map((r) => r.data as OndeClip)
        .sort((a, b) => b.updatedAt - a.updatedAt);
      setClips(loaded);
      if (loaded.length > 0) {
        setActiveClipId((prev) => prev ?? loaded[0].id);
      }
    } catch {
      notify('Impossible de charger votre médiathèque audio locale.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadClips();
  }, [loadClips]);

  // Decode AudioBuffer whenever activeClip changes and we're in any studio tab
  useEffect(() => {
    if (!activeClip || !isStudioSection) return;
    let cancelled = false;
    setDecoding(true);
    void (async () => {
      try {
        const entry = await getBlob('onde', activeClip.blobId);
        if (!entry || cancelled) return;
        const buf = await decodeAudioBlob(entry.blob);
        if (!cancelled) setDecodedBuffer(buf);
      } catch {
        if (!cancelled) {
          setDecodedBuffer(null);
          notify('Format audio non décodable sur ce navigateur.', 'error');
        }
      } finally {
        if (!cancelled) setDecoding(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeClip?.id, activeClip?.blobId, isStudioSection, notify]);

  // Cleanup quick preview
  useEffect(() => {
    return () => {
      quickAudioRef.current?.pause();
      if (quickUrlRef.current) URL.revokeObjectURL(quickUrlRef.current);
    };
  }, []);

  const stopQuickPlay = () => {
    if (quickAudioRef.current) {
      quickAudioRef.current.pause();
      quickAudioRef.current = null;
    }
    if (quickUrlRef.current) {
      URL.revokeObjectURL(quickUrlRef.current);
      quickUrlRef.current = null;
    }
    setQuickPlayId(null);
  };

  const toggleQuickPlay = async (clip: OndeClip) => {
    if (quickPlayId === clip.id) {
      stopQuickPlay();
      return;
    }
    stopQuickPlay();
    const entry = await getBlob('onde', clip.blobId);
    if (!entry) {
      notify('Fichier audio introuvable dans le stockage local.', 'error');
      return;
    }
    const url = URL.createObjectURL(entry.blob);
    quickUrlRef.current = url;
    const audio = new Audio(url);
    quickAudioRef.current = audio;
    audio.onended = () => stopQuickPlay();
    setQuickPlayId(clip.id);
    try {
      await audio.play();
    } catch {
      stopQuickPlay();
    }
  };

  const persistClipRecord = useCallback(async (clip: OndeClip) => {
    await putRecord('onde', 'clips', clip.id, clip, 1);
  }, []);

  const createClipFromBlob = useCallback(
    async (opts: {
      blob: Blob;
      title: string;
      category?: OndeCategory;
      markers?: OndeMarker[];
      notes?: string;
      openInStudio?: boolean;
    }) => {
      const buf = await decodeAudioBlob(opts.blob);
      const id = `onde-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const blobId = `audio-${id}`;
      await putBlob('onde', blobId, opts.blob, `${opts.title}.wav`);

      const now = Date.now();
      const newClip: OndeClip = {
        id,
        title: opts.title,
        category: opts.category ?? 'memo',
        blobId,
        mimeType: opts.blob.type || 'audio/wav',
        size: opts.blob.size,
        durationSec: buf.duration,
        sampleRate: buf.sampleRate,
        channels: buf.numberOfChannels,
        notes: opts.notes ?? '',
        edit: createDefaultEditState(buf.duration, opts.markers ?? []),
        createdAt: now,
        updatedAt: now,
      };

      await persistClipRecord(newClip);
      setClips((prev) => [newClip, ...prev]);
      setActiveClipId(newClip.id);
      setDecodedBuffer(buf);

      await recordRecent({
        id: `onde:${newClip.id}`,
        appId: 'onde',
        title: newClip.title,
        subtitle: `Onde · ${formatDurationShort(newClip.durationSec)}`,
      });

      if (opts.openInStudio) {
        setActiveSectionId('edit');
      }
      return newClip;
    },
    [persistClipRecord, recordRecent, setActiveSectionId],
  );

  const handleImportFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    let importedCount = 0;
    for (const file of Array.from(fileList)) {
      try {
        const cleanTitle = file.name.replace(/\.[^.]+$/, '') || 'Piste importée';
        await createClipFromBlob({
          blob: file,
          title: cleanTitle,
          category: 'autre',
          openInStudio: importedCount === 0,
        });
        importedCount += 1;
      } catch {
        notify(`Impossible de décoder « ${file.name} ».`, 'error');
      }
    }
    if (importedCount > 0) {
      notify(
        `${importedCount} piste${importedCount > 1 ? 's' : ''} importée${importedCount > 1 ? 's' : ''} dans Onde.`,
        'success',
      );
    }
  };

  const handleGenerateDemo = async () => {
    try {
      const demoBlob = generateDemoAudioBlob();
      await createClipFromBlob({
        blob: demoBlob,
        title: 'Extrait studio démo (avec pause centrale)',
        category: 'musique',
        markers: [
          { id: 'demo-m1', time: 0.3, label: 'Phrase 1' },
          { id: 'demo-m2', time: 4.1, label: 'Silence à raccourcir' },
          { id: 'demo-m3', time: 5.6, label: 'Phrase 2' },
        ],
        notes:
          'Extrait généré localement (100 BPM · Do majeur) pour tester les coupes, la suppression des silences, la Console FX et la vidéo 1440p.',
        openInStudio: true,
      });
      notify('Extrait démo généré et ouvert au montage.', 'success');
    } catch {
      notify('Impossible de générer l’extrait démo.', 'error');
    }
  };

  const handleUpdateClip = useCallback(
    (clipId: string, patch: Partial<OndeClip>) => {
      setClips((prev) =>
        prev.map((c) => {
          if (c.id !== clipId) return c;
          const updated: OndeClip = { ...c, ...patch, updatedAt: Date.now() };
          if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = window.setTimeout(() => {
            void persistClipRecord(updated);
          }, 220);
          return updated;
        }),
      );
    },
    [persistClipRecord],
  );

  const handleDeleteClip = async (clip: OndeClip) => {
    if (quickPlayId === clip.id) stopQuickPlay();
    await deleteRecord('onde', 'clips', clip.id);
    setClips((prev) => {
      const next = prev.filter((c) => c.id !== clip.id);
      if (activeClipId === clip.id) {
        setActiveClipId(next[0]?.id ?? null);
        setDecodedBuffer(null);
      }
      return next;
    });
    notify(`« ${clip.title} » supprimé de la médiathèque.`, 'info');
  };

  const handleDownloadSource = async (clip: OndeClip) => {
    const entry = await getBlob('onde', clip.blobId);
    if (!entry) return;
    const url = URL.createObjectURL(entry.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${clip.title.replace(/[^a-z0-9à-ÿ_-]+/gi, '-')}.wav`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendChaptersToPlume = (clip: OndeClip) => {
    const lines = [
      `# ${clip.title}`,
      '',
      `Durée source : ${formatTimecode(clip.durationSec)}`,
      '',
      '## Chapitres & marqueurs',
      ...clip.edit.markers.map((m) => `- **${formatTimecode(m.time)}** — ${m.label}`),
      ...(clip.notes.trim() ? ['', '## Notes', clip.notes.trim()] : []),
    ];
    const mdBlob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const file = new File([mdBlob], `${clip.title}-chapitres.md`, { type: 'text/markdown' });
    sendToAppInbox({
      sourceAppId: 'onde',
      targetAppId: 'plume',
      file,
      name: file.name,
      note: 'Marqueurs et notes exportés depuis Onde',
    });
    notify('Chapitres envoyés dans la boîte de réception de Plume.', 'success');
    openApp('plume');
  };

  const handleConsumeInbox = async (itemId: string) => {
    const item = consumeInboxItem('onde', itemId);
    if (!item) return;
    try {
      const cleanTitle = item.name.replace(/\.[^.]+$/, '') || 'Audio reçu';
      await createClipFromBlob({
        blob: item.blob,
        title: cleanTitle,
        category: 'autre',
        openInStudio: true,
      });
      notify(`« ${cleanTitle} » importé depuis la boîte de réception.`, 'success');
    } catch {
      notify('Ce fichier reçu n’est pas un format audio pris en charge.', 'error');
    }
  };

  // Multi-track Assembler handler
  const openAssembler = () => {
    setAssembleIds(clips.slice(0, 2).map((c) => c.id));
    setAssembleTitle('Montage assemblé');
    setAssembleCrossfadeSec(0.5);
    setShowAssembleModal(true);
  };

  const toggleAssembleClip = (id: string) => {
    setAssembleIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const moveAssembleClip = (idx: number, dir: -1 | 1) => {
    setAssembleIds((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleConfirmAssemble = async () => {
    if (assembleIds.length < 2) return;
    setAssembling(true);
    try {
      const buffers: AudioBuffer[] = [];
      for (const id of assembleIds) {
        const clip = clips.find((c) => c.id === id);
        if (!clip) continue;
        const entry = await getBlob('onde', clip.blobId);
        if (!entry) continue;
        const decoded = await decodeAudioBlob(entry.blob);
        // Apply each clip's own edits/FX before joining!
        const processed = await renderProcessedBuffer(decoded, clip.edit);
        buffers.push(processed);
      }
      if (buffers.length < 2) {
        notify('Impossible de charger au moins deux pistes à assembler.', 'error');
        return;
      }
      const joined = assembleBuffersWithCrossfade(buffers, assembleCrossfadeSec);
      const wavBlob = encodeWavBlob(joined, false);
      await createClipFromBlob({
        blob: wavBlob,
        title: assembleTitle.trim() || 'Montage assemblé',
        category: 'podcast',
        notes: `Assemblage de ${buffers.length} pistes (fondu enchaîné ${assembleCrossfadeSec.toFixed(1)} s).`,
        openInStudio: true,
      });
      setShowAssembleModal(false);
      notify(`${buffers.length} pistes assemblées avec fondu enchaîné.`, 'success');
    } catch {
      notify('Erreur lors de l’assemblage des pistes.', 'error');
    } finally {
      setAssembling(false);
    }
  };

  const filteredClips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clips.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q) ||
        ONDE_CATEGORY_LABELS[c.category].toLowerCase().includes(q)
      );
    });
  }, [clips, search, categoryFilter]);

  const totalDurationSec = useMemo(
    () => clips.reduce((acc, c) => acc + c.durationSec, 0),
    [clips],
  );

  const openClipInStudio = (clip: OndeClip, targetSection: OndeStudioTab = 'edit') => {
    stopQuickPlay();
    setActiveClipId(clip.id);
    setActiveSectionId(targetSection);
    void recordRecent({
      id: `onde:${clip.id}`,
      appId: 'onde',
      title: clip.title,
      subtitle: `Onde · ${formatDurationShort(clip.durationSec)}`,
    });
  };

  return (
    <AppShell
      app={appManifest}
      onNewAction={() => setActiveSectionId('record')}
      newLabel="Enregistrer"
      onImportAction={() => fileInputRef.current?.click()}
      importLabel="Importer audio"
      headerActions={
        <div className="flex items-center gap-2">
          {clips.length >= 2 && (
            <button
              type="button"
              onClick={openAssembler}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-[#2B879E]" />
              <span className="hidden md:inline">Assembler</span>
            </button>
          )}
          {section !== 'record' && (
            <button
              type="button"
              onClick={() => setActiveSectionId('record')}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-[#2B879E] hover:bg-[#237286] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Enregistrer</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
            <span className="hidden sm:inline">Importer</span>
          </button>
        </div>
      }
      statusLine={
        <>
          <span>
            {clips.length} piste{clips.length > 1 ? 's' : ''} locale{clips.length > 1 ? 's' : ''} ·{' '}
            {formatDurationShort(totalDurationSec)} au total
          </span>
          <span>Console FX 16 styles · Export WAV & Vidéo 1440p hors ligne</span>
        </>
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.wav,.mp3,.ogg,.m4a,.webm"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Section: Inbox */}
      {section === '__inbox' && (
        <div className="max-w-3xl mx-auto space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--sk-ink)]">
              Boîte de réception audio
            </h2>
            <p className="text-xs text-[var(--sk-muted)] mt-0.5">
              Fichiers déposés depuis le lanceur Skouar ou envoyés par une autre application.
            </p>
          </div>
          {inboxItems.length === 0 ? (
            <div className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-10 text-center text-xs text-[var(--sk-muted)]">
              Aucun fichier audio en attente.
            </div>
          ) : (
            <div className="space-y-2">
              {inboxItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Inbox className="w-4 h-4 text-[#2B879E] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{item.name}</p>
                      <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                        {formatBytes(item.size)} · reçu depuis {item.sourceAppId}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleConsumeInbox(item.id)}
                    className="px-3.5 py-2 rounded-lg bg-[#2B879E] text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Ouvrir dans Onde
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Section: Recorder */}
      {section === 'record' && (
        <RecorderView
          dark={resolvedDark}
          onImportAudio={() => fileInputRef.current?.click()}
          onGenerateDemo={handleGenerateDemo}
          onNotify={notify}
          onSaveRecording={async ({ blob, title, category, markers, notes, openInStudio }) => {
            await createClipFromBlob({
              blob,
              title,
              category,
              markers,
              notes,
              openInStudio,
            });
            notify(`« ${title} » enregistré dans votre médiathèque.`, 'success');
          }}
        />
      )}

      {/* Sections: Montage / Console FX / Vidéo 1440p */}
      {isStudioSection && (
        <>
          {!activeClip ? (
            <div className="max-w-xl mx-auto rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-10 text-center space-y-4">
              <AudioLines className="w-9 h-9 text-[#2B879E] mx-auto" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[var(--sk-ink)]">
                  Aucune piste sélectionnée
                </h2>
                <p className="text-xs text-[var(--sk-muted)]">
                  Enregistrez au micro, importez un fichier audio ou lancez l’extrait démo pour
                  utiliser le montage, la Console FX et l’export vidéo 1440p.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveSectionId('record')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2B879E] text-white text-xs font-semibold cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Enregistrer au micro</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importer un fichier</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleGenerateDemo()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#2B879E]" />
                  <span>Essayer l’extrait démo</span>
                </button>
              </div>
            </div>
          ) : decoding || !decodedBuffer ? (
            <div className="py-20 text-center text-xs text-[var(--sk-muted)]">
              Décodage de la forme d’onde de « {activeClip.title} »…
            </div>
          ) : (
            <StudioEditorView
              clip={activeClip}
              allClips={clips}
              sourceBuffer={decodedBuffer}
              dark={resolvedDark}
              activeTab={section as OndeStudioTab}
              onChangeTab={(tab) => setActiveSectionId(tab)}
              onUpdateClip={handleUpdateClip}
              onBounceToNewClip={async (wavBlob, suggestedTitle, sourceClip) => {
                await createClipFromBlob({
                  blob: wavBlob,
                  title: suggestedTitle,
                  category: sourceClip.category,
                  notes: sourceClip.notes,
                  openInStudio: true,
                });
                notify(`Nouvelle piste montée « ${suggestedTitle} » créée.`, 'success');
              }}
              onSendChaptersToPlume={handleSendChaptersToPlume}
              onNotify={notify}
            />
          )}
        </>
      )}

      {/* Section: Library (Médiathèque) */}
      {section === 'library' && (
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[var(--sk-ink)]">
                Médiathèque audio
              </h2>
              <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                {clips.length} enregistrement{clips.length > 1 ? 's' : ''} stocké
                {clips.length > 1 ? 's' : ''} localement · aucune donnée envoyée en ligne
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher une piste…"
                  className="h-9 pl-8 pr-3 w-52 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs focus:outline-none focus:border-[#2B879E]"
                />
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs">
                {(['all', 'memo', 'podcast', 'musique', 'ambiance'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                      categoryFilter === cat
                        ? 'bg-[#2B879E] text-white'
                        : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                    }`}
                  >
                    {cat === 'all' ? 'Tout' : ONDE_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loading ? (
            <div className="py-16 text-center text-xs text-[var(--sk-muted)]">
              Chargement des pistes locales…
            </div>
          ) : clips.length === 0 ? (
            <div className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-10 text-center space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-[#2B879E]/12 text-[#2B879E] flex items-center justify-center mx-auto">
                <AudioLines className="w-6 h-6" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="text-base font-semibold text-[var(--sk-ink)]">
                  Votre studio audio local est prêt
                </h3>
                <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                  Enregistrez au micro, importez un fichier audio ou lancez l’extrait démo pour
                  tester la Console FX, les 16 styles sonores et l’export vidéo 1440p.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveSectionId('record')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2B879E] hover:bg-[#237286] text-white text-xs font-semibold cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  <span>Enregistrer au micro</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Importer un audio</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleGenerateDemo()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#2B879E]" />
                  <span>Générer un extrait démo</span>
                </button>
              </div>
            </div>
          ) : filteredClips.length === 0 ? (
            <div className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-10 text-center text-xs text-[var(--sk-muted)]">
              Aucune piste ne correspond à votre filtre.
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] divide-y divide-[var(--sk-border)] overflow-hidden">
              {filteredClips.map((clip) => {
                const isQuickPlaying = quickPlayId === clip.id;
                const isSelected = activeClip?.id === clip.id;
                return (
                  <div
                    key={clip.id}
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors ${
                      isSelected ? 'bg-[#2B879E]/[0.04]' : 'hover:bg-[var(--sk-surface-muted)]/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => void toggleQuickPlay(clip)}
                        aria-label={isQuickPlaying ? 'Mettre en pause' : `Écouter ${clip.title}`}
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          isQuickPlaying
                            ? 'bg-[#2B879E] text-white'
                            : 'border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:border-[#2B879E]'
                        }`}
                      >
                        {isQuickPlaying ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4 ml-0.5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => openClipInStudio(clip, 'edit')}
                          className="block text-sm font-semibold text-[var(--sk-ink)] hover:text-[#2B879E] truncate text-left cursor-pointer"
                        >
                          {clip.title}
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--sk-muted)] mt-0.5">
                          <span>{ONDE_CATEGORY_LABELS[clip.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {formatTimecode(clip.durationSec)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{formatBytes(clip.size)}</span>
                          {clip.edit.markers.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {clip.edit.markers.length} marqueur
                                {clip.edit.markers.length > 1 ? 's' : ''}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>
                            {new Date(clip.updatedAt).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openClipInStudio(clip, 'edit')}
                        className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#2B879E] hover:bg-[#237286] text-white text-xs font-semibold cursor-pointer"
                      >
                        <AudioLines className="w-3.5 h-3.5" />
                        <span>Monter</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openClipInStudio(clip, 'console')}
                        title="Console FX & 16 styles sonores"
                        className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
                        <span className="hidden sm:inline">Console FX</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openClipInStudio(clip, 'audiogram')}
                        title="Exporter en vidéo 1440p avec onde animée"
                        className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
                      >
                        <Film className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
                        <span className="hidden md:inline">Vidéo 1440p</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadSource(clip)}
                        title="Télécharger l’audio brut"
                        aria-label="Télécharger l’audio brut"
                        className="w-8 h-8 rounded-lg border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteClip(clip)}
                        title="Supprimer cette piste"
                        aria-label="Supprimer cette piste"
                        className="w-8 h-8 rounded-lg border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Multi-Track Crossfade Assembler Modal */}
      {showAssembleModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Assembler plusieurs pistes audio"
          onClick={() => !assembling && setShowAssembleModal(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-2xl p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-[var(--sk-ink)]">
                  Assembler des pistes bout à bout
                </h3>
                <p className="text-xs text-[var(--sk-muted)]">
                  Choisissez l’ordre et le fondu enchaîné pour fusionner plusieurs enregistrements.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !assembling && setShowAssembleModal(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="font-medium text-[var(--sk-muted)]">Nom de la piste assemblée</span>
              <input
                type="text"
                value={assembleTitle}
                onChange={(e) => setAssembleTitle(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-sm"
              />
            </label>

            <div className="space-y-2">
              <span className="font-medium text-[var(--sk-muted)] block">
                1. Sélectionner les pistes ({assembleIds.length} choisie
                {assembleIds.length > 1 ? 's' : ''})
              </span>
              <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                {clips.map((c) => {
                  const checked = assembleIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border cursor-pointer ${
                        checked
                          ? 'border-[#2B879E] bg-[#2B879E]/8'
                          : 'border-[var(--sk-border)] bg-[var(--sk-bg)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAssembleClip(c.id)}
                          className="accent-[#2B879E]"
                        />
                        <span className="truncate font-medium">{c.title}</span>
                      </span>
                      <span className="font-mono-tabular text-[var(--sk-muted)] shrink-0">
                        {formatTimecode(c.durationSec)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {assembleIds.length >= 2 && (
              <div className="space-y-1.5 pt-2 border-t border-[var(--sk-border)]">
                <span className="font-medium text-[var(--sk-muted)] block">
                  2. Ordre d’enchaînement
                </span>
                <div className="space-y-1">
                  {assembleIds.map((id, idx) => {
                    const c = clips.find((item) => item.id === id);
                    if (!c) return null;
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]"
                      >
                        <span className="truncate">
                          <strong className="font-mono-tabular text-[#2B879E] mr-2">
                            {idx + 1}.
                          </strong>
                          {c.title}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveAssembleClip(idx, -1)}
                            className="w-6 h-6 rounded border border-[var(--sk-border)] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === assembleIds.length - 1}
                            onClick={() => moveAssembleClip(idx, 1)}
                            className="w-6 h-6 rounded border border-[var(--sk-border)] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <label className="block space-y-1.5 pt-2 border-t border-[var(--sk-border)]">
              <span className="flex justify-between font-medium">
                <span>Fondu enchaîné (crossfade) entre chaque piste</span>
                <span className="font-mono-tabular text-[var(--sk-muted)]">
                  {assembleCrossfadeSec.toFixed(1)} s
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={assembleCrossfadeSec}
                onChange={(e) => setAssembleCrossfadeSec(Number(e.target.value))}
                className="w-full accent-[#2B879E] cursor-pointer"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={assembling}
                onClick={() => setShowAssembleModal(false)}
                className="px-4 py-2 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] font-medium cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={assembling || assembleIds.length < 2}
                onClick={() => void handleConfirmAssemble()}
                className="px-4 py-2 rounded-lg bg-[#2B879E] hover:bg-[#237286] text-white font-semibold disabled:opacity-45 cursor-pointer"
              >
                {assembling ? 'Assemblage…' : `Assembler (${assembleIds.length} pistes)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
