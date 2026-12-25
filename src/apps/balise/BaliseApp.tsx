import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  Archive,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  FileText,
  Folder,
  FolderPlus,
  Hash,
  Image as ImageIcon,
  Inbox,
  Mic,
  Pin,
  Plus,
  RotateCcw,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { consumeInboxItem, sendToAppInbox } from '../../core/bus';
import { getAppById } from '../../core/registry';
import { NoteEditorPane } from './NoteEditorPane';
import { PostItBoardView } from './PostItBoardView';
import {
  deleteBaliseNote,
  deleteBaliseNotebook,
  exportNoteAsMarkdown,
  formatDailyTitle,
  getTodayStamp,
  loadBaliseWorkspace,
  makeBaliseId,
  parseImportedMarkdownNote,
  saveBaliseNote,
  saveBaliseNotebook,
  shiftDateStamp,
} from './storage';
import {
  NOTE_COLOR_META,
  type BaliseNote,
  type BaliseNotebook,
  type BaliseSectionId,
  type NoteChecklistItem,
  type NoteColor,
} from './types';

type QuickFilterId = 'all' | 'pinned' | 'voice' | 'discreet' | 'ephemeral';

const NOTEBOOK_PALETTE = ['#4A6B7C', '#C88A2E', '#4F7E68', '#6C5494', '#B55B52', '#3F7D8C'];
const VERSION_SNAPSHOT_INTERVAL_MS = 2 * 60 * 1000;
const MAX_VERSIONS_PER_NOTE = 12;

