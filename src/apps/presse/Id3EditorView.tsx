import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  CopyCheck,
  Download,
  Eraser,
  ImagePlus,
  Music,
  Trash2,
  Upload,
} from 'lucide-react';
import { packFilesToZip, triggerBlobDownload } from './engines';
import {
  EMPTY_ID3_TAGS,
  readMp3Id3Tags,
  writeMp3Id3Tags,
  type Mp3Id3Tags,
} from './id3Tags';
import { formatBytes } from './types';

interface LoadedMp3Track {
  id: string;
  file: File;
  tags: Mp3Id3Tags;
  dirty: boolean;
}

interface Id3EditorViewProps {
  initialFiles?: File[];
  onConsumeInitialFiles?: () => void;
  notify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function Id3EditorView({
  initialFiles,
  onConsumeInitialFiles,
  notify,
}: Id3EditorViewProps) {
  const [tracks, setTracks] = useState<LoadedMp3Track[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const mp3InputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;

  useEffect(() => {
    return () => {
      tracksRef.current.forEach((t) => {
        if (t.tags.coverPreviewUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(t.tags.coverPreviewUrl);
        }
      });
    };
  }, []);

  const loadMp3Files = async (files: File[]) => {
    const mp3s = files.filter(
      (f) => f.name.toLowerCase().endsWith('.mp3') || f.type === 'audio/mpeg',
    );
    if (mp3s.length === 0) {
      notify('Sélectionnez des fichiers .mp3 pour éditer leurs tags ID3.', 'info');
      return;
    }

    const loaded: LoadedMp3Track[] = [];
    for (const f of mp3s) {
      const tags = await readMp3Id3Tags(f);
      loaded.push({
        id: `mp3-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file: f,
        tags,
        dirty: false,
      });
    }

    setTracks((prev) => {
      const next = [...prev, ...loaded];
      if (!selectedId && loaded[0]) setSelectedId(loaded[0].id);
      return next;
    });
    notify(`${loaded.length} fichier${loaded.length > 1 ? 's' : ''} MP3 chargé${loaded.length > 1 ? 's' : ''}.`, 'success');
  };

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) {
      void loadMp3Files(initialFiles);
      onConsumeInitialFiles?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFiles]);

  const activeTrack = tracks.find((t) => t.id === selectedId) ?? tracks[0] ?? null;

  const patchActiveTags = (partial: Partial<Mp3Id3Tags>) => {
    if (!activeTrack) return;
    setTracks((prev) =>
      prev.map((t) =>
        t.id === activeTrack.id ? { ...t, dirty: true, tags: { ...t.tags, ...partial } } : t,
      ),
    );
  };

  const handlePickCover = async (file: File) => {
    if (!activeTrack) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    if (activeTrack.tags.coverPreviewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(activeTrack.tags.coverPreviewUrl);
    }
    const previewUrl = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
    patchActiveTags({ coverBytes: bytes, coverMime: mime, coverPreviewUrl: previewUrl });
  };

  const handleRemoveCover = () => {
    if (!activeTrack) return;
    if (activeTrack.tags.coverPreviewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(activeTrack.tags.coverPreviewUrl);
    }
    patchActiveTags({
      coverBytes: undefined,
      coverMime: undefined,
      coverPreviewUrl: undefined,
    });
  };

  const handleApplySharedToAll = () => {
    if (!activeTrack || tracks.length < 2) return;
    const { artist, album, year, genre, coverBytes, coverMime } = activeTrack.tags;
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id === activeTrack.id) return t;
        let nextCoverUrl = t.tags.coverPreviewUrl;
        if (coverBytes) {
          if (nextCoverUrl?.startsWith('blob:')) URL.revokeObjectURL(nextCoverUrl);
          nextCoverUrl = URL.createObjectURL(
            new Blob([coverBytes as BlobPart], { type: coverMime ?? 'image/jpeg' }),
          );
        }
        return {
          ...t,
          dirty: true,
          tags: {
            ...t.tags,
            artist: artist || t.tags.artist,
            album: album || t.tags.album,
            year: year || t.tags.year,
            genre: genre || t.tags.genre,
            coverBytes: coverBytes ?? t.tags.coverBytes,
            coverMime: coverMime ?? t.tags.coverMime,
            coverPreviewUrl: nextCoverUrl,
          },
        };
      }),
    );
    notify('Artiste, album, année, genre et pochette appliqués à tout le lot.', 'success');
  };

  const handleStripTrackTags = async (track: LoadedMp3Track) => {
    const cleanedBlob = await writeMp3Id3Tags(track.file, null);
    triggerBlobDownload(cleanedBlob, track.file.name);
    if (track.tags.coverPreviewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(track.tags.coverPreviewUrl);
    }
    setTracks((prev) =>
      prev.map((t) => (t.id === track.id ? { ...t, dirty: false, tags: { ...EMPTY_ID3_TAGS } } : t)),
    );
    notify(`Tous les tags ID3 ont été effacés de « ${track.file.name} ».`, 'success');
  };

  const handleSaveOne = async (track: LoadedMp3Track) => {
    setExporting(true);
    try {
      const updatedBlob = await writeMp3Id3Tags(track.file, track.tags);
      triggerBlobDownload(updatedBlob, track.file.name);
      setTracks((prev) => prev.map((t) => (t.id === track.id ? { ...t, dirty: false } : t)));
      notify(`« ${track.file.name} » enregistré sans perte audio.`, 'success');
    } catch {
      notify('Impossible d’écrire les tags ID3 sur ce fichier.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportAllZip = async () => {
    if (tracks.length === 0) return;
    setExporting(true);
    try {
      const entries: Array<{ filename: string; blob: Blob }> = [];
      for (const track of tracks) {
        const blob = await writeMp3Id3Tags(track.file, track.tags);
        entries.push({ filename: track.file.name, blob });
      }
      const zipBlob = await packFilesToZip(entries, 1); // MP3 already compressed -> fast store/level 1
      triggerBlobDownload(zipBlob, `mp3-tags-${new Date().toISOString().slice(0, 10)}.zip`);
      notify(`${tracks.length} MP3 exportés dans une archive ZIP.`, 'success');
    } catch {
      notify('Erreur lors de l’export ZIP.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[var(--sk-ink)]">
            Éditeur & nettoyeur de tags MP3 (ID3)
          </h2>
          <p className="text-xs text-[var(--sk-muted)] mt-0.5">
            Modifiez titre, artiste, album et pochette ou effacez tous les tags d’un lot de MP3 sans ré-encoder l’audio.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={mp3InputRef}
            type="file"
            multiple
            accept=".mp3,audio/mpeg"
            className="hidden"
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              if (picked.length > 0) void loadMp3Files(picked);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => mp3InputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Ajouter des MP3
          </button>

          {tracks.length >= 2 && (
            <button
              type="button"
              onClick={() => void handleExportAllZip()}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Archive className="w-3.5 h-3.5" />
              Tout exporter en ZIP ({tracks.length})
            </button>
          )}
        </div>
      </div>

      {tracks.length === 0 ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const dropped = Array.from(e.dataTransfer.files ?? []);
            if (dropped.length > 0) void loadMp3Files(dropped);
          }}
          className="rounded-xl border-2 border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-6 py-12 text-center"
        >
          <Music className="w-7 h-7 mx-auto text-[#2B7A57] mb-3" strokeWidth={1.75} />
          <p className="text-sm font-medium text-[var(--sk-ink)]">
            Déposez un ou plusieurs fichiers .mp3 pour inspecter, éditer ou effacer leurs tags ID3
          </p>
          <p className="text-xs text-[var(--sk-muted)] mt-1">
            Écriture directe en ID3v2.3 compatible Windows, macOS, Android, iOS et autoradios — zéro perte de qualité.
          </p>
          <button
            type="button"
            onClick={() => mp3InputRef.current?.click()}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Choisir des MP3
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Track list */}
          <div className="lg:col-span-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--sk-border)] flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--sk-ink)]">
                Pistes ({tracks.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setTracks([]);
                  setSelectedId(null);
                }}
                className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
              >
                Vider
              </button>
            </div>
            <div className="divide-y divide-[var(--sk-border)] max-h-[55vh] overflow-y-auto">
              {tracks.map((track) => {
                const isSelected = activeTrack?.id === track.id;
                return (
                  <div
                    key={track.id}
                    onClick={() => setSelectedId(track.id)}
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#2B7A57]/10 text-[var(--sk-ink)]'
                        : 'hover:bg-[var(--sk-surface-muted)]/40 text-[var(--sk-ink)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded border border-[var(--sk-border)] bg-[var(--sk-bg)] flex items-center justify-center overflow-hidden shrink-0">
                        {track.tags.coverPreviewUrl ? (
                          <img
                            src={track.tags.coverPreviewUrl}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Music className="w-4 h-4 text-[var(--sk-muted)]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">
                          {track.tags.title || track.file.name}
                        </p>
                        <p className="text-[11px] text-[var(--sk-muted)] truncate font-mono-tabular">
                          {track.tags.artist || 'Sans artiste'} · {formatBytes(track.file.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTracks((prev) => prev.filter((t) => t.id !== track.id));
                      }}
                      aria-label={`Retirer ${track.file.name}`}
                      className="p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Tag Editor */}
          {activeTrack && (
            <div className="lg:col-span-8 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--sk-border)]">
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] flex items-center justify-center overflow-hidden shrink-0">
                    {activeTrack.tags.coverPreviewUrl ? (
                      <img
                        src={activeTrack.tags.coverPreviewUrl}
                        alt="Pochette"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Music className="w-7 h-7 text-[var(--sk-muted)]" />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold text-[var(--sk-ink)] break-all">
                      {activeTrack.file.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={coverInputRef}
                        type="file"
                        accept="image/jpeg,image/png"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handlePickCover(f);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => coverInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-[#2B7A57]" />
                        {activeTrack.tags.coverBytes ? 'Changer la pochette' : 'Ajouter une pochette'}
                      </button>
                      {activeTrack.tags.coverBytes && (
                        <button
                          type="button"
                          onClick={handleRemoveCover}
                          className="text-xs text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                        >
                          Retirer
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {tracks.length >= 2 && (
                  <button
                    type="button"
                    onClick={handleApplySharedToAll}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
                  >
                    <CopyCheck className="w-3.5 h-3.5 text-[#2B7A57]" />
                    Appliquer album/artiste/pochette au lot
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-[var(--sk-muted)]">Titre</span>
                  <input
                    type="text"
                    value={activeTrack.tags.title}
                    onChange={(e) => patchActiveTags({ title: e.target.value })}
                    placeholder="Titre du morceau ou de l’épisode"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="block text-xs font-medium text-[var(--sk-muted)]">Artiste</span>
                  <input
                    type="text"
                    value={activeTrack.tags.artist}
                    onChange={(e) => patchActiveTags({ artist: e.target.value })}
                    placeholder="Nom de l’artiste ou auteur"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="block text-xs font-medium text-[var(--sk-muted)]">Album</span>
                  <input
                    type="text"
                    value={activeTrack.tags.album}
                    onChange={(e) => patchActiveTags({ album: e.target.value })}
                    placeholder="Album ou série"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-[var(--sk-muted)]">Année</span>
                    <input
                      type="text"
                      value={activeTrack.tags.year}
                      onChange={(e) => patchActiveTags({ year: e.target.value.slice(0, 4) })}
                      placeholder="2026"
                      className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-[var(--sk-muted)]">Piste</span>
                    <input
                      type="text"
                      value={activeTrack.tags.track}
                      onChange={(e) => patchActiveTags({ track: e.target.value })}
                      placeholder="01/12"
                      className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                    />
                  </label>
                </div>

                <label className="space-y-1">
                  <span className="block text-xs font-medium text-[var(--sk-muted)]">Genre</span>
                  <input
                    type="text"
                    value={activeTrack.tags.genre}
                    onChange={(e) => patchActiveTags({ genre: e.target.value })}
                    placeholder="ex. Podcast, Jazz, Acoustique…"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="block text-xs font-medium text-[var(--sk-muted)]">
                    Commentaire
                  </span>
                  <input
                    type="text"
                    value={activeTrack.tags.comment}
                    onChange={(e) => patchActiveTags({ comment: e.target.value })}
                    placeholder="Note libre"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                  />
                </label>
              </div>

              <div className="pt-3 border-t border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void handleStripTrackTags(activeTrack)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-red-600 hover:border-red-300 cursor-pointer whitespace-nowrap"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Effacer tous les tags ID3
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveOne(activeTrack)}
                  disabled={exporting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Enregistrer ce MP3
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
