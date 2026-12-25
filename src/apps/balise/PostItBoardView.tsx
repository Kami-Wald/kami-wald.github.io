import { useMemo, useState } from 'react';
import {
  Archive,
  Check,
  CheckSquare,
  Clock,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Mic,
  Palette,
  Pin,
  Plus,
  Search,
  Square,
  X,
} from 'lucide-react';
import { makeBaliseId } from './storage';
import {
  NOTE_COLOR_META,
  NOTE_COLOR_ORDER,
  type BaliseNote,
  type BaliseNotebook,
  type NoteChecklistItem,
  type NoteColor,
} from './types';

interface PostItBoardViewProps {
  notes: BaliseNote[];
  notebooks: BaliseNotebook[];
  defaultNotebookId: string;
  onCreatePostIt: (draft: {
    title: string;
    content: string;
    checklist: NoteChecklistItem[];
    color: NoteColor;
    pinned: boolean;
    ephemeral: boolean;
    notebookId: string;
  }) => void;
  onUpdateNote: (noteId: string, updater: (prev: BaliseNote) => BaliseNote) => void;
  onOpenNoteModal: (noteId: string) => void;
  onArchiveNote: (note: BaliseNote) => void;
}

const POSTIT_COLORS: NoteColor[] = ['yellow', 'sage', 'sky', 'peach', 'lavender', 'paper'];