export default function BaliseApp() {
  const app = getAppById('balise');
  const {
    activeSectionId,
    setActiveSectionId,
    openApp,
    recordRecent,
    getInboxForApp,
    notify,
    pendingLaunchMeta,
    clearPendingLaunchMeta,
  } = useSuite();

  const [loading, setLoading] = useState(true);
  const [notebooks, setNotebooks] = useState<BaliseNotebook[]>([]);
  const [notes, setNotes] = useState<BaliseNote[]>([]);

  // Selection & Filters for "notes" section
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [selectedNotebookFilter, setSelectedNotebookFilter] = useState<string>('all');
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const [quickFilter, setQuickFilter] = useState<QuickFilterId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileEditorOpen, setMobileEditorOpen] = useState(false);

  // Notebook creator inline state
  const [addingNotebook, setAddingNotebook] = useState(false);
  const [newNotebookName, setNewNotebookName] = useState('');

  // Daily journal date
  const [dailyDate, setDailyDate] = useState<string>(() => getTodayStamp());

  // Post-it modal editor
  const [postItModalId, setPostItModalId] = useState<string | null>(null);

  // Archive / Trash tab & confirm state
  const [archiveTab, setArchiveTab] = useState<'archived' | 'trashed'>('archived');
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  // Voice recording quick-action signal
  const [voiceStartTrigger, setVoiceStartTrigger] = useState(0);

  // Debounced IndexedDB persistence with unmount flush
  const pendingSavesRef = useRef<Map<string, BaliseNote>>(new Map());
  const saveTimerRef = useRef<number | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const flushPendingSaves = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingSavesRef.current.size === 0) return;
    const batch = Array.from(pendingSavesRef.current.values());
    pendingSavesRef.current.clear();
    batch.forEach((n) => {
      void saveBaliseNote(n);
    });
  }, []);

  const scheduleSaveNote = useCallback(
    (note: BaliseNote) => {
      pendingSavesRef.current.set(note.id, note);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        flushPendingSaves();
      }, 350);
    },
    [flushPendingSaves],
  );

  useEffect(() => {
    return () => {
      flushPendingSaves();
    };
  }, [flushPendingSaves]);

  // Initial load from IndexedDB
  useEffect(() => {
    let active = true;
    void loadBaliseWorkspace()
      .then((data) => {
        if (!active) return;
        setNotebooks(data.notebooks);
        setNotes(data.notes);
        const firstActive = data.notes.find((n) => n.status === 'active' && !n.isDaily);
        setSelectedNoteId(firstActive?.id ?? null);
        setLoading(false);
        if (data.autoArchivedCount > 0) {
          notify(
            `${data.autoArchivedCount} note(s) éphémère(s) archivée(s) automatiquement après 7 jours.`,
            'info',
          );
        }
      })
      .catch(() => {
        if (active) {
          setLoading(false);
          notify('Erreur lors du chargement de vos notes locales.', 'error');
        }
      });
    return () => {
      active = false;
    };
  }, [notify]);

  const currentSection: BaliseSectionId | '__inbox' =
    activeSectionId === 'daily' ||
    activeSectionId === 'postits' ||
    activeSectionId === 'archive' ||
    activeSectionId === '__inbox'
      ? activeSectionId
      : 'notes';

  const defaultNotebookId = notebooks[0]?.id ?? 'nb-perso';

  const updateNoteById = useCallback(
    (noteId: string, updater: (prev: BaliseNote) => BaliseNote) => {
      const now = Date.now();
      setNotes((prevList) =>
        prevList.map((item) => {
          if (item.id !== noteId) return item;
          const next = updater(item);
          const contentChanged =
            next.content !== item.content || next.title !== item.title;
          let versions = next.versions;

          if (contentChanged && (item.content.trim() || item.title.trim())) {
            const latestSnap = item.versions[0];
            const shouldSnapshot =
              !latestSnap || now - latestSnap.savedAt >= VERSION_SNAPSHOT_INTERVAL_MS;
            if (shouldSnapshot) {
              versions = [
                {
                  id: makeBaliseId('ver'),
                  savedAt: item.updatedAt || now,
                  title: item.title,
                  content: item.content,
                },
                ...item.versions,
              ].slice(0, MAX_VERSIONS_PER_NOTE);
            }
          }

          const updated: BaliseNote = {
            ...next,
            versions,
            updatedAt: now,
          };
          scheduleSaveNote(updated);
          return updated;
        }),
      );
    },
    [scheduleSaveNote],
  );

  const createNote = useCallback(
    (opts?: {
      title?: string;
      content?: string;
      checklist?: NoteChecklistItem[];
      color?: NoteColor;
      pinned?: boolean;
      ephemeral?: boolean;
      notebookId?: string;
      openInNotes?: boolean;
    }): BaliseNote => {
      const now = Date.now();
      const created: BaliseNote = {
        id: makeBaliseId('note'),
        title: opts?.title ?? '',
        content: opts?.content ?? '',
        checklist: opts?.checklist ?? [],
        notebookId: opts?.notebookId ?? (selectedNotebookFilter !== 'all' ? selectedNotebookFilter : defaultNotebookId),
        tags: selectedTagFilter ? [selectedTagFilter] : [],
        color: opts?.color ?? 'paper',
        pinned: opts?.pinned ?? false,
        discreet: false,
        ephemeral: opts?.ephemeral ?? false,
        isDaily: false,
        voiceMemos: [],
        images: [],
        versions: [],
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };
      setNotes((prev) => [created, ...prev]);
      void saveBaliseNote(created);
      if (opts?.openInNotes !== false) {
        setSelectedNoteId(created.id);
        setMobileEditorOpen(true);
        setActiveSectionId('notes');
      }
      return created;
    },
    [defaultNotebookId, selectedNotebookFilter, selectedTagFilter, setActiveSectionId],
  );

  // Ensure a daily note exists for a given YYYY-MM-DD stamp
  const ensureDailyNote = useCallback(
    (stamp: string): BaliseNote => {
      const existing = notes.find((n) => n.isDaily && n.dailyDate === stamp && n.status !== 'trashed');
      if (existing) return existing;
      const now = Date.now();
      const fresh: BaliseNote = {
        id: `daily-${stamp}`,
        title: formatDailyTitle(stamp),
        content: '',
        checklist: [],
        notebookId: defaultNotebookId,
        tags: ['journal'],
        color: 'paper',
        pinned: false,
        discreet: false,
        ephemeral: false,
        isDaily: true,
        dailyDate: stamp,
        voiceMemos: [],
        images: [],
        versions: [],
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };
      setNotes((prev) => [fresh, ...prev]);
      void saveBaliseNote(fresh);
      return fresh;
    },
    [notes, defaultNotebookId],
  );

  // Create today's daily note lazily when visiting "daily" section
  const activeDailyNote = useMemo(() => {
    return notes.find((n) => n.isDaily && n.dailyDate === dailyDate && n.status !== 'trashed') ?? null;
  }, [notes, dailyDate]);

  useEffect(() => {
    if (!loading && currentSection === 'daily' && !activeDailyNote) {
      ensureDailyNote(dailyDate);
    }
  }, [loading, currentSection, activeDailyNote, dailyDate, ensureDailyNote]);

  // Handle pending launch actions (CommandPalette quickActions or Recent items)
  useEffect(() => {
    if (loading || !pendingLaunchMeta) return;
    const action = pendingLaunchMeta.quickAction;
    const targetNoteId = pendingLaunchMeta.noteId;

    if (typeof targetNoteId === 'string') {
      const exists = notes.find((n) => n.id === targetNoteId);
      if (exists) {
        if (exists.isDaily && exists.dailyDate) {
          setDailyDate(exists.dailyDate);
          setActiveSectionId('daily');
        } else {
          setSelectedNoteId(exists.id);
          setMobileEditorOpen(true);
          setActiveSectionId('notes');
        }
      }
      clearPendingLaunchMeta();
      return;
    }

    if (action === 'balise:new-note') {
      createNote({ openInNotes: true });
      clearPendingLaunchMeta();
    } else if (action === 'balise:daily') {
      setDailyDate(getTodayStamp());
      setActiveSectionId('daily');
      clearPendingLaunchMeta();
    } else if (action === 'balise:postit') {
      setActiveSectionId('postits');
      clearPendingLaunchMeta();
    } else if (action === 'balise:voice') {
      const created = createNote({
        title: `Mémo vocal · ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
        openInNotes: true,
      });
      setSelectedNoteId(created.id);
      setVoiceStartTrigger((t) => t + 1);
      clearPendingLaunchMeta();
    }
  }, [
    loading,
    pendingLaunchMeta,
    notes,
    createNote,
    setActiveSectionId,
    clearPendingLaunchMeta,
  ]);

  // Record opened note in Skouar recents
  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId],
  );

  useEffect(() => {
    if (!selectedNote || selectedNote.status !== 'active' || !selectedNote.title.trim()) return;
    void recordRecent({
      id: `balise-${selectedNote.id}`,
      appId: 'balise',
      title: selectedNote.title,
      subtitle: selectedNote.isDaily ? 'Journal du jour' : 'Note Balise',
      meta: { noteId: selectedNote.id },
    });
  }, [selectedNote?.id, selectedNote?.title, selectedNote?.status, selectedNote?.isDaily, recordRecent]);

  // Derived data for filters
  const activeRegularNotes = useMemo(
    () =>
      notes
        .filter((n) => n.status === 'active' && !n.isDaily)
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt),
    [notes],
  );

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of activeRegularNotes) {
      for (const t of n.tags) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [activeRegularNotes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeRegularNotes.filter((n) => {
      if (selectedNotebookFilter !== 'all' && n.notebookId !== selectedNotebookFilter) return false;
      if (selectedTagFilter && !n.tags.includes(selectedTagFilter)) return false;
      if (quickFilter === 'pinned' && !n.pinned) return false;
      if (quickFilter === 'voice' && n.voiceMemos.length === 0) return false;
      if (quickFilter === 'discreet' && !n.discreet) return false;
      if (quickFilter === 'ephemeral' && !n.ephemeral) return false;
      if (!q) return true;
      const inTitle = n.title.toLowerCase().includes(q);
      const inTags = n.tags.some((t) => t.toLowerCase().includes(q));
      const inContent = !n.discreet && n.content.toLowerCase().includes(q);
      const inChecklist =
        !n.discreet && n.checklist.some((c) => c.text.toLowerCase().includes(q));
      return inTitle || inTags || inContent || inChecklist;
    });
  }, [
    activeRegularNotes,
    selectedNotebookFilter,
    selectedTagFilter,
    quickFilter,
    searchQuery,
  ]);

  const pastDailyEntries = useMemo(() => {
    return notes
      .filter(
        (n) =>
          n.isDaily &&
          n.status !== 'trashed' &&
          (n.content.trim().length > 0 ||
            n.checklist.length > 0 ||
            n.voiceMemos.length > 0 ||
            n.images.length > 0),
      )
      .sort((a, b) => (b.dailyDate ?? '').localeCompare(a.dailyDate ?? ''));
  }, [notes]);

  const archivedNotes = useMemo(
    () => notes.filter((n) => n.status === 'archived').sort((a, b) => b.updatedAt - a.updatedAt),
    [notes],
  );

  const trashedNotes = useMemo(
    () => notes.filter((n) => n.status === 'trashed').sort((a, b) => b.updatedAt - a.updatedAt),
    [notes],
  );

  const handleArchiveToggle = useCallback(
    (note: BaliseNote) => {
      const nextStatus = note.status === 'archived' ? 'active' : 'archived';
      updateNoteById(note.id, (prev) => ({
        ...prev,
        status: nextStatus,
        pinned: nextStatus === 'archived' ? false : prev.pinned,
      }));
      if (postItModalId === note.id) setPostItModalId(null);
      notify(
        nextStatus === 'archived' ? 'Note archivée.' : 'Note remise dans vos notes actives.',
        'info',
      );
    },
    [updateNoteById, postItModalId, notify],
  );

  const handleTrashNote = useCallback(
    (note: BaliseNote) => {
      updateNoteById(note.id, (prev) => ({ ...prev, status: 'trashed', pinned: false }));
      if (selectedNoteId === note.id) {
        setSelectedNoteId(null);
        setMobileEditorOpen(false);
      }
      if (postItModalId === note.id) setPostItModalId(null);
      notify('Note déplacée dans la corbeille.', 'info');
    },
    [updateNoteById, selectedNoteId, postItModalId, notify],
  );

  const handleRestoreNote = useCallback(
    (note: BaliseNote) => {
      updateNoteById(note.id, (prev) => ({ ...prev, status: 'active' }));
      notify('Note restaurée.', 'success');
    },
    [updateNoteById, notify],
  );

  const handleDeleteForever = useCallback(
    (note: BaliseNote) => {
      pendingSavesRef.current.delete(note.id);
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      void deleteBaliseNote(note.id);
      if (selectedNoteId === note.id) setSelectedNoteId(null);
      notify('Note supprimée définitivement.', 'info');
    },
    [selectedNoteId, notify],
  );

  const handleEmptyTrash = useCallback(() => {
    const toRemove = notes.filter((n) => n.status === 'trashed');
    toRemove.forEach((n) => {
      pendingSavesRef.current.delete(n.id);
      void deleteBaliseNote(n.id);
    });
    setNotes((prev) => prev.filter((n) => n.status !== 'trashed'));
    setConfirmEmptyTrash(false);
    notify('Corbeille vidée.', 'info');
  }, [notes, notify]);

  const handleSendToPlume = useCallback(
    (note: BaliseNote) => {
      const md = exportNoteAsMarkdown(note);
      const safeName = `${(note.title || 'note-balise').replace(/[^\w\s-]/g, '').trim() || 'note-balise'}.md`;
      const file = new File([md], safeName, { type: 'text/markdown;charset=utf-8' });
      sendToAppInbox({
        sourceAppId: 'balise',
        targetAppId: 'plume',
        file,
        name: safeName,
        note: `Depuis Balise : ${note.title || 'Sans titre'}`,
      });
      notify('Note envoyée dans la boîte de réception de Plume.', 'success');
      openApp('plume', '__inbox');
    },
    [notify, openApp],
  );

  const handleSelectLinkedNote = useCallback(
    (targetId: string) => {
      const target = notes.find((n) => n.id === targetId);
      if (!target) return;
      setPostItModalId(null);
      if (target.isDaily && target.dailyDate) {
        setDailyDate(target.dailyDate);
        setActiveSectionId('daily');
      } else {
        setSelectedNoteId(target.id);
        setMobileEditorOpen(true);
        setActiveSectionId('notes');
      }
    },
    [notes, setActiveSectionId],
  );

  const handleCreateLinkedNote = useCallback(
    (title: string) => {
      const created = createNote({ title, openInNotes: true });
      setPostItModalId(null);
      setSelectedNoteId(created.id);
      notify(`Note « ${title} » créée et reliée.`, 'success');
    },
    [createNote, notify],
  );

  const handleAddNotebook = () => {
    const clean = newNotebookName.trim();
    if (!clean) {
      setAddingNotebook(false);
      return;
    }
    const created: BaliseNotebook = {
      id: makeBaliseId('nb'),
      name: clean,
      color: NOTEBOOK_PALETTE[notebooks.length % NOTEBOOK_PALETTE.length],
      createdAt: Date.now(),
    };
    setNotebooks((prev) => [...prev, created]);
    void saveBaliseNotebook(created);
    setNewNotebookName('');
    setAddingNotebook(false);
    setSelectedNotebookFilter(created.id);
    notify(`Carnet « ${clean} » créé.`, 'success');
  };

  const handleDeleteNotebook = (nb: BaliseNotebook) => {
    if (notebooks.length <= 1) return;
    const fallbackId = notebooks.find((item) => item.id !== nb.id)?.id ?? 'nb-perso';
    setNotes((prev) =>
      prev.map((n) => {
        if (n.notebookId !== nb.id) return n;
        const moved = { ...n, notebookId: fallbackId };
        void saveBaliseNote(moved);
        return moved;
      }),
    );
    setNotebooks((prev) => prev.filter((item) => item.id !== nb.id));
    void deleteBaliseNotebook(nb.id);
    if (selectedNotebookFilter === nb.id) setSelectedNotebookFilter('all');
    notify(`Carnet « ${nb.name} » supprimé (ses notes ont été conservées).`, 'info');
  };

  const handleImportFile = async (file: File) => {
    try {
      const raw = await file.text();
      const imported = parseImportedMarkdownNote(raw, file.name, defaultNotebookId);
      setNotes((prev) => [imported, ...prev]);
      void saveBaliseNote(imported);
      setSelectedNoteId(imported.id);
      setMobileEditorOpen(true);
      setActiveSectionId('notes');
      notify(`« ${imported.title} » importée dans Balise.`, 'success');
    } catch {
      notify('Impossible de lire ce fichier texte ou Markdown.', 'error');
    }
  };

  const handleImportInputChange = (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (file) void handleImportFile(file);
  };

  const inboxItems = getInboxForApp('balise');

  const postItModalNote = useMemo(
    () => (postItModalId ? notes.find((n) => n.id === postItModalId) ?? null : null),
    [notes, postItModalId],
  );

  const todayStamp = getTodayStamp();
  const totalVoiceCount = useMemo(
    () => notes.reduce((sum, n) => sum + (n.status !== 'trashed' ? n.voiceMemos.length : 0), 0),
    [notes],
  );

  return (
    <AppShell
      app={app}
      newLabel="Nouvelle note"
      importLabel="Importer .md / .txt"
      onNewAction={() => createNote({ openInNotes: true })}
      onImportAction={() => importInputRef.current?.click()}
      headerActions={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const created = createNote({
                title: `Mémo vocal · ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
                openInNotes: true,
              });
              setSelectedNoteId(created.id);
              setVoiceStartTrigger((t) => t + 1);
            }}
            title="Nouvelle note avec mémo vocal"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5 text-[#4A6B7C]" />
            <span className="hidden sm:inline">Vocal</span>
          </button>
          <button
            type="button"
            onClick={() => createNote({ openInNotes: true })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4A6B7C] text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Note</span>
          </button>
        </div>
      }
      statusLine={
        <>
          <span>
            {activeRegularNotes.length} note{activeRegularNotes.length > 1 ? 's' : ''} ·{' '}
            {notebooks.length} carnet{notebooks.length > 1 ? 's' : ''} · {totalVoiceCount} mémo
            {totalVoiceCount > 1 ? 's' : ''} vocal{totalVoiceCount > 1 ? 's' : ''}
          </span>
          <span>100 % local & hors ligne</span>
        </>
      }
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".md,.markdown,.txt,text/plain,text/markdown"
        onChange={handleImportInputChange}
        className="hidden"
      />

      {loading ? (
        <div className="py-16 text-center text-xs text-[var(--sk-muted)]">
          Ouverture de vos carnets Balise…
        </div>
      ) : currentSection === '__inbox' ? (
        /* Exchange Bus Inbox */
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--sk-ink)]">
              Fichiers reçus dans Balise ({inboxItems.length})
            </h2>
          </div>
          {inboxItems.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-[var(--sk-border-strong)] text-center space-y-2">
              <Inbox className="w-6 h-6 mx-auto text-[var(--sk-muted)]" />
              <p className="text-sm text-[var(--sk-muted)]">
                Aucun fichier en attente dans la boîte de réception.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {inboxItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--sk-ink)] truncate">{item.name}</p>
                    {item.note && (
                      <p className="text-xs text-[var(--sk-muted)] truncate">{item.note}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const consumed = consumeInboxItem('balise', item.id);
                      if (!consumed) return;
                      const file = new File([consumed.blob], consumed.name, {
                        type: consumed.mimeType,
                      });
                      void handleImportFile(file);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#4A6B7C] text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Importer comme note
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : currentSection === 'notes' ? (
        /* SECTION 1: TOUTES LES NOTES (Notesnook / Joplin-clean 3-zone) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[calc(100vh-10.5rem)]">
          {/* Left column: Notebooks, quick filters, tags & searchable list */}
          <div
            className={`lg:col-span-5 xl:col-span-4 flex flex-col gap-3 min-w-0 ${
              mobileEditorOpen ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {/* Search box */}
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--sk-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une note ou un #tag…"
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] text-sm text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)] focus:outline-none focus:border-[#4A6B7C]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Notebooks strip */}
            <div className="p-3 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                  Carnets
                </span>
                <button
                  type="button"
                  onClick={() => setAddingNotebook((a) => !a)}
                  title="Créer un carnet"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4A6B7C] dark:text-[#9FC1D3] hover:underline cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Nouveau</span>
                </button>
              </div>

              {addingNotebook && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newNotebookName}
                    onChange={(e) => setNewNotebookName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddNotebook();
                      if (e.key === 'Escape') setAddingNotebook(false);
                    }}
                    placeholder="Nom du carnet…"
                    autoFocus
                    className="flex-1 px-2.5 py-1 rounded-lg border border-[var(--sk-border-strong)] bg-[var(--sk-bg)] text-xs text-[var(--sk-ink)] focus:outline-none focus:border-[#4A6B7C]"
                  />
                  <button
                    type="button"
                    onClick={handleAddNotebook}
                    className="px-2.5 py-1 rounded-lg bg-[#4A6B7C] text-white text-xs font-medium cursor-pointer"
                  >
                    Créer
                  </button>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNotebookFilter('all');
                    setSelectedTagFilter(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    selectedNotebookFilter === 'all' && !selectedTagFilter
                      ? 'bg-[#4A6B7C] text-white'
                      : 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] hover:bg-[var(--sk-border)]'
                  }`}
                >
                  <span>Tous</span>
                  <span className="opacity-75 font-mono-tabular">{activeRegularNotes.length}</span>
                </button>

                {notebooks.map((nb) => {
                  const count = activeRegularNotes.filter((n) => n.notebookId === nb.id).length;
                  const active = selectedNotebookFilter === nb.id;
                  return (
                    <div
                      key={nb.id}
                      className={`group inline-flex items-center rounded-lg text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#4A6B7C] text-white'
                          : 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] hover:bg-[var(--sk-border)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedNotebookFilter(active ? 'all' : nb.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 cursor-pointer"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: active ? '#ffffff' : nb.color }}
                        />
                        <span>{nb.name}</span>
                        <span className="opacity-70 font-mono-tabular">{count}</span>
                      </button>
                      {notebooks.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteNotebook(nb)}
                          title={`Supprimer le carnet ${nb.name}`}
                          aria-label={`Supprimer le carnet ${nb.name}`}
                          className="pr-1.5 opacity-0 group-hover:opacity-80 hover:opacity-100 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Quick filter row */}
              <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-[var(--sk-border)]/70">
                {(
                  [
                    { id: 'all', label: 'Tout' },
                    { id: 'pinned', label: 'Épinglées' },
                    { id: 'voice', label: 'Vocaux' },
                    { id: 'discreet', label: 'Discrètes' },
                    { id: 'ephemeral', label: 'Éphémères' },
                  ] as const
                ).map((qf) => (
                  <button
                    key={qf.id}
                    type="button"
                    onClick={() => setQuickFilter(qf.id)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      quickFilter === qf.id
                        ? 'bg-[var(--sk-ink)] text-[var(--sk-surface)]'
                        : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                    }`}
                  >
                    {qf.label}
                  </button>
                ))}
              </div>

              {/* Tags row if any */}
              {allTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-[var(--sk-border)]/70">
                  <Hash className="w-3 h-3 text-[var(--sk-muted)] mr-0.5" />
                  {allTags.slice(0, 12).map(([tag, count]) => {
                    const active = selectedTagFilter === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedTagFilter(active ? null : tag)}
                        className={`px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#4A6B7C] text-white font-medium'
                            : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                        }`}
                      >
                        #{tag} ({count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Notes List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
              {filteredNotes.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-[var(--sk-border-strong)] text-center space-y-2.5">
                  <p className="text-sm font-medium text-[var(--sk-ink)]">
                    Aucune note trouvée
                  </p>
                  <p className="text-xs text-[var(--sk-muted)]">
                    Ajustez vos filtres ou créez une nouvelle note en un clic.
                  </p>
                  <button
                    type="button"
                    onClick={() => createNote({ openInNotes: true })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4A6B7C] text-white text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nouvelle note</span>
                  </button>
                </div>
              ) : (
                filteredNotes.map((n) => {
                  const isSelected = n.id === selectedNoteId;
                  const meta = NOTE_COLOR_META[n.color] ?? NOTE_COLOR_META.paper;
                  const nb = notebooks.find((item) => item.id === n.notebookId);
                  const checkedCount = n.checklist.filter((c) => c.done).length;

                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setSelectedNoteId(n.id);
                        setMobileEditorOpen(true);
                      }}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer relative overflow-hidden ${
                        isSelected
                          ? 'border-[#4A6B7C] bg-[var(--sk-surface)] shadow-xs ring-1 ring-[#4A6B7C]/30'
                          : 'border-[var(--sk-border)] bg-[var(--sk-surface)]/80 hover:border-[var(--sk-border-strong)]'
                      }`}
                    >
                      {n.color !== 'paper' && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-0 bottom-0 w-1.5"
                          style={{ backgroundColor: meta.swatch }}
                        />
                      )}
                      <div className={n.color !== 'paper' ? 'pl-2' : ''}>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[var(--sk-ink)] truncate">
                            {n.title || 'Sans titre'}
                          </h3>
                          <div className="flex items-center gap-1 shrink-0 text-[var(--sk-muted)]">
                            {n.pinned && <Pin className="w-3.5 h-3.5 text-[#4A6B7C]" />}
                            {n.discreet && <EyeOff className="w-3.5 h-3.5 text-amber-600" />}
                            {n.ephemeral && <Clock className="w-3.5 h-3.5" />}
                          </div>
                        </div>

                        {n.discreet ? (
                          <p className="mt-1 text-xs italic text-[var(--sk-muted)]">
                            Contenu masqué (note discrète)
                          </p>
                        ) : (
                          <p className="mt-1 text-xs text-[var(--sk-muted)] line-clamp-2 leading-relaxed">
                            {n.content.trim() ||
                              (n.checklist.length > 0
                                ? n.checklist.map((c) => c.text).join(' · ')
                                : 'Note vide…')}
                          </p>
                        )}

                        <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[var(--sk-muted)]">
                          <div className="flex items-center gap-2 min-w-0">
                            {nb && (
                              <span className="inline-flex items-center gap-1 truncate max-w-[100px]">
                                <Folder className="w-3 h-3 shrink-0" />
                                <span className="truncate">{nb.name}</span>
                              </span>
                            )}
                            {n.checklist.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 font-mono-tabular">
                                <CheckSquare className="w-3 h-3" />
                                {checkedCount}/{n.checklist.length}
                              </span>
                            )}
                            {n.voiceMemos.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 font-mono-tabular text-[#4A6B7C] dark:text-[#9FC1D3]">
                                <Mic className="w-3 h-3" />
                                {n.voiceMemos.length}
                              </span>
                            )}
                            {n.images.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 font-mono-tabular">
                                <ImageIcon className="w-3 h-3" />
                                {n.images.length}
                              </span>
                            )}
                          </div>
                          <span className="shrink-0">
                            {new Date(n.updatedAt).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right column: Calm Note Editor */}
          <div
            className={`lg:col-span-7 xl:col-span-8 min-w-0 ${
              mobileEditorOpen ? 'block' : 'hidden lg:block'
            }`}
          >
            {selectedNote && selectedNote.status !== 'trashed' ? (
              <NoteEditorPane
                note={selectedNote}
                notebooks={notebooks}
                allNotes={notes}
                onChangeNote={(updater) => updateNoteById(selectedNote.id, updater)}
                onSelectNote={handleSelectLinkedNote}
                onCreateLinkedNote={handleCreateLinkedNote}
                onSendToPlume={handleSendToPlume}
                onArchiveToggle={handleArchiveToggle}
                onTrashNote={handleTrashNote}
                onNotify={notify}
                voiceStartTrigger={voiceStartTrigger}
                onMobileBack={() => setMobileEditorOpen(false)}
              />
            ) : (
              <div className="h-full min-h-[420px] rounded-2xl border border-dashed border-[var(--sk-border-strong)] flex flex-col items-center justify-center p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[var(--sk-surface-muted)] flex items-center justify-center text-[var(--sk-muted)]">
                  <FileText className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--sk-ink)]">
                    Sélectionnez une note ou créez-en une nouvelle
                  </p>
                  <p className="text-xs text-[var(--sk-muted)] max-w-sm">
                    Vos notes, listes à cocher, images et mémos vocaux restent enregistrés localement sur cet appareil.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => createNote({ openInNotes: true })}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A6B7C] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nouvelle note</span>
                </button>
              </div>
            )}
          </div>
        </div>
      ) : currentSection === 'daily' ? (
        /* SECTION 2: JOURNAL DU JOUR (Logseq-inspired dated open note) */
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 xl:col-span-9 space-y-3">
            {/* Date Navigator */}
            <div className="p-3 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDailyDate((d) => shiftDateStamp(d, -1))}
                  title="Jour précédent"
                  aria-label="Jour précédent"
                  className="w-9 h-9 rounded-xl border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDailyDate(todayStamp)}
                  className={`px-3 h-9 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    dailyDate === todayStamp
                      ? 'bg-[#4A6B7C] text-white'
                      : 'border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                  }`}
                >
                  Aujourd’hui
                </button>
                <button
                  type="button"
                  onClick={() => setDailyDate((d) => shiftDateStamp(d, 1))}
                  title="Jour suivant"
                  aria-label="Jour suivant"
                  className="w-9 h-9 rounded-xl border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#4A6B7C]" />
                <input
                  type="date"
                  aria-label="Choisir une date du journal"
                  value={dailyDate}
                  onChange={(e) => {
                    if (e.target.value) setDailyDate(e.target.value);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs font-mono-tabular text-[var(--sk-ink)] focus:outline-none focus:border-[#4A6B7C]"
                />
              </div>
            </div>

            {activeDailyNote && (
              <NoteEditorPane
                note={activeDailyNote}
                notebooks={notebooks}
                allNotes={notes}
                onChangeNote={(updater) => updateNoteById(activeDailyNote.id, updater)}
                onSelectNote={handleSelectLinkedNote}
                onCreateLinkedNote={handleCreateLinkedNote}
                onSendToPlume={handleSendToPlume}
                onArchiveToggle={handleArchiveToggle}
                onTrashNote={handleTrashNote}
                onNotify={notify}
              />
            )}
          </div>

          {/* Past daily entries rail */}
          <aside className="lg:col-span-4 xl:col-span-3 space-y-2.5">
            <div className="p-3.5 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                Jours récents ({pastDailyEntries.length})
              </p>
              {pastDailyEntries.length === 0 ? (
                <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                  Vos pages de journal remplies apparaîtront ici pour retrouver facilement vos notes passées.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-[480px] overflow-y-auto">
                  {pastDailyEntries.map((entry) => {
                    const active = entry.dailyDate === dailyDate;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => entry.dailyDate && setDailyDate(entry.dailyDate)}
                        className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#4A6B7C] bg-[#4A6B7C]/10'
                            : 'border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)]'
                        }`}
                      >
                        <p className="text-xs font-semibold text-[var(--sk-ink)] truncate">
                          {entry.title}
                        </p>
                        <p className="text-[11px] text-[var(--sk-muted)] truncate mt-0.5">
                          {entry.discreet
                            ? 'Contenu masqué'
                            : entry.content.trim() ||
                              `${entry.checklist.length} tâche(s) · ${entry.voiceMemos.length} vocal(s)`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      ) : currentSection === 'postits' ? (
        /* SECTION 3: MUR DE POST-IT */
        <>
          <PostItBoardView
            notes={notes}
            notebooks={notebooks}
            defaultNotebookId={defaultNotebookId}
            onCreatePostIt={(draft) => {
              createNote({
                ...draft,
                openInNotes: false,
              });
              notify('Post-it collé sur le mur.', 'success');
            }}
            onUpdateNote={updateNoteById}
            onOpenNoteModal={(noteId) => setPostItModalId(noteId)}
            onArchiveNote={handleArchiveToggle}
          />

          {/* Full Note Editor Modal when clicking a Post-it */}
          {postItModalNote && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Édition de ${postItModalNote.title || 'Post-it'}`}
              onClick={() => setPostItModalId(null)}
              className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 md:p-6"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-3xl h-[86vh] flex flex-col relative"
              >
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90">
                    <StickyNote className="w-3.5 h-3.5" />
                    <span>Édition du Post-it</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPostItModalId(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Fermer</span>
                  </button>
                </div>
                <div className="flex-1 min-h-0">
                  <NoteEditorPane
                    note={postItModalNote}
                    notebooks={notebooks}
                    allNotes={notes}
                    onChangeNote={(updater) => updateNoteById(postItModalNote.id, updater)}
                    onSelectNote={handleSelectLinkedNote}
                    onCreateLinkedNote={handleCreateLinkedNote}
                    onSendToPlume={handleSendToPlume}
                    onArchiveToggle={handleArchiveToggle}
                    onTrashNote={handleTrashNote}
                    onNotify={notify}
                  />
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        /* SECTION 4: ARCHIVES & CORBEILLE */
        <div className="max-w-4xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-1">
              <button
                type="button"
                onClick={() => {
                  setArchiveTab('archived');
                  setConfirmEmptyTrash(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  archiveTab === 'archived'
                    ? 'bg-[#4A6B7C] text-white'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archives ({archivedNotes.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setArchiveTab('trashed')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  archiveTab === 'trashed'
                    ? 'bg-red-600 text-white'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Corbeille ({trashedNotes.length})</span>
              </button>
            </div>

            {archiveTab === 'trashed' && trashedNotes.length > 0 && (
              <div className="flex items-center gap-2">
                {confirmEmptyTrash ? (
                  <>
                    <span className="text-xs text-red-600 dark:text-red-400 font-medium">
                      Supprimer définitivement {trashedNotes.length} note(s) ?
                    </span>
                    <button
                      type="button"
                      onClick={handleEmptyTrash}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmEmptyTrash(false)}
                      className="px-3 py-1.5 rounded-lg border border-[var(--sk-border)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
                    >
                      Annuler
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyTrash(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-medium cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Vider la corbeille</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {archiveTab === 'archived' ? (
            archivedNotes.length === 0 ? (
              <div className="py-16 rounded-2xl border border-dashed border-[var(--sk-border-strong)] text-center space-y-1.5">
                <p className="text-sm font-medium text-[var(--sk-ink)]">
                  Aucune note archivée
                </p>
                <p className="text-xs text-[var(--sk-muted)]">
                  Les notes archivées manuellement ou les notes éphémères après 7 jours sont conservées ici.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {archivedNotes.map((n) => (
                  <div
                    key={n.id}
                    className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-col justify-between gap-3"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--sk-ink)] truncate">
                        {n.title || 'Sans titre'}
                      </h3>
                      <p className="mt-1 text-xs text-[var(--sk-muted)] line-clamp-2">
                        {n.discreet ? 'Note discrète (masquée)' : n.content || '(sans texte)'}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--sk-border)]">
                      <span className="text-[11px] text-[var(--sk-muted)]">
                        {new Date(n.updatedAt).toLocaleDateString('fr-FR')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRestoreNote(n)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Désarchiver</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTrashNote(n)}
                          aria-label="Mettre à la corbeille"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : trashedNotes.length === 0 ? (
            <div className="py-16 rounded-2xl border border-dashed border-[var(--sk-border-strong)] text-center space-y-1.5">
              <p className="text-sm font-medium text-[var(--sk-ink)]">La corbeille est vide</p>
              <p className="text-xs text-[var(--sk-muted)]">
                Les notes supprimées restent ici tant que vous ne les effacez pas définitivement.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {trashedNotes.map((n) => (
                <div
                  key={n.id}
                  className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-col justify-between gap-3"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--sk-ink)] truncate">
                      {n.title || 'Sans titre'}
                    </h3>
                    <p className="mt-1 text-xs text-[var(--sk-muted)] line-clamp-2">
                      {n.discreet ? 'Note discrète (masquée)' : n.content || '(sans texte)'}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--sk-border)]">
                    <span className="text-[11px] text-[var(--sk-muted)]">
                      {new Date(n.updatedAt).toLocaleDateString('fr-FR')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRestoreNote(n)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#4A6B7C] text-white text-xs font-medium cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restaurer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteForever(n)}
                        title="Supprimer définitivement"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-medium cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Effacer</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
