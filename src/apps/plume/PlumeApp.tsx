import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Copy,
  Download,
  FileCode2,
  FileDown,
  FilePlus2,
  FileText,
  FolderOpen,
  PanelLeft,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { triggerBlobDownload } from '../../core/backup';
import { consumeInboxItem, sendToAppInbox } from '../../core/bus';
import { getAppById } from '../../core/registry';
import {
  countWordsFromHtml,
  countWordsFromText,
  estimateReadingMinutes,
  htmlToPlainText,
} from './analysis';
import {
  exportDocumentPdfBlob,
  exportNovelPdfBlob,
  exportStandaloneHtml,
  exportWordCompatibleDocBlob,
  htmlToMarkdown,
  importedTextToHtml,
  novelToMarkdown,
} from './exportEngine';
import {
  ChapterMetaStrip,
  NovelLoreManager,
  NovelOutlinePanel,
  NovelStatsView,
} from './NovelViews';
import { RichEditor } from './RichEditor';
import {
  createDocumentFromTemplate,
  createStarterNovel,
  deletePlumeDocument,
  DOCUMENT_TEMPLATES,
  loadPlumeWorkspace,
  makePlumeId,
  savePlumeDocument,
  savePlumeNovel,
  savePlumePrefs,
  type TemplateCategory,
} from './storage';
import type {
  PlumeChapter,
  PlumeDocument,
  PlumeLoreSheet,
  PlumeMode,
  PlumeNovel,
  PlumePageLayout,
  PlumeSnapshot,
} from './types';

