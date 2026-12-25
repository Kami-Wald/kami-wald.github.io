import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type ChangeEvent,
} from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Bold,
  Check,
  CheckSquare,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Folder,
  Hash,
  Heading2,
  History,
  ImagePlus,
  Italic,
  Link2,
  List,
  Lock,
  Mic,
  Palette,
  Pin,
  Plus,
  Quote,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  compressBaliseImage,
  exportNoteAsMarkdown,
  extractSafeUrls,
  makeBaliseId,
  resolveLinkedNotes,
} from './storage';
import {
  NOTE_COLOR_META,
  NOTE_COLOR_ORDER,
  type BaliseNote,
  type BaliseNotebook,
  type NoteColor,
  type NoteVoiceMemo,
} from './types';
import { VoiceMemoBlock } from './VoiceMemoBlock';

interface NoteEditorPaneProps {
  note: BaliseNote;
  notebooks: BaliseNotebook[];
  allNotes: BaliseNote[];
  onChangeNote: (updater: (prev: BaliseNote) => BaliseNote) => void;
  onSelectNote: (noteId: string) => void;
  onCreateLinkedNote: (title: string) => void;
  onSendToPlume: (note: BaliseNote) => void;
  onArchiveToggle: (note: BaliseNote) => void;
  onTrashNote: (note: BaliseNote) => void;
  onRestoreNote?: (note: BaliseNote) => void;
  onDeleteForever?: (note: BaliseNote) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
  voiceStartTrigger?: number;
  /** Optional mobile back button callback */
  onMobileBack?: () => void;
}