export function PostItBoardView({
  notes,
  notebooks,
  defaultNotebookId,
  onCreatePostIt,
  onUpdateNote,
  onOpenNoteModal,
  onArchiveNote,
}: PostItBoardViewProps) {
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [checklistMode, setChecklistMode] = useState(false);
  const [checklistLines, setChecklistLines] = useState('');
  const [color, setColor] = useState<NoteColor>('yellow');
  const [pinned, setPinned] = useState(false);
  const [ephemeral, setEphemeral] = useState(false);
  const [notebookId, setNotebookId] = useState(defaultNotebookId);

  const [colorFilter, setColorFilter] = useState<NoteColor | 'all'>('all');
  const [search, setSearch] = useState('');
  const [openPaletteCardId, setOpenPaletteCardId] = useState<string | null>(null);

  const visibleNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (n.status !== 'active' || n.isDaily) return false;
      if (colorFilter !== 'all' && n.color !== colorFilter) return false;
      if (!q) return true;
      const inTitle = n.title.toLowerCase().includes(q);
      const inContent = !n.discreet && n.content.toLowerCase().includes(q);
      const inTags = n.tags.some((t) => t.toLowerCase().includes(q));
      const inChecklist =
        !n.discreet && n.checklist.some((c) => c.text.toLowerCase().includes(q));
      return inTitle || inContent || inTags || inChecklist;
    });
  }, [notes, colorFilter, search]);

  const pinnedCards = useMemo(() => visibleNotes.filter((n) => n.pinned), [visibleNotes]);
  const otherCards = useMemo(() => visibleNotes.filter((n) => !n.pinned), [visibleNotes]);

  const resetComposer = () => {
    setTitle('');
    setContent('');
    setChecklistLines('');
    setChecklistMode(false);
    setPinned(false);
    setEphemeral(false);
    setComposerExpanded(false);
  };

  const handleSubmit = () => {
    const parsedChecklist: NoteChecklistItem[] = checklistMode
      ? checklistLines
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .map((text) => ({ id: makeBaliseId('chk'), text, done: false }))
      : [];

    if (!title.trim() && !content.trim() && parsedChecklist.length === 0) {
      setComposerExpanded(false);
      return;
    }

    onCreatePostIt({
      title: title.trim() || (parsedChecklist.length > 0 ? 'Liste rapide' : 'Post-it'),
      content: content.trim(),
      checklist: parsedChecklist,
      color,
      pinned,
      ephemeral,
      notebookId: notebookId || defaultNotebookId,
    });
    resetComposer();
  };

  const composerColorMeta = NOTE_COLOR_META[color];

  const renderCard = (note: BaliseNote) => {
    const meta = NOTE_COLOR_META[note.color] ?? NOTE_COLOR_META.paper;
    const paletteOpen = openPaletteCardId === note.id;
    const notebook = notebooks.find((nb) => nb.id === note.notebookId);

    return (
      <article
        key={note.id}
        className={`group relative rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-shadow hover:shadow-md ${meta.cardClass}`}
      >
        <div className="space-y-2.5">
          {/* Card header */}
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpenNoteModal(note.id)}
              className="text-left flex-1 min-w-0 cursor-pointer"
            >
              <h3 className="text-sm font-semibold text-[var(--sk-ink)] leading-snug line-clamp-2">
                {note.title || 'Sans titre'}
              </h3>
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateNote(note.id, (prev) => ({ ...prev, pinned: !prev.pinned }))
              }
              title={note.pinned ? 'Désépingler' : 'Épingler'}
              aria-label={note.pinned ? 'Désépingler' : 'Épingler'}
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-opacity cursor-pointer ${
                note.pinned
                  ? 'text-[#4A6B7C] dark:text-[#9FC1D3] opacity-100'
                  : 'text-[var(--sk-muted)] opacity-0 group-hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Discreet veil OR interactive content */}
          {note.discreet ? (
            <button
              type="button"
              onClick={() => onOpenNoteModal(note.id)}
              className="w-full py-5 px-3 rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)]/55 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer"
            >
              <Lock className="w-4 h-4 text-[var(--sk-muted)]" />
              <span className="text-xs text-[var(--sk-muted)]">
                Note discrète — cliquer pour révéler
              </span>
            </button>
          ) : (
            <>
              {note.content.trim() && (
                <button
                  type="button"
                  onClick={() => onOpenNoteModal(note.id)}
                  className="block w-full text-left cursor-pointer"
                >
                  <p className="text-xs text-[var(--sk-ink)]/85 whitespace-pre-line line-clamp-6 leading-relaxed">
                    {note.content}
                  </p>
                </button>
              )}

              {note.checklist.length > 0 && (
                <div className="space-y-1 pt-0.5">
                  {note.checklist.slice(0, 6).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        onUpdateNote(note.id, (prev) => ({
                          ...prev,
                          checklist: prev.checklist.map((c) =>
                            c.id === item.id ? { ...c, done: !c.done } : c,
                          ),
                        }))
                      }
                      className="w-full flex items-start gap-2 text-left py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/5 px-1 -mx-1 cursor-pointer"
                    >
                      {item.done ? (
                        <CheckSquare className="w-3.5 h-3.5 text-[#4A6B7C] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-[var(--sk-muted)] shrink-0 mt-0.5" />
                      )}
                      <span
                        className={`text-xs leading-snug ${
                          item.done
                            ? 'line-through text-[var(--sk-muted)]'
                            : 'text-[var(--sk-ink)]'
                        }`}
                      >
                        {item.text}
                      </span>
                    </button>
                  ))}
                  {note.checklist.length > 6 && (
                    <button
                      type="button"
                      onClick={() => onOpenNoteModal(note.id)}
                      className="text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] pl-5 cursor-pointer"
                    >
                      + {note.checklist.length - 6} autre(s)…
                    </button>
                  )}
                </div>
              )}

              {note.images.length > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenNoteModal(note.id)}
                  className="block w-full rounded-xl overflow-hidden border border-black/10 aspect-[16/9] cursor-pointer"
                >
                  <img
                    src={note.images[0].dataUrl}
                    alt={note.images[0].name}
                    className="w-full h-full object-cover"
                  />
                </button>
              )}
            </>
          )}
        </div>

        {/* Footer metadata + quick hover actions */}
        <div className="pt-2 border-t border-black/8 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 text-[11px] text-[var(--sk-muted)]">
            {notebook && <span className="truncate max-w-[90px]">{notebook.name}</span>}
            {note.voiceMemos.length > 0 && (
              <span className="inline-flex items-center gap-0.5" title="Mémo vocal joint">
                <Mic className="w-3 h-3" />
                {note.voiceMemos.length}
              </span>
            )}
            {note.images.length > 0 && (
              <span className="inline-flex items-center gap-0.5" title="Image jointe">
                <ImageIcon className="w-3 h-3" />
                {note.images.length}
              </span>
            )}
            {note.ephemeral && (
              <span title="Éphémère (7 jours)">
                <Clock className="w-3 h-3" />
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 relative">
            <button
              type="button"
              onClick={() => setOpenPaletteCardId(paletteOpen ? null : note.id)}
              title="Changer la couleur"
              aria-label="Changer la couleur du Post-it"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5" />
            </button>
            {paletteOpen && (
              <div className="absolute right-0 bottom-full mb-1.5 z-30 p-1.5 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] shadow-lg flex items-center gap-1">
                {NOTE_COLOR_ORDER.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      onUpdateNote(note.id, (prev) => ({ ...prev, color: c }));
                      setOpenPaletteCardId(null);
                    }}
                    title={NOTE_COLOR_META[c].label}
                    className="w-6 h-6 rounded-full border border-black/15 flex items-center justify-center cursor-pointer"
                    style={{ backgroundColor: NOTE_COLOR_META[c].swatch }}
                  >
                    {note.color === c && <Check className="w-3 h-3 text-neutral-800" />}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => onOpenNoteModal(note.id)}
              title="Ouvrir en plein éditeur"
              aria-label="Ouvrir le Post-it"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onArchiveNote(note)}
              title="Archiver ce Post-it"
              aria-label="Archiver ce Post-it"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Quick Post-it Composer */}
      <div
        className={`max-w-2xl mx-auto rounded-2xl border shadow-xs transition-all ${composerColorMeta.cardClass}`}
      >
        {!composerExpanded ? (
          <button
            type="button"
            onClick={() => setComposerExpanded(true)}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <span className="text-sm text-[var(--sk-muted)]">
              Coller un nouveau Post-it rapide…
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A6B7C] dark:text-[#9FC1D3]">
              <Plus className="w-4 h-4" />
              <span>Nouveau</span>
            </span>
          </button>
        ) : (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Titre du Post-it…"
                autoFocus
                className="flex-1 bg-transparent text-sm font-semibold text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/70 focus:outline-none"
              />
              <button
                type="button"
                onClick={resetComposer}
                aria-label="Fermer"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {checklistMode ? (
              <textarea
                value={checklistLines}
                onChange={(e) => setChecklistLines(e.target.value)}
                rows={4}
                placeholder={'Une ligne par case à cocher…\nEx : Pain\nLait\nAppeler le garage'}
                className="w-full bg-transparent text-sm text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/70 focus:outline-none resize-none leading-relaxed"
              />
            ) : (
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={3}
                placeholder="Écrivez votre pense-bête…"
                className="w-full bg-transparent text-sm text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/70 focus:outline-none resize-none leading-relaxed"
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/10 dark:border-white/10">
              <div className="flex flex-wrap items-center gap-1.5">
                {POSTIT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    title={NOTE_COLOR_META[c].label}
                    aria-label={NOTE_COLOR_META[c].label}
                    className={`w-6 h-6 rounded-full border flex items-center justify-center cursor-pointer ${
                      color === c ? 'ring-2 ring-[#4A6B7C] border-black/30' : 'border-black/15'
                    }`}
                    style={{ backgroundColor: NOTE_COLOR_META[c].swatch }}
                  >
                    {color === c && <Check className="w-3 h-3 text-neutral-800" />}
                  </button>
                ))}

                <div className="w-px h-4 bg-black/15 dark:bg-white/15 mx-1" />

                <button
                  type="button"
                  onClick={() => setChecklistMode((m) => !m)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    checklistMode
                      ? 'bg-[#4A6B7C] text-white'
                      : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>Cases</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPinned((p) => !p)}
                  title="Épingler"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    pinned
                      ? 'bg-[#4A6B7C]/20 text-[#4A6B7C] dark:text-[#9FC1D3]'
                      : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setEphemeral((e) => !e)}
                  title="Éphémère (archive auto après 7 jours)"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    ephemeral
                      ? 'bg-[#4A6B7C]/20 text-[#4A6B7C] dark:text-[#9FC1D3]'
                      : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>7j</span>
                </button>

                <select
                  aria-label="Carnet"
                  value={notebookId}
                  onChange={(e) => setNotebookId(e.target.value)}
                  className="bg-transparent text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] focus:outline-none px-1 cursor-pointer"
                >
                  {notebooks.map((nb) => (
                    <option key={nb.id} value={nb.id}>
                      {nb.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleSubmit}
                className="px-3.5 py-1.5 rounded-xl bg-[#4A6B7C] text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
              >
                Coller sur le mur
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setColorFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              colorFilter === 'all'
                ? 'bg-[var(--sk-ink)] text-[var(--sk-surface)]'
                : 'border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            Toutes les teintes
          </button>
          {POSTIT_COLORS.map((c) => {
            const active = colorFilter === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setColorFilter(active ? 'all' : c)}
                title={NOTE_COLOR_META[c].label}
                aria-label={`Filtrer par ${NOTE_COLOR_META[c].label}`}
                className={`w-7 h-7 rounded-full border flex items-center justify-center transition-transform cursor-pointer ${
                  active ? 'ring-2 ring-[#4A6B7C] scale-110 border-black/30' : 'border-black/15'
                }`}
                style={{ backgroundColor: NOTE_COLOR_META[c].swatch }}
              >
                {active && <Check className="w-3.5 h-3.5 text-neutral-800" />}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[var(--sk-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrer le mur…"
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)] focus:outline-none focus:border-[#4A6B7C]"
          />
        </div>
      </div>

      {/* Cards grid */}
      {visibleNotes.length === 0 ? (
        <div className="py-16 text-center rounded-2xl border border-dashed border-[var(--sk-border-strong)] space-y-2">
          <p className="text-sm font-medium text-[var(--sk-ink)]">
            Aucun Post-it affiché ici.
          </p>
          <p className="text-xs text-[var(--sk-muted)]">
            Cliquez dans la barre ci-dessus pour coller votre premier pense-bête pastel.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {pinnedCards.length > 0 && (
            <section className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                Épinglés ({pinnedCards.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {pinnedCards.map(renderCard)}
              </div>
            </section>
          )}

          {otherCards.length > 0 && (
            <section className="space-y-2.5">
              {pinnedCards.length > 0 && (
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                  Autres notes ({otherCards.length})
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {otherCards.map(renderCard)}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