function formatClockTime(ts: number | null): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function PlumeApp() {
  const app = getAppById('plume');
  const {
    activeSectionId,
    setActiveSectionId,
    openApp,
    recordRecent,
    dismissRecent,
    getInboxForApp,
    notify,
    pendingLaunchMeta,
    clearPendingLaunchMeta,
  } = useSuite();

  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<PlumeMode>('document');
  const [documents, setDocuments] = useState<PlumeDocument[]>([]);
  const [openTabIds, setOpenTabIds] = useState<string[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);

  const [novels, setNovels] = useState<PlumeNovel[]>([]);
  const [activeNovelId, setActiveNovelId] = useState<string | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);

  const [sessionGoal, setSessionGoal] = useState(500);
  const [sessionBaselineWords, setSessionBaselineWords] = useState<number | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [editorSyncCounter, setEditorSyncCounter] = useState(0);

  const [focusMode, setFocusMode] = useState(false);
  const [showNovelOutline, setShowNovelOutline] = useState(true);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [templateCategory, setTemplateCategory] = useState<TemplateCategory | 'all'>('all');
  const [showDocPicker, setShowDocPicker] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [livePageCount, setLivePageCount] = useState(1);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const ingestingInboxRef = useRef(false);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === activeDocId) ?? documents[0] ?? null,
    [documents, activeDocId],
  );

  const activeNovel = useMemo(
    () => novels.find((n) => n.id === activeNovelId) ?? novels[0] ?? null,
    [novels, activeNovelId],
  );

  const activeChapter = useMemo(() => {
    if (!activeNovel) return null;
    return (
      activeNovel.chapters.find((c) => c.id === activeChapterId) ??
      activeNovel.chapters[0] ??
      null
    );
  }, [activeNovel, activeChapterId]);

  // Initial load from IndexedDB
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ws = await loadPlumeWorkspace();
      if (cancelled) return;

      let docs = ws.documents;
      if (docs.length === 0) {
        const starter = createDocumentFromTemplate('blank');
        starter.title = 'Document 1';
        await savePlumeDocument(starter);
        docs = [starter];
      }

      let novs = ws.novels;
      if (novs.length === 0) {
        const starterNovel = createStarterNovel('Mon premier manuscrit');
        await savePlumeNovel(starterNovel);
        novs = [starterNovel];
      }

      setDocuments(docs);
      setOpenTabIds([docs[0].id]);
      setActiveDocId(docs[0].id);
      setNovels(novs);
      setActiveNovelId(novs[0].id);
      setActiveChapterId(novs[0].chapters[0]?.id ?? null);
      setSessionGoal(ws.prefs.sessionWordGoal);
      setLastSavedAt(docs[0].updatedAt);

      const initialTotal =
        docs.reduce((a, d) => a + countWordsFromHtml(d.html), 0) +
        novs.reduce(
          (a, n) => a + n.chapters.reduce((b, c) => b + countWordsFromHtml(c.html), 0),
          0,
        );
      setSessionBaselineWords(initialTotal);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Cleanup debounce timer
  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  // Sync sidebar section switches
  useEffect(() => {
    if (!activeSectionId) return;
    if (activeSectionId === 'documents') {
      setMode('document');
    } else if (
      activeSectionId === 'manuscript' ||
      activeSectionId === 'sheets' ||
      activeSectionId === 'stats'
    ) {
      setMode('novel');
    }
  }, [activeSectionId]);

  // Resume exact document or novel chapter from Launcher "Reprendre" strip
  useEffect(() => {
    if (loading || !pendingLaunchMeta) return;
    const launchMode = pendingLaunchMeta.mode;
    const docId = typeof pendingLaunchMeta.docId === 'string' ? pendingLaunchMeta.docId : null;
    const novelId = typeof pendingLaunchMeta.novelId === 'string' ? pendingLaunchMeta.novelId : null;
    const chapterId =
      typeof pendingLaunchMeta.chapterId === 'string' ? pendingLaunchMeta.chapterId : null;
    clearPendingLaunchMeta();

    if (launchMode === 'novel' && novelId) {
      const foundNov = novels.find((n) => n.id === novelId);
      if (foundNov) {
        setMode('novel');
        setActiveSectionId('manuscript');
        setActiveNovelId(foundNov.id);
        setActiveChapterId(chapterId ?? foundNov.chapters[0]?.id ?? null);
      }
    } else if (docId) {
      const foundDoc = documents.find((d) => d.id === docId);
      if (foundDoc) {
        setMode('document');
        setActiveSectionId('documents');
        setActiveDocId(foundDoc.id);
        setOpenTabIds((prev) => (prev.includes(foundDoc.id) ? prev : [...prev, foundDoc.id]));
      }
    }
  }, [clearPendingLaunchMeta, documents, loading, novels, pendingLaunchMeta, setActiveSectionId]);

  // Helper to create & open a document
  const openOrCreateDoc = useCallback(
    async (doc: PlumeDocument) => {
      await savePlumeDocument(doc);
      setDocuments((prev) => [doc, ...prev]);
      setOpenTabIds((prev) => (prev.includes(doc.id) ? prev : [...prev, doc.id]));
      setActiveDocId(doc.id);
      setMode('document');
      setActiveSectionId('documents');
      setLastSavedAt(doc.updatedAt);
    },
    [setActiveSectionId],
  );

  // Auto-ingest .md / .txt / .html files sent via Launcher Drop-to-Route
  const inboxItems = getInboxForApp('plume');
  useEffect(() => {
    if (loading || inboxItems.length === 0 || ingestingInboxRef.current) return;
    ingestingInboxRef.current = true;
    void (async () => {
      try {
        for (const item of inboxItems) {
          const consumed = consumeInboxItem('plume', item.id);
          if (!consumed) continue;
          const rawText = await consumed.blob.text();
          const html = importedTextToHtml(rawText, consumed.name);
          const fresh = createDocumentFromTemplate('blank');
          fresh.title = consumed.name.replace(/\.[^.]+$/, '') || 'Document importé';
          fresh.html = html;
          await openOrCreateDoc(fresh);
        }
      } finally {
        ingestingInboxRef.current = false;
      }
    })();
  }, [inboxItems, loading, openOrCreateDoc]);

  // Debounced auto-save for Document
  const scheduleSaveDoc = useCallback(
    (updated: PlumeDocument) => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        void savePlumeDocument(updated).then(() => {
          setLastSavedAt(updated.updatedAt);
          const wc = countWordsFromHtml(updated.html);
          void recordRecent({
            id: `plume-doc-${updated.id}`,
            appId: 'plume',
            title: updated.title || 'Document sans titre',
            subtitle: `Document · ${wc} mots`,
            meta: { mode: 'document', docId: updated.id },
          });
        });
      }, 420);
    },
    [recordRecent],
  );

  // Debounced auto-save for Novel
  const scheduleSaveNovel = useCallback(
    (updated: PlumeNovel, chapterTitle?: string, chapterId?: string) => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        void savePlumeNovel(updated).then(() => {
          setLastSavedAt(updated.updatedAt);
          void recordRecent({
            id: `plume-nov-${updated.id}`,
            appId: 'plume',
            title: updated.title || 'Manuscrit',
            subtitle: chapterTitle ? `Roman · ${chapterTitle}` : 'Mode Roman',
            meta: {
              mode: 'novel',
              novelId: updated.id,
              ...(chapterId ? { chapterId } : {}),
            },
          });
        });
      }, 420);
    },
    [recordRecent],
  );

  // Document mutations
  const updateActiveDoc = (patch: Partial<PlumeDocument>) => {
    if (!activeDoc) return;
    const updated: PlumeDocument = {
      ...activeDoc,
      ...patch,
      updatedAt: Date.now(),
    };
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    scheduleSaveDoc(updated);
  };

  const handleCreateFromTemplate = async (templateId: string) => {
    const fresh = createDocumentFromTemplate(templateId);
    await openOrCreateDoc(fresh);
    setShowTemplateModal(false);
    notify(`Nouveau document « ${fresh.title} » créé.`, 'success');
  };

  const handleDuplicateDoc = async (doc: PlumeDocument) => {
    const now = Date.now();
    const copy: PlumeDocument = {
      ...doc,
      id: makePlumeId('pdoc'),
      title: `${doc.title} (copie)`,
      snapshots: [],
      createdAt: now,
      updatedAt: now,
    };
    await openOrCreateDoc(copy);
    notify(`Copie « ${copy.title} » ouverte.`, 'success');
  };

  const handleDeleteDoc = async (doc: PlumeDocument) => {
    await deletePlumeDocument(doc.id);
    await dismissRecent(`plume-doc-${doc.id}`);
    const remaining = documents.filter((d) => d.id !== doc.id);
    if (remaining.length === 0) {
      const fresh = createDocumentFromTemplate('blank');
      fresh.title = 'Document 1';
      await savePlumeDocument(fresh);
      setDocuments([fresh]);
      setOpenTabIds([fresh.id]);
      setActiveDocId(fresh.id);
    } else {
      setDocuments(remaining);
      const nextTabs = openTabIds.filter((id) => id !== doc.id);
      setOpenTabIds(nextTabs.length > 0 ? nextTabs : [remaining[0].id]);
      if (activeDocId === doc.id) {
        setActiveDocId(nextTabs[0] ?? remaining[0].id);
      }
    }
    notify(`« ${doc.title} » supprimé.`, 'info');
  };

  const closeTab = (id: string) => {
    if (openTabIds.length <= 1) return;
    const next = openTabIds.filter((t) => t !== id);
    setOpenTabIds(next);
    if (activeDocId === id) {
      setActiveDocId(next[next.length - 1]);
    }
  };

  const handleImportTextFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const raw = await file.text();
      const html = importedTextToHtml(raw, file.name);
      const fresh = createDocumentFromTemplate('blank');
      fresh.title = file.name.replace(/\.[^.]+$/, '') || 'Document importé';
      fresh.html = html;
      await openOrCreateDoc(fresh);
      notify(`« ${file.name} » importé dans Plume.`, 'success');
    } catch {
      notify('Impossible de lire ce fichier texte.', 'error');
    }
  };

  // Novel mutations
  const updateActiveNovel = (
    patch: Partial<PlumeNovel>,
    chapterForRecent?: { title: string; id: string },
  ) => {
    if (!activeNovel) return;
    const updated: PlumeNovel = {
      ...activeNovel,
      ...patch,
      updatedAt: Date.now(),
    };
    setNovels((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    scheduleSaveNovel(updated, chapterForRecent?.title, chapterForRecent?.id);
  };

  const updateActiveChapter = (patch: Partial<PlumeChapter>) => {
    if (!activeNovel || !activeChapter) return;
    const nextChapters = activeNovel.chapters.map((ch) =>
      ch.id === activeChapter.id ? { ...ch, ...patch, updatedAt: Date.now() } : ch,
    );
    updateActiveNovel(
      { chapters: nextChapters },
      { title: patch.title ?? activeChapter.title, id: activeChapter.id },
    );
  };

  const handleCreateNovel = async () => {
    const fresh = createStarterNovel(`Manuscrit ${novels.length + 1}`);
    await savePlumeNovel(fresh);
    setNovels((prev) => [fresh, ...prev]);
    setActiveNovelId(fresh.id);
    setActiveChapterId(fresh.chapters[0]?.id ?? null);
    setMode('novel');
    setActiveSectionId('manuscript');
    notify(`Nouveau manuscrit « ${fresh.title} » créé.`, 'success');
  };

  const handleAddChapter = () => {
    if (!activeNovel) return;
    const num = activeNovel.chapters.length + 1;
    const lastPart = activeNovel.chapters[activeNovel.chapters.length - 1]?.partTitle ?? 'Partie I';
    const fresh: PlumeChapter = {
      id: makePlumeId('pch'),
      title: `Chapitre ${num}`,
      partTitle: lastPart,
      status: 'idea',
      summary: '',
      html: '<p></p>',
      snapshots: [],
      updatedAt: Date.now(),
    };
    updateActiveNovel({ chapters: [...activeNovel.chapters, fresh] }, { title: fresh.title, id: fresh.id });
    setActiveChapterId(fresh.id);
  };

  const handleMoveChapter = (index: number, delta: -1 | 1) => {
    if (!activeNovel) return;
    const target = index + delta;
    if (target < 0 || target >= activeNovel.chapters.length) return;
    const next = [...activeNovel.chapters];
    [next[index], next[target]] = [next[target], next[index]];
    updateActiveNovel({ chapters: next });
  };

  const handleDeleteChapter = (chapterId: string) => {
    if (!activeNovel || activeNovel.chapters.length <= 1) return;
    const next = activeNovel.chapters.filter((c) => c.id !== chapterId);
    updateActiveNovel({ chapters: next });
    if (activeChapterId === chapterId) {
      setActiveChapterId(next[0].id);
    }
  };

  // Snapshots handlers (shared for Document and Chapter)
  const handleCreateSnapshot = (label: string) => {
    if (mode === 'document' && activeDoc) {
      const snap: PlumeSnapshot = {
        id: makePlumeId('snap'),
        label,
        html: activeDoc.html,
        wordCount: countWordsFromHtml(activeDoc.html),
        createdAt: Date.now(),
      };
      updateActiveDoc({ snapshots: [snap, ...activeDoc.snapshots].slice(0, 20) });
      notify(`Instantané « ${label} » enregistré.`, 'success');
    } else if (mode === 'novel' && activeChapter) {
      const snap: PlumeSnapshot = {
        id: makePlumeId('snap'),
        label,
        html: activeChapter.html,
        wordCount: countWordsFromHtml(activeChapter.html),
        createdAt: Date.now(),
      };
      updateActiveChapter({ snapshots: [snap, ...activeChapter.snapshots].slice(0, 20) });
      notify(`Instantané « ${label} » enregistré.`, 'success');
    }
  };

  const handleRestoreSnapshot = (snap: PlumeSnapshot) => {
    if (mode === 'document' && activeDoc) {
      updateActiveDoc({ html: snap.html });
      setEditorSyncCounter((v) => v + 1);
      notify(`Version « ${snap.label} » restaurée.`, 'info');
    } else if (mode === 'novel' && activeChapter) {
      updateActiveChapter({ html: snap.html });
      setEditorSyncCounter((v) => v + 1);
      notify(`Version « ${snap.label} » restaurée.`, 'info');
    }
  };

  const handleDeleteSnapshot = (snapId: string) => {
    if (mode === 'document' && activeDoc) {
      updateActiveDoc({ snapshots: activeDoc.snapshots.filter((s) => s.id !== snapId) });
    } else if (mode === 'novel' && activeChapter) {
      updateActiveChapter({ snapshots: activeChapter.snapshots.filter((s) => s.id !== snapId) });
    }
  };

  // Exports
  const handleExport = async (
    kind: 'pdf' | 'send-marge' | 'doc' | 'md' | 'html' | 'book-pdf' | 'book-marge' | 'book-md',
  ) => {
    setShowExportMenu(false);
    setExporting(true);
    try {
      if (kind === 'book-pdf' || kind === 'book-marge' || kind === 'book-md') {
        if (!activeNovel) return;
        const safeName = (activeNovel.title || 'Manuscrit').replace(/[^\w\-À-ÿ ]+/g, '').trim();
        if (kind === 'book-md') {
          const md = novelToMarkdown(activeNovel);
          triggerBlobDownload(
            new Blob([md], { type: 'text/markdown;charset=utf-8' }),
            `${safeName}.md`,
          );
          notify('Manuscrit complet exporté en Markdown.', 'success');
        } else {
          const blob = await exportNovelPdfBlob(activeNovel);
          if (kind === 'book-marge') {
            sendToAppInbox({
              sourceAppId: 'plume',
              targetAppId: 'marge',
              file: blob,
              name: `${safeName}.pdf`,
              note: `Manuscrit compilé depuis Plume (${activeNovel.chapters.length} chapitres)`,
            });
            notify(`Livre « ${activeNovel.title} » envoyé vers Marge.`, 'success');
            openApp('marge');
          } else {
            triggerBlobDownload(blob, `${safeName}.pdf`);
            notify('PDF complet du livre téléchargé (page de titre + sommaire + chapitres).', 'success');
          }
        }
        return;
      }

      const title =
        mode === 'document' ? activeDoc?.title ?? 'Document' : activeChapter?.title ?? 'Chapitre';
      const html = mode === 'document' ? activeDoc?.html ?? '' : activeChapter?.html ?? '';
      const layout =
        mode === 'document'
          ? activeDoc?.layout
          : activeNovel?.layout;
      if (!layout) return;

      const safeBase = title.replace(/[^\w\-À-ÿ ]+/g, '').trim() || 'document';

      if (kind === 'pdf' || kind === 'send-marge') {
        const blob = await exportDocumentPdfBlob(title, html, layout);
        if (kind === 'send-marge') {
          sendToAppInbox({
            sourceAppId: 'plume',
            targetAppId: 'marge',
            file: blob,
            name: `${safeBase}.pdf`,
            note: 'Document PDF généré depuis Plume',
          });
          notify(`« ${title} » envoyé en PDF vers Marge.`, 'success');
          openApp('marge');
        } else {
          triggerBlobDownload(blob, `${safeBase}.pdf`);
          notify('Document exporté en PDF.', 'success');
        }
      } else if (kind === 'doc') {
        const blob = exportWordCompatibleDocBlob(title, html, layout);
        triggerBlobDownload(blob, `${safeBase}.doc`);
        notify('Fichier Word (.doc) téléchargé.', 'success');
      } else if (kind === 'md') {
        const md = `# ${title}\n\n${htmlToMarkdown(html)}\n`;
        triggerBlobDownload(
          new Blob([md], { type: 'text/markdown;charset=utf-8' }),
          `${safeBase}.md`,
        );
        notify('Document exporté en Markdown (.md).', 'success');
      } else if (kind === 'html') {
        const out = exportStandaloneHtml(title, html, layout);
        triggerBlobDownload(
          new Blob([out], { type: 'text/html;charset=utf-8' }),
          `${safeBase}.html`,
        );
        notify('Page HTML autonome téléchargée.', 'success');
      }
    } catch {
      notify('Impossible de finaliser cet export.', 'error');
    } finally {
      setExporting(false);
    }
  };

  // Current metrics for footer
  const currentHtml =
    mode === 'document' ? activeDoc?.html ?? '' : activeChapter?.html ?? '';
  const currentPlain = useMemo(() => htmlToPlainText(currentHtml), [currentHtml]);
  const currentWords = useMemo(() => countWordsFromText(currentPlain), [currentPlain]);
  const currentChars = currentPlain.replace(/\n/g, '').length;
  const readingMin = estimateReadingMinutes(currentWords);

  const totalWorkspaceWords = useMemo(() => {
    const docSum = documents.reduce((a, d) => a + countWordsFromHtml(d.html), 0);
    const novSum = novels.reduce(
      (a, n) => a + n.chapters.reduce((b, c) => b + countWordsFromHtml(c.html), 0),
      0,
    );
    return docSum + novSum;
  }, [documents, novels]);

  const sessionAdded =
    sessionBaselineWords !== null ? Math.max(0, totalWorkspaceWords - sessionBaselineWords) : 0;

  const updateSessionGoal = (nextGoal: number) => {
    setSessionGoal(nextGoal);
    void savePlumePrefs({ sessionWordGoal: nextGoal, lastMode: mode });
  };

  const handleChangeLore = (nextLore: PlumeLoreSheet[]) => {
    updateActiveNovel({ lore: nextLore });
  };

  const novelSubView =
    mode === 'novel' && activeSectionId === 'sheets'
      ? 'sheets'
      : mode === 'novel' && activeSectionId === 'stats'
        ? 'stats'
        : 'editor';

  const headerActions = (
    <div className="flex items-center gap-2 relative">
      {/* Explicit Mode Switcher: Document vs Roman */}
      <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs">
        <button
          type="button"
          onClick={() => {
            setMode('document');
            setActiveSectionId('documents');
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md font-medium transition-colors cursor-pointer ${
            mode === 'document'
              ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] font-semibold shadow-2xs'
              : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Document</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('novel');
            setActiveSectionId('manuscript');
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md font-medium transition-colors cursor-pointer ${
            mode === 'novel'
              ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] font-semibold shadow-2xs'
              : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
          }`}
        >
          <BookMarked className="w-3.5 h-3.5" />
          <span>Roman</span>
        </button>
      </div>

      {/* Unified Export Button */}
      <div className="relative">
        <button
          type="button"
          disabled={exporting}
          onClick={() => setShowExportMenu((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 h-8 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{exporting ? 'Export…' : 'Exporter'}</span>
        </button>

        {showExportMenu && (
          <>
            <div onClick={() => setShowExportMenu(false)} className="fixed inset-0 z-30" />
            <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-xl p-1.5 z-40 space-y-0.5 text-xs">
              {mode === 'novel' && activeNovel && (
                <>
                  <p className="px-3 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--sk-muted)]">
                    Livre complet ({activeNovel.chapters.length} ch.)
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleExport('book-pdf')}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-[var(--sk-accent)] shrink-0" />
                    <div>
                      <p className="font-semibold">Compiler le livre en PDF</p>
                      <p className="text-[11px] text-[var(--sk-muted)]">
                        Couverture, sommaire &amp; chapitres
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport('book-marge')}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-medium text-left cursor-pointer"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>Envoyer le livre PDF vers Marge</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport('book-md')}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
                  >
                    <FileCode2 className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                    <span>Manuscrit complet (.md)</span>
                  </button>
                  <div className="my-1 border-t border-[var(--sk-border)]" />
                  <p className="px-3 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--sk-muted)]">
                    Chapitre courant uniquement
                  </p>
                </>
              )}

              <button
                type="button"
                onClick={() => void handleExport('pdf')}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
              >
                <FileDown className="w-4 h-4 text-[var(--sk-accent)] shrink-0" />
                <span>PDF mis en page (.pdf)</span>
              </button>

              <button
                type="button"
                onClick={() => void handleExport('send-marge')}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-medium text-left cursor-pointer"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>Envoyer le PDF vers Marge</span>
              </button>

              <button
                type="button"
                onClick={() => void handleExport('doc')}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                <span>Compatible Word / LibreOffice (.doc)</span>
              </button>

              <button
                type="button"
                onClick={() => void handleExport('md')}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
              >
                <FileCode2 className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                <span>Markdown (.md)</span>
              </button>

              <button
                type="button"
                onClick={() => void handleExport('html')}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
              >
                <FileCode2 className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                <span>Page HTML autonome (.html)</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  const statusLine = (
    <>
      <span className="truncate">
        {livePageCount} page{livePageCount > 1 ? 's' : ''} ·{' '}
        {currentWords.toLocaleString('fr-FR')} mot{currentWords > 1 ? 's' : ''} ·{' '}
        {currentChars.toLocaleString('fr-FR')} car. · ~{readingMin} min de lecture
      </span>
      <span className="flex items-center gap-4 shrink-0">
        <span>
          Séance : +{sessionAdded} / {sessionGoal} mots
        </span>
        <span className="text-[var(--sk-accent)] font-medium">
          Enregistré à {formatClockTime(lastSavedAt)}
        </span>
      </span>
    </>
  );

  return (
    <AppShell
      app={app}
      contextTitle={
        mode === 'document'
          ? `Plume · ${activeDoc?.title || 'Document'}`
          : `Plume · ${activeNovel?.title || 'Roman'}`
      }
      headerActions={headerActions}
      onNewAction={() => setShowTemplateModal(true)}
      newLabel="Nouveau document"
      onImportAction={() => importInputRef.current?.click()}
      importLabel="Importer (.md, .txt, .html)"
      statusLine={statusLine}
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".md,.txt,.html,.htm,text/plain,text/markdown,text/html"
        className="hidden"
        onChange={(e) => {
          void handleImportTextFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {loading ? (
        <div className="py-20 text-center text-xs text-[var(--sk-muted)]">
          Ouverture de votre espace d’écriture local…
        </div>
      ) : mode === 'document' ? (
        <div className="flex flex-col h-[calc(100vh-8.5rem)] md:h-[calc(100vh-7rem)] -m-4 md:-m-8 bg-[var(--sk-bg)]">
          {/* Open Closable Document Tabs Bar */}
          {!focusMode && (
            <div className="px-3 py-1.5 min-h-10 border-b border-[var(--sk-border)] bg-[var(--sk-surface)]/75 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 min-w-0">
                {openTabIds.map((id) => {
                  const doc = documents.find((d) => d.id === id);
                  if (!doc) return null;
                  const active = doc.id === activeDoc?.id;
                  return (
                    <div
                      key={doc.id}
                      className={`group inline-flex items-center gap-1.5 pl-3 pr-1.5 h-7 rounded-md text-xs border transition-colors shrink-0 max-w-[200px] ${
                        active
                          ? 'bg-[var(--sk-surface)] border-[var(--sk-border-strong)] text-[var(--sk-ink)] font-semibold'
                          : 'bg-transparent border-transparent text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveDocId(doc.id)}
                        className="truncate cursor-pointer"
                      >
                        {doc.title || 'Sans titre'}
                      </button>
                      {openTabIds.length > 1 && (
                        <button
                          type="button"
                          onClick={() => closeTab(doc.id)}
                          aria-label={`Fermer l’onglet ${doc.title}`}
                          className="w-5 h-5 rounded flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setShowTemplateModal(true)}
                  title="Nouveau document (ou modèle)"
                  aria-label="Nouveau document"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowDocPicker(true)}
                className="inline-flex items-center gap-1.5 px-2.5 h-7 text-xs font-medium rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
                <span>Mes documents ({documents.length})</span>
              </button>
            </div>
          )}

          {activeDoc && (
            <RichEditor
              docKey={`doc-${activeDoc.id}-${editorSyncCounter}`}
              title={activeDoc.title}
              onChangeTitle={(next) => updateActiveDoc({ title: next })}
              html={activeDoc.html}
              onChangeHtml={(next) => updateActiveDoc({ html: next })}
              layout={activeDoc.layout}
              onChangeLayout={(patch: Partial<PlumePageLayout>) =>
                updateActiveDoc({ layout: { ...activeDoc.layout, ...patch } })
              }
              snapshots={activeDoc.snapshots}
              onCreateSnapshot={handleCreateSnapshot}
              onRestoreSnapshot={handleRestoreSnapshot}
              onDeleteSnapshot={handleDeleteSnapshot}
              focusMode={focusMode}
              onToggleFocusMode={() => setFocusMode((v) => !v)}
              onPageCountChange={setLivePageCount}
              onNotify={notify}
            />
          )}
        </div>
      ) : novelSubView === 'sheets' && activeNovel ? (
        <NovelLoreManager novel={activeNovel} onChangeLore={handleChangeLore} />
      ) : novelSubView === 'stats' && activeNovel ? (
        <NovelStatsView
          novel={activeNovel}
          sessionGoal={sessionGoal}
          sessionWordsAdded={sessionAdded}
          onChangeSessionGoal={updateSessionGoal}
          onJumpToChapter={(chId) => {
            setActiveChapterId(chId);
            setActiveSectionId('manuscript');
          }}
        />
      ) : (
        /* NOVEL EDITOR MODE */
        <div className="flex h-[calc(100vh-8.5rem)] md:h-[calc(100vh-7rem)] -m-4 md:-m-8 bg-[var(--sk-bg)] overflow-hidden">
          {!focusMode && showNovelOutline && activeNovel && activeChapter && (
            <div className="hidden md:flex">
              <NovelOutlinePanel
                novels={novels}
                activeNovel={activeNovel}
                activeChapterId={activeChapter.id}
                onSelectNovel={(id) => {
                  const found = novels.find((n) => n.id === id);
                  if (found) {
                    setActiveNovelId(found.id);
                    setActiveChapterId(found.chapters[0]?.id ?? null);
                  }
                }}
                onCreateNovel={() => void handleCreateNovel()}
                onUpdateNovel={(patch) => updateActiveNovel(patch)}
                onSelectChapter={(id) => setActiveChapterId(id)}
                onAddChapter={handleAddChapter}
                onMoveChapter={handleMoveChapter}
                onDeleteChapter={handleDeleteChapter}
              />
            </div>
          )}

          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {/* Compact Novel Chapter Strip (mobile selector + desktop outline toggle) */}
            {!focusMode && activeNovel && activeChapter && (
              <div className="px-3 h-10 border-b border-[var(--sk-border)] bg-[var(--sk-surface)]/75 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setShowNovelOutline((v) => !v)}
                    title={showNovelOutline ? 'Masquer le plan' : 'Afficher le plan'}
                    className="hidden md:flex w-7 h-7 rounded-md items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                  >
                    <PanelLeft className="w-3.5 h-3.5" />
                  </button>

                  <select
                    aria-label="Choisir un chapitre"
                    value={activeChapter.id}
                    onChange={(e) => setActiveChapterId(e.target.value)}
                    className="md:hidden h-7 px-2 text-xs font-semibold rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] max-w-[200px]"
                  >
                    {activeNovel.chapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>

                  <span className="hidden md:inline text-xs text-[var(--sk-muted)] truncate">
                    {activeNovel.title} ·{' '}
                    <strong className="text-[var(--sk-ink)]">{activeChapter.title}</strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleAddChapter}
                  className="inline-flex items-center gap-1 px-2.5 h-7 text-xs font-medium rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nouveau chapitre</span>
                </button>
              </div>
            )}

            {activeNovel && activeChapter && (
              <RichEditor
                docKey={`ch-${activeNovel.id}-${activeChapter.id}-${editorSyncCounter}`}
                title={activeChapter.title}
                onChangeTitle={(next) => updateActiveChapter({ title: next })}
                html={activeChapter.html}
                onChangeHtml={(next) => updateActiveChapter({ html: next })}
                layout={activeNovel.layout}
                onChangeLayout={(patch: Partial<PlumePageLayout>) =>
                  updateActiveNovel({ layout: { ...activeNovel.layout, ...patch } })
                }
                snapshots={activeChapter.snapshots}
                onCreateSnapshot={handleCreateSnapshot}
                onRestoreSnapshot={handleRestoreSnapshot}
                onDeleteSnapshot={handleDeleteSnapshot}
                loreSheets={activeNovel.lore}
                onQuickAddLore={() => setActiveSectionId('sheets')}
                subtitleSlot={
                  <ChapterMetaStrip chapter={activeChapter} onChange={updateActiveChapter} />
                }
                focusMode={focusMode}
                onToggleFocusMode={() => setFocusMode((v) => !v)}
                onPageCountChange={setLivePageCount}
                onNotify={notify}
              />
            )}
          </div>
        </div>
      )}

      {/* Templates Modal */}
      {showTemplateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choisir un modèle de document"
          onClick={() => setShowTemplateModal(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-2xl w-full max-h-[85vh] flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
          >
            <div className="px-5 h-14 border-b border-[var(--sk-border)] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <FilePlus2 className="w-4 h-4 text-[var(--sk-accent)]" />
                <h2 className="text-sm font-semibold">
                  Nouveau document depuis un modèle ({DOCUMENT_TEMPLATES.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-2.5 border-b border-[var(--sk-border)] bg-[var(--sk-bg)]/50 flex flex-wrap items-center gap-1.5 shrink-0">
              {(
                [
                  { id: 'all', label: 'Tous les modèles' },
                  { id: 'courrier', label: 'Courriers & démarches' },
                  { id: 'travail', label: 'Travail & projets' },
                  { id: 'ecriture', label: 'Écriture & presse' },
                ] as const
              ).map((tab) => {
                const count =
                  tab.id === 'all'
                    ? DOCUMENT_TEMPLATES.length
                    : DOCUMENT_TEMPLATES.filter((t) => t.category === tab.id).length;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTemplateCategory(tab.id)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                      templateCategory === tab.id
                        ? 'bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-semibold'
                        : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                    }`}
                  >
                    {tab.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DOCUMENT_TEMPLATES.filter(
                (tpl) => templateCategory === 'all' || tpl.category === templateCategory,
              ).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => void handleCreateFromTemplate(tpl.id)}
                  className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/50 hover:border-[var(--sk-accent)] text-left space-y-1.5 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold">{tpl.name}</p>
                    {templateCategory === 'all' && (
                      <span className="text-[10px] text-[var(--sk-muted)] shrink-0 mt-0.5">
                        {tpl.category === 'courrier'
                          ? 'Courrier'
                          : tpl.category === 'travail'
                            ? 'Travail'
                            : 'Écriture'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                    {tpl.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Saved Documents Picker Modal */}
      {showDocPicker && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tous mes documents Plume"
          onClick={() => setShowDocPicker(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full max-h-[80vh] flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
          >
            <div className="px-5 h-14 border-b border-[var(--sk-border)] flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                Mes documents locaux ({documents.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowDocPicker(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {documents.map((doc) => {
                const wc = countWordsFromHtml(doc.html);
                return (
                  <div
                    key={doc.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border ${
                      doc.id === activeDoc?.id
                        ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/40'
                        : 'border-[var(--sk-border)] bg-[var(--sk-bg)]/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDocId(doc.id);
                        setOpenTabIds((prev) =>
                          prev.includes(doc.id) ? prev : [...prev, doc.id],
                        );
                        setShowDocPicker(false);
                      }}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <p className="text-sm font-medium truncate">
                        {doc.title || 'Sans titre'}
                      </p>
                      <p className="text-[11px] text-[var(--sk-muted)] font-mono-tabular">
                        {wc} mots · Modifié à {formatClockTime(doc.updatedAt)}
                      </p>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          void handleDuplicateDoc(doc);
                          setShowDocPicker(false);
                        }}
                        title="Dupliquer"
                        aria-label={`Dupliquer ${doc.title}`}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteDoc(doc)}
                        title="Supprimer"
                        aria-label={`Supprimer ${doc.title}`}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