export function NoteEditorPane({
  note,
  notebooks,
  allNotes,
  onChangeNote,
  onSelectNote,
  onCreateLinkedNote,
  onSendToPlume,
  onArchiveToggle,
  onTrashNote,
  onRestoreNote,
  onDeleteForever,
  onNotify,
  voiceStartTrigger = 0,
  onMobileBack,
}: NoteEditorPaneProps) {
  const [revealed, setRevealed] = useState(false);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [linkPickerOpen, setLinkPickerOpen] = useState(false);
  const [showVoicePanel, setShowVoicePanel] = useState(false);
  const [localVoiceTrigger, setLocalVoiceTrigger] = useState(0);
  const [newChecklistText, setNewChecklistText] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [copiedRecently, setCopiedRecently] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Re-veil discreet notes whenever switching to another note
  useEffect(() => {
    setRevealed(false);
    setColorMenuOpen(false);
    setHistoryOpen(false);
    setLinkPickerOpen(false);
    setShowVoicePanel(note.voiceMemos.length > 0);
  }, [note.id]);

  // Open voice panel automatically if global quick action triggers voice recording
  useEffect(() => {
    if (voiceStartTrigger > 0) {
      setShowVoicePanel(true);
      setLocalVoiceTrigger((c) => c + 1);
    }
  }, [voiceStartTrigger]);

  // Auto-grow textarea smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(220, el.scrollHeight)}px`;
  }, [note.content, note.id, revealed]);

  const colorMeta = NOTE_COLOR_META[note.color] ?? NOTE_COLOR_META.paper;
  const linked = useMemo(() => resolveLinkedNotes(note, allNotes), [note, allNotes]);
  const safeUrls = useMemo(() => extractSafeUrls(note.content), [note.content]);
  const otherActiveNotes = useMemo(
    () =>
      allNotes
        .filter((n) => n.id !== note.id && n.status === 'active' && n.title.trim().length > 0)
        .slice(0, 24),
    [allNotes, note.id],
  );

  const daysLeftEphemeral = useMemo(() => {
    if (!note.ephemeral) return null;
    const elapsedDays = Math.floor((Date.now() - note.createdAt) / (24 * 60 * 60 * 1000));
    return Math.max(1, 7 - elapsedDays);
  }, [note.ephemeral, note.createdAt]);

  const insertFormat = (prefix: string, suffix = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) {
      onChangeNote((prev) => ({
        ...prev,
        content: `${prev.content}${prev.content ? '\n' : ''}${prefix}${placeholder}${suffix}`,
      }));
      return;
    }
    const start = el.selectionStart ?? note.content.length;
    const end = el.selectionEnd ?? note.content.length;
    const selected = note.content.slice(start, end) || placeholder;
    const nextContent =
      note.content.slice(0, start) + prefix + selected + suffix + note.content.slice(end);
    onChangeNote((prev) => ({ ...prev, content: nextContent }));
    window.requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + prefix.length;
      el.setSelectionRange(cursorStart, cursorStart + selected.length);
    });
  };

  const handleInsertLink = (targetTitle: string) => {
    insertFormat(`[[${targetTitle}]]`, '', '');
    setLinkPickerOpen(false);
  };

  const handleImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onNotify('Seules les images sont acceptées ici.', 'error');
      return;
    }
    try {
      const dataUrl = await compressBaliseImage(file);
      onChangeNote((prev) => ({
        ...prev,
        images: [
          ...prev.images,
          {
            id: makeBaliseId('img'),
            dataUrl,
            name: file.name || 'image-collee.jpg',
            createdAt: Date.now(),
          },
        ],
      }));
      onNotify('Image ajoutée à la note.', 'success');
    } catch {
      onNotify('Impossible d’ajouter cette image.', 'error');
    }
  };

  const handleImageInput = (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (file) void handleImageFile(file);
  };

  const handlePaste = (ev: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = ev.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          ev.preventDefault();
          void handleImageFile(file);
          return;
        }
      }
    }
  };

  const handleAddChecklistItem = () => {
    const clean = newChecklistText.trim();
    if (!clean) return;
    onChangeNote((prev) => ({
      ...prev,
      checklist: [...prev.checklist, { id: makeBaliseId('chk'), text: clean, done: false }],
    }));
    setNewChecklistText('');
  };

  const handleAddTag = () => {
    const clean = tagDraft
      .trim()
      .replace(/^#+/, '')
      .toLowerCase()
      .replace(/\s+/g, '-');
    if (!clean) return;
    if (!note.tags.includes(clean)) {
      onChangeNote((prev) => ({ ...prev, tags: [...prev.tags, clean] }));
    }
    setTagDraft('');
  };

  const handleCopyMarkdown = async () => {
    const md = exportNoteAsMarkdown(note);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedRecently(true);
      onNotify('Note copiée dans le presse-papiers.', 'success');
      window.setTimeout(() => setCopiedRecently(false), 1800);
    } catch {
      onNotify('Copie impossible depuis ce navigateur.', 'error');
    }
  };

  const handleExportMarkdown = () => {
    const md = exportNoteAsMarkdown(note);
    const slug = (note.title || 'note-balise')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'note-balise'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify('Note exportée au format Markdown (.md).', 'success');
  };

  const handleAddVoiceMemo = (memo: NoteVoiceMemo) => {
    onChangeNote((prev) => ({ ...prev, voiceMemos: [memo, ...prev.voiceMemos] }));
  };

  const handleRemoveVoiceMemo = (memoId: string) => {
    onChangeNote((prev) => ({
      ...prev,
      voiceMemos: prev.voiceMemos.filter((m) => m.id !== memoId),
    }));
  };

  const isVeiled = note.discreet && !revealed;

  return (
    <div
      className={`flex flex-col h-full rounded-2xl border border-[var(--sk-border)] overflow-hidden transition-colors ${colorMeta.editorTintClass}`}
    >
      {/* Top Action & Metadata Bar */}
      <div className="px-3.5 py-2.5 border-b border-[var(--sk-border)] bg-[var(--sk-surface)]/85 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {onMobileBack && (
            <button
              type="button"
              onClick={onMobileBack}
              className="lg:hidden px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] text-xs font-medium text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              Retour
            </button>
          )}

          {/* Notebook selector */}
          {!note.isDaily && (
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 text-xs text-[var(--sk-ink)]">
              <Folder className="w-3.5 h-3.5 text-[var(--sk-muted)] shrink-0" />
              <select
                aria-label="Carnet de la note"
                value={note.notebookId}
                onChange={(e) =>
                  onChangeNote((prev) => ({ ...prev, notebookId: e.target.value }))
                }
                className="bg-transparent focus:outline-none text-xs font-medium cursor-pointer max-w-[130px]"
              >
                {notebooks.map((nb) => (
                  <option key={nb.id} value={nb.id}>
                    {nb.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Color picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setColorMenuOpen((o) => !o)}
              title="Teinte papier / Post-it"
              aria-label="Choisir la couleur de la note"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 hover:bg-[var(--sk-surface-muted)] text-xs text-[var(--sk-ink)] cursor-pointer"
            >
              <span
                className="w-3 h-3 rounded-full border border-black/15"
                style={{ backgroundColor: colorMeta.swatch }}
              />
              <Palette className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
            </button>
            {colorMenuOpen && (
              <div className="absolute left-0 top-full mt-1.5 z-30 p-2 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] shadow-lg flex items-center gap-1.5">
                {NOTE_COLOR_ORDER.map((c: NoteColor) => {
                  const meta = NOTE_COLOR_META[c];
                  const active = note.color === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        onChangeNote((prev) => ({ ...prev, color: c }));
                        setColorMenuOpen(false);
                      }}
                      title={meta.label}
                      aria-label={meta.label}
                      className={`w-7 h-7 rounded-full border flex items-center justify-center transition-transform hover:scale-110 cursor-pointer ${
                        active ? 'ring-2 ring-[#4A6B7C] border-black/30' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: meta.swatch }}
                    >
                      {active && <Check className="w-3.5 h-3.5 text-neutral-800" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pin toggle */}
          {note.status === 'active' && !note.isDaily && (
            <button
              type="button"
              onClick={() => onChangeNote((prev) => ({ ...prev, pinned: !prev.pinned }))}
              title={note.pinned ? 'Désépingler' : 'Épingler en haut'}
              aria-label={note.pinned ? 'Désépingler la note' : 'Épingler la note'}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                note.pinned
                  ? 'border-[#4A6B7C] bg-[#4A6B7C]/15 text-[#4A6B7C] dark:text-[#9FC1D3]'
                  : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Discreet (blurred) toggle */}
          <button
            type="button"
            onClick={() => {
              const nextDiscreet = !note.discreet;
              onChangeNote((prev) => ({ ...prev, discreet: nextDiscreet }));
              setRevealed(nextDiscreet);
              onNotify(
                nextDiscreet
                  ? 'Note marquée discrète (floutée dans les listes et à la réouverture).'
                  : 'Mode discret désactivé.',
                'info',
              );
            }}
            title={
              note.discreet
                ? 'Note discrète activée (floutée)'
                : 'Rendre cette note discrète (floutée à l’écran)'
            }
            aria-label="Basculer le mode discret"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              note.discreet
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            {note.discreet ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Discrète</span>
          </button>

          {/* Ephemeral (7 days) toggle */}
          {!note.isDaily && note.status === 'active' && (
            <button
              type="button"
              onClick={() => {
                const next = !note.ephemeral;
                onChangeNote((prev) => ({ ...prev, ephemeral: next }));
                onNotify(
                  next
                    ? 'Note éphémère : elle s’archivera automatiquement après 7 jours.'
                    : 'Mode éphémère retiré.',
                  'info',
                );
              }}
              title="Note éphémère : archivage automatique après 7 jours"
              aria-label="Basculer le mode éphémère 7 jours"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                note.ephemeral
                  ? 'border-[#4A6B7C] bg-[#4A6B7C]/15 text-[#4A6B7C] dark:text-[#9FC1D3]'
                  : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {daysLeftEphemeral ? `Éphémère (${daysLeftEphemeral}j)` : 'Éphémère'}
              </span>
            </button>
          )}
        </div>

        {/* Right utility actions */}
        <div className="flex items-center gap-1">
          {/* Version history */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setHistoryOpen((o) => !o)}
              title="Historique des versions"
              aria-label="Historique des versions"
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                historyOpen
                  ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <History className="w-4 h-4" />
            </button>
            {historyOpen && (
              <div className="absolute right-0 top-full mt-1.5 z-30 w-72 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] shadow-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--sk-ink)]">
                    Historique local ({note.versions.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(false)}
                    className="text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {note.versions.length === 0 ? (
                  <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                    Les versions précédentes s’enregistrent automatiquement au fil de vos modifications.
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
                    {note.versions.map((snap) => (
                      <div
                        key={snap.id}
                        className="p-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-[var(--sk-ink)] truncate">
                            {new Date(snap.savedAt).toLocaleString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                          <p className="text-[11px] text-[var(--sk-muted)] truncate">
                            {snap.content.slice(0, 44) || '(vide)'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onChangeNote((prev) => ({
                              ...prev,
                              title: snap.title,
                              content: snap.content,
                            }));
                            setHistoryOpen(false);
                            onNotify('Version restaurée.', 'success');
                          }}
                          title="Restaurer cette version"
                          className="px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-[11px] font-medium text-[var(--sk-ink)] shrink-0 cursor-pointer"
                        >
                          Restaurer
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            title="Copier le texte en 1 clic"
            aria-label="Copier le contenu de la note"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
          >
            {copiedRecently ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            title="Exporter en Markdown (.md)"
            aria-label="Exporter en Markdown"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onSendToPlume(note)}
            title="Continuer ce texte dans Plume"
            aria-label="Continuer dans Plume"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] transition-colors cursor-pointer"
          >
            <span className="hidden xl:inline">Plume</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
          </button>

          {note.status === 'trashed' ? (
            <>
              {onRestoreNote && (
                <button
                  type="button"
                  onClick={() => onRestoreNote(note)}
                  title="Restaurer la note"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#4A6B7C] text-white text-xs font-medium cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restaurer</span>
                </button>
              )}
              {onDeleteForever && (
                <button
                  type="button"
                  onClick={() => onDeleteForever(note)}
                  title="Supprimer définitivement"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onArchiveToggle(note)}
                title={note.status === 'archived' ? 'Désarchiver' : 'Archiver'}
                aria-label={note.status === 'archived' ? 'Désarchiver la note' : 'Archiver la note'}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
              >
                {note.status === 'archived' ? (
                  <ArchiveRestore className="w-4 h-4" />
                ) : (
                  <Archive className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onTrashNote(note)}
                title="Mettre à la corbeille"
                aria-label="Mettre la note à la corbeille"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Editor Body or Discreet Veil */}
      {isVeiled ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--sk-surface-muted)] border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)]">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-sm">
            <h2 className="text-base font-semibold text-[var(--sk-ink)]">
              {note.title || 'Note discrète'}
            </h2>
            <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
              Le contenu de cette note est masqué à l’écran pour éviter les regards indiscrets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#4A6B7C] text-white text-sm font-medium hover:opacity-95 transition-opacity cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>Révéler cette note</span>
          </button>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 md:px-7 py-5 space-y-5">
          {/* Title + subtle date stamp */}
          <div className="space-y-1">
            <input
              type="text"
              value={note.title}
              onChange={(e) => onChangeNote((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Titre de la note…"
              readOnly={note.isDaily}
              className="w-full bg-transparent text-xl md:text-2xl font-semibold tracking-tight text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/60 focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--sk-muted)]">
              <span>
                Modifiée le{' '}
                {new Date(note.updatedAt).toLocaleString('fr-FR', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              {note.discreet && (
                <button
                  type="button"
                  onClick={() => setRevealed(false)}
                  className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  <EyeOff className="w-3 h-3" />
                  <span>Masquer à nouveau</span>
                </button>
              )}
            </div>
          </div>

          {/* Calm light formatting & attachment toolbar */}
          <div className="flex flex-wrap items-center gap-1 py-1.5 border-y border-[var(--sk-border)]/70">
            <button
              type="button"
              onClick={() => insertFormat('## ', '', 'Sous-titre')}
              title="Sous-titre"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <Heading2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertFormat('**', '**', 'texte en gras')}
              title="Gras"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <Bold className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertFormat('*', '*', 'italique')}
              title="Italique"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <Italic className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertFormat('- ', '', 'Élément')}
              title="Liste à puces"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertFormat('> ', '', 'Citation')}
              title="Citation"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <Quote className="w-4 h-4" />
            </button>

            <div className="w-px h-5 bg-[var(--sk-border)] mx-1" />

            {/* [[Link]] picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setLinkPickerOpen((o) => !o)}
                title="Relier à une autre note [[…]]"
                className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Relier</span>
              </button>
              {linkPickerOpen && (
                <div className="absolute left-0 top-full mt-1 z-30 w-64 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] shadow-xl p-2 space-y-1">
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                    Insérer un lien [[Note]]
                  </p>
                  {otherActiveNotes.length === 0 ? (
                    <p className="px-2 py-2 text-xs text-[var(--sk-muted)]">
                      Aucune autre note disponible.
                    </p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto space-y-0.5">
                      {otherActiveNotes.map((candidate) => (
                        <button
                          key={candidate.id}
                          type="button"
                          onClick={() => handleInsertLink(candidate.title)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] truncate cursor-pointer"
                        >
                          {candidate.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Image attach */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Ajouter une image (ou coller Ctrl+V)"
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Image</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageInput}
              className="hidden"
            />

            {/* Voice memo toggle */}
            <button
              type="button"
              onClick={() => setShowVoicePanel((s) => !s)}
              title="Mémos vocaux locaux"
              className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                showVoicePanel || note.voiceMemos.length > 0
                  ? 'bg-[#4A6B7C]/15 text-[#4A6B7C] dark:text-[#9FC1D3]'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                Vocal{note.voiceMemos.length > 0 ? ` (${note.voiceMemos.length})` : ''}
              </span>
            </button>
          </div>

          {/* Fluid Textarea */}
          <textarea
            ref={textareaRef}
            value={note.content}
            onChange={(e) => onChangeNote((prev) => ({ ...prev, content: e.target.value }))}
            onPaste={handlePaste}
            placeholder="Écrivez librement… Astuce : collez une capture d’écran (Ctrl+V) ou tapez [[Titre]] pour relier une autre note."
            className="w-full min-h-[220px] resize-none bg-transparent text-[15px] leading-relaxed text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/60 focus:outline-none"
          />

          {/* Interactive Checklist Block */}
          <section aria-label="Liste à cocher" className="space-y-2 pt-2 border-t border-[var(--sk-border)]/60">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
              <CheckSquare className="w-4 h-4" />
              <span>
                Liste à cocher
                {note.checklist.length > 0
                  ? ` (${note.checklist.filter((c) => c.done).length}/${note.checklist.length})`
                  : ''}
              </span>
            </div>

            {note.checklist.length > 0 && (
              <div className="space-y-1.5">
                {note.checklist.map((item) => (
                  <div
                    key={item.id}
                    className="group flex items-center gap-2.5 py-1 px-2 rounded-lg hover:bg-[var(--sk-surface-muted)]/50"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onChangeNote((prev) => ({
                          ...prev,
                          checklist: prev.checklist.map((c) =>
                            c.id === item.id ? { ...c, done: !c.done } : c,
                          ),
                        }))
                      }
                      aria-label={item.done ? 'Décocher' : 'Cocher'}
                      className="text-[var(--sk-muted)] hover:text-[#4A6B7C] shrink-0 cursor-pointer"
                    >
                      {item.done ? (
                        <CheckSquare className="w-4 h-4 text-[#4A6B7C]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) =>
                        onChangeNote((prev) => ({
                          ...prev,
                          checklist: prev.checklist.map((c) =>
                            c.id === item.id ? { ...c, text: e.target.value } : c,
                          ),
                        }))
                      }
                      className={`flex-1 bg-transparent text-sm focus:outline-none ${
                        item.done ? 'line-through text-[var(--sk-muted)]' : 'text-[var(--sk-ink)]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onChangeNote((prev) => ({
                          ...prev,
                          checklist: prev.checklist.filter((c) => c.id !== item.id),
                        }))
                      }
                      aria-label="Supprimer cet élément"
                      className="opacity-0 group-hover:opacity-100 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer transition-opacity"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-[var(--sk-muted)] shrink-0 ml-2" />
              <input
                type="text"
                value={newChecklistText}
                onChange={(e) => setNewChecklistText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddChecklistItem();
                  }
                }}
                placeholder="Ajouter un élément à cocher (Entrée)…"
                className="flex-1 bg-transparent text-sm py-1 text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/60 focus:outline-none"
              />
              {newChecklistText.trim() && (
                <button
                  type="button"
                  onClick={handleAddChecklistItem}
                  className="px-2.5 py-1 rounded-md bg-[#4A6B7C] text-white text-xs font-medium cursor-pointer"
                >
                  Ajouter
                </button>
              )}
            </div>
          </section>

          {/* Local Voice Memos */}
          {(showVoicePanel || note.voiceMemos.length > 0) && (
            <div className="pt-3 border-t border-[var(--sk-border)]/60">
              <VoiceMemoBlock
                memos={note.voiceMemos}
                onAddMemo={handleAddVoiceMemo}
                onRemoveMemo={handleRemoveVoiceMemo}
                startTrigger={localVoiceTrigger}
                onNotify={onNotify}
              />
            </div>
          )}

          {/* Attached Images */}
          {note.images.length > 0 && (
            <section aria-label="Images jointes" className="pt-3 border-t border-[var(--sk-border)]/60 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                Images jointes ({note.images.length})
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {note.images.map((img) => (
                  <div
                    key={img.id}
                    className="group relative rounded-xl overflow-hidden border border-[var(--sk-border)] bg-[var(--sk-bg)] aspect-[4/3]"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(img.dataUrl)}
                      className="w-full h-full block cursor-pointer"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeNote((prev) => ({
                          ...prev,
                          images: prev.images.filter((i) => i.id !== img.id),
                        }))
                      }
                      aria-label="Retirer cette image"
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/65 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Safe Extracted URLs */}
          {safeUrls.length > 0 && (
            <section aria-label="Liens web détectés" className="pt-3 border-t border-[var(--sk-border)]/60 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                Liens détectés
              </p>
              <div className="flex flex-wrap gap-2">
                {safeUrls.map((url) => {
                  let host = url;
                  try {
                    host = new URL(url).hostname.replace(/^www\./, '');
                  } catch {
                    // keep full url
                  }
                  return (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs text-[#4A6B7C] dark:text-[#9FC1D3] font-medium"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate max-w-[220px]">{host}</span>
                    </a>
                  );
                })}
              </div>
            </section>
          )}

          {/* [[Linked Notes]] & Backlinks */}
          {(linked.outgoing.length > 0 ||
            linked.incoming.length > 0 ||
            linked.unresolvedTitles.length > 0) && (
            <section
              aria-label="Notes liées"
              className="pt-3 border-t border-[var(--sk-border)]/60 space-y-2.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                <Link2 className="w-3.5 h-3.5" />
                <span>Notes liées</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {linked.outgoing.map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    onClick={() => onSelectNote(target.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[#4A6B7C] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#4A6B7C]" />
                    <span>{target.title}</span>
                  </button>
                ))}

                {linked.unresolvedTitles.map((missingTitle) => (
                  <button
                    key={missingTitle}
                    type="button"
                    onClick={() => onCreateLinkedNote(missingTitle)}
                    title="Cette note n’existe pas encore — cliquez pour la créer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-bg)]/60 hover:border-[#4A6B7C] text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Créer « {missingTitle} »</span>
                  </button>
                ))}
              </div>

              {linked.incoming.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] text-[var(--sk-muted)]">Mentionnée dans :</p>
                  <div className="flex flex-wrap gap-1.5">
                    {linked.incoming.map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => onSelectNote(src.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--sk-surface-muted)] hover:bg-[var(--sk-border)] text-xs text-[var(--sk-ink)] cursor-pointer"
                      >
                        <span>{src.title || 'Sans titre'}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Tags bar */}
          <section aria-label="Étiquettes" className="pt-3 border-t border-[var(--sk-border)]/60">
            <div className="flex flex-wrap items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-[var(--sk-muted)] mr-0.5" />
              {note.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--sk-surface-muted)] text-xs text-[var(--sk-ink)]"
                >
                  <span>#{tag}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeNote((prev) => ({
                        ...prev,
                        tags: prev.tags.filter((t) => t !== tag),
                      }))
                    }
                    aria-label={`Retirer l’étiquette ${tag}`}
                    className="text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                onBlur={() => {
                  if (tagDraft.trim()) handleAddTag();
                }}
                placeholder="Ajouter un tag…"
                className="bg-transparent text-xs py-0.5 px-1.5 text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/60 focus:outline-none w-32"
              />
            </div>
          </section>
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Aperçu de l’image"
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Fermer l’aperçu"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Aperçu"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
